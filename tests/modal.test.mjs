import test from 'node:test';
import assert from 'node:assert/strict';

function createElement(tagName, id = '') {
  const classes = new Set();
  const listeners = new Map();
  const children = [];
  let innerHTMLValue = '';

  const el = {
    tagName: tagName.toUpperCase(),
    id,
    parentNode: null,
    style: {},
    classList: {
      add: (...n) => n.forEach(x => classes.add(x)),
      remove: (...n) => n.forEach(x => classes.delete(x)),
      contains: (x) => classes.has(x)
    },
    set className(val) {
      classes.clear();
      String(val).split(/\s+/).filter(Boolean).forEach(x => classes.add(x));
    },
    get className() {
      return Array.from(classes).join(' ');
    },
    set innerHTML(html) {
      innerHTMLValue = String(html);
      // Create child nodes for #modal-close, #modal-cancel, #modal-confirm, .modal-box
      children.length = 0;
      const box = createElement('div');
      box.className = 'modal-box';
      const closeBtn = createElement('button', 'modal-close');
      const cancelBtn = createElement('button', 'modal-cancel');
      const confirmBtn = createElement('button', 'modal-confirm');
      box.appendChild(closeBtn);
      box.appendChild(cancelBtn);
      box.appendChild(confirmBtn);
      if (innerHTMLValue.includes('autofocus')) {
        const af = createElement('input', 'new-base-word-input');
        af._autofocus = true;
        af.focus = () => { globalThis.document.activeElement = af; };
        box.appendChild(af);
      }
      el.appendChild(box);
    },
    get innerHTML() {
      return innerHTMLValue;
    },
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx !== -1) {
        children.splice(idx, 1);
        child.parentNode = null;
      }
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    querySelector(selector) {
      const find = (node) => {
        for (const ch of node._children) {
          if (selector === '[autofocus]' && ch._autofocus) return ch;
          if (selector.startsWith('#') && ch.id === selector.slice(1)) return ch;
          if (selector.startsWith('.') && ch.classList.contains(selector.slice(1))) return ch;
          const deep = find(ch);
          if (deep) return deep;
        }
        return null;
      };
      return find(el);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      event.currentTarget = el;
      for (const fn of listeners.get(event.type) || []) {
        fn(event);
      }
    },
    _children: children
  };
  return el;
}

const body = createElement('body');
let currentSelection = '';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  getSelection: () => ({ toString: () => currentSelection })
};
globalThis.document = {
  body,
  activeElement: null,
  createElement: (tag) => createElement(tag)
};
globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };

const { Modal } = await import('../components/modal.js');

test('1. Dragging text selection from inside modal-box onto modal-overlay does NOT close modal', () => {
  currentSelection = '';
  let cancelled = false;
  const overlay = Modal.open({
    title: 'Add Word',
    contentHtml: '<input id="test-input" />',
    confirmText: 'Save',
    onCancel: () => { cancelled = true; }
  });

  const modalBox = overlay.querySelector('.modal-box');

  // User starts highlighting text inside modalBox, drags outside, and releases on overlay
  overlay.dispatchEvent({ type: 'pointerdown', target: modalBox });
  overlay.dispatchEvent({ type: 'mousedown', target: modalBox });
  overlay.dispatchEvent({ type: 'click', target: overlay });

  assert.equal(cancelled, false, 'Modal must stay open when drag started inside modal-box');
  assert.equal(Modal.activeOverlay, overlay);
  Modal.close();
});

test('2. Genuine backdrop click (pointerdown + click directly on overlay with no selection) closes modal', () => {
  currentSelection = '';
  let cancelled = false;
  const overlay = Modal.open({
    title: 'Add Word',
    contentHtml: '<input id="test-input" />',
    confirmText: 'Save',
    onCancel: () => { cancelled = true; }
  });

  overlay.dispatchEvent({ type: 'pointerdown', target: overlay });
  overlay.dispatchEvent({ type: 'mousedown', target: overlay });
  overlay.dispatchEvent({ type: 'click', target: overlay });

  assert.equal(cancelled, true, 'Modal should close on intentional backdrop click');
  assert.equal(Modal.activeOverlay, null);
});

test('3. Clicking #modal-close button closes modal', () => {
  currentSelection = '';
  let cancelled = false;
  const overlay = Modal.open({
    title: 'Add Word',
    contentHtml: '<input id="test-input" />',
    confirmText: 'Save',
    onCancel: () => { cancelled = true; }
  });

  const closeBtn = overlay.querySelector('#modal-close');
  closeBtn.dispatchEvent({ type: 'click', target: closeBtn });

  assert.equal(cancelled, true);
  assert.equal(Modal.activeOverlay, null);
});

test('4. Modal.open focuses [autofocus] input synchronously inside the triggering gesture', () => {
  const origRaf = globalThis.requestAnimationFrame;
  let rafQueued = null;
  globalThis.requestAnimationFrame = (fn) => { rafQueued = fn; return 0; };
  globalThis.document.activeElement = null;

  try {
    const overlay = Modal.open({
      title: 'Add Word',
      contentHtml: '<input id="new-base-word-input" autofocus />',
      confirmText: 'Save'
    });
    const input = overlay.querySelector('[autofocus]');
    assert.ok(input, 'Autofocus input should exist');
    assert.equal(globalThis.document.activeElement, input, 'Input must be focused synchronously before rAF');
    if (rafQueued) rafQueued();
    assert.equal(globalThis.document.activeElement, input);
    Modal.close();
  } finally {
    globalThis.requestAnimationFrame = origRaf;
  }
});
