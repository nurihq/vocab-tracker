import test from 'node:test';
import assert from 'node:assert/strict';

// Lightweight DOM mock for testing setupDraggableList in Node
function createMockElement(tagName, attrs = {}) {
  const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
  const listeners = new Map();
  const attributes = { ...attrs };
  const children = [];

  const el = {
    tagName: tagName.toUpperCase(),
    parentElement: null,
    _rect: { left: 0, top: 0, width: 100, height: 80, right: 100, bottom: 80 },
    classList: {
      add: (...names) => names.forEach(n => classes.add(n)),
      remove: (...names) => names.forEach(n => classes.delete(n)),
      contains: (n) => classes.has(n)
    },
    setAttribute: (k, v) => { attributes[k] = String(v); },
    getAttribute: (k) => (k in attributes ? attributes[k] : null),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter(f => f !== fn));
    },
    dispatchEvent: (event) => {
      event.target = event.target || el;
      event.currentTarget = el;
      event.preventDefault = event.preventDefault || (() => {});
      event.stopPropagation = event.stopPropagation || (() => {});
      for (const fn of listeners.get(event.type) || []) {
        fn(event);
      }
    },
    appendChild: (child) => {
      child.parentElement = el;
      children.push(child);
      return child;
    },
    getBoundingClientRect: () => el._rect,
    contains: (other) => {
      let cur = other;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    matches: (selector) => {
      return selector.split(',').map(s => s.trim()).some(part => {
        if (part.startsWith('.')) {
          const [cls, attrPart] = part.slice(1).split('[');
          if (cls && !classes.has(cls)) return false;
          if (attrPart) {
            const attrName = attrPart.replace(/\]$/, '');
            return attrName in attributes;
          }
          return true;
        }
        return el.tagName.toLowerCase() === part.toLowerCase();
      });
    },
    closest: (selector) => {
      let cur = el;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll: (selector) => {
      const out = [];
      const visit = (node) => {
        for (const ch of node._children) {
          if (ch.matches(selector)) out.push(ch);
          visit(ch);
        }
      };
      visit(el);
      return out;
    },
    _children: children
  };
  return el;
}

globalThis.window = {
  innerHeight: 800,
  scrollBy: () => {}
};
globalThis.document = {
  elementFromPoint: () => null
};
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};

const { setupDraggableList } = await import('../components/drag-controller.js');

function buildDeckGrid() {
  const grid = createMockElement('div', { id: 'decks-grid', class: 'tile-grid' });
  const tiles = [];

  for (let i = 0; i < 2; i++) {
    const tile = createMockElement('a', {
      class: 'tile',
      href: `#/languages/km/decks/d${i}`,
      'data-deck-id': `d${i}`
    });
    tile._rect = { left: 0, top: i * 100, width: 300, height: 80, right: 300, bottom: i * 100 + 80 };

    const body = createMockElement('div', { class: 'tile-title' });
    const actionBtn = createMockElement('button', { class: 'tile-action-btn' });
    const handle = createMockElement('div', { class: 'tile-drag-handle' });

    tile.appendChild(body);
    tile.appendChild(actionBtn);
    tile.appendChild(handle);
    grid.appendChild(tile);
    tiles.push({ tile, body, actionBtn, handle });
  }

  return { grid, tiles };
}

test('1. Touching .tile-drag-handle inside an <a class="tile"> initiates drag and reorders', async () => {
  const { grid, tiles } = buildDeckGrid();
  let reordered = null;

  globalThis.document.elementFromPoint = (x, y) => (y >= 100 ? tiles[1].tile : tiles[0].tile);

  setupDraggableList({
    container: grid,
    itemSelector: '.tile[data-deck-id]',
    handleSelector: '.tile-drag-handle',
    onReorder: (from, to) => {
      reordered = [from, to];
    }
  });

  // Start touch on handle of tile 0
  tiles[0].tile.dispatchEvent({
    type: 'touchstart',
    target: tiles[0].handle,
    touches: [{ clientX: 280, clientY: 70 }]
  });

  // Wait past 280ms hold timer
  await new Promise(r => setTimeout(r, 310));
  assert.equal(tiles[0].tile.classList.contains('is-touch-dragging'), true, 'Tile 0 should enter touch-dragging state');

  // Move finger over tile 1
  tiles[0].tile.dispatchEvent({
    type: 'touchmove',
    cancelable: true,
    target: tiles[0].handle,
    touches: [{ clientX: 280, clientY: 140 }]
  });

  // Release
  tiles[0].tile.dispatchEvent({
    type: 'touchend',
    cancelable: true,
    target: tiles[0].handle
  });

  assert.deepEqual(reordered, [0, 1]);
});

test('2. Touching body of <a class="tile"> outside drag handle does NOT initiate drag', async () => {
  const { grid, tiles } = buildDeckGrid();
  let reordered = null;

  setupDraggableList({
    container: grid,
    itemSelector: '.tile[data-deck-id]',
    handleSelector: '.tile-drag-handle',
    onReorder: (from, to) => {
      reordered = [from, to];
    }
  });

  tiles[0].tile.dispatchEvent({
    type: 'touchstart',
    target: tiles[0].body,
    touches: [{ clientX: 50, clientY: 40 }]
  });

  await new Promise(r => setTimeout(r, 310));
  assert.equal(tiles[0].tile.classList.contains('is-touch-dragging'), false);
  assert.equal(reordered, null);
});

test('3. Touching .tile-action-btn inside <a class="tile"> does NOT initiate drag', async () => {
  const { grid, tiles } = buildDeckGrid();

  setupDraggableList({
    container: grid,
    itemSelector: '.tile[data-deck-id]',
    handleSelector: '.tile-drag-handle',
    onReorder: () => {}
  });

  tiles[0].tile.dispatchEvent({
    type: 'touchstart',
    target: tiles[0].actionBtn,
    touches: [{ clientX: 250, clientY: 20 }]
  });

  await new Promise(r => setTimeout(r, 310));
  assert.equal(tiles[0].tile.classList.contains('is-touch-dragging'), false);
});

test('4. Without handleSelector, touching <div class="word-row"> initiates drag but touching <select> does not', async () => {
  const list = createMockElement('div', { id: 'words-list' });
  const row = createMockElement('div', { class: 'word-row draggable-row', 'data-word-id': 'w1' });
  const content = createMockElement('div', { class: 'word-content' });
  const select = createMockElement('select', { class: 'move-select' });
  row.appendChild(content);
  row.appendChild(select);
  list.appendChild(row);

  setupDraggableList({
    container: list,
    itemSelector: '.draggable-row',
    onReorder: () => {}
  });

  // Touching select should NOT initiate drag
  row.dispatchEvent({
    type: 'touchstart',
    target: select,
    touches: [{ clientX: 100, clientY: 20 }]
  });
  await new Promise(r => setTimeout(r, 310));
  assert.equal(row.classList.contains('is-touch-dragging'), false);

  // Touching row content SHOULD initiate drag
  row.dispatchEvent({
    type: 'touchstart',
    target: content,
    touches: [{ clientX: 40, clientY: 20 }]
  });
  await new Promise(r => setTimeout(r, 310));
  assert.equal(row.classList.contains('is-touch-dragging'), true);

  row.dispatchEvent({ type: 'touchend', cancelable: true, target: content });
});

test('5. Mousedown on .word-study temporarily disables draggable so desktop text selection works, restoring on mouseup', () => {
  const winListeners = new Map();
  globalThis.window.addEventListener = (type, fn) => {
    if (!winListeners.has(type)) winListeners.set(type, []);
    winListeners.get(type).push(fn);
  };

  const list = createMockElement('div', { id: 'words-list' });
  const row = createMockElement('div', { class: 'word-row draggable-row', 'data-word-id': 'w1' });
  const studySpan = createMockElement('span', { class: 'word-study' });
  const handle = createMockElement('div', { class: 'word-drag-handle' });
  row.appendChild(studySpan);
  row.appendChild(handle);
  list.appendChild(row);

  setupDraggableList({
    container: list,
    itemSelector: '.draggable-row',
    onReorder: () => {}
  });

  assert.equal(row.getAttribute('draggable'), 'true');

  // Mousedown on selectable word text disables draggable immediately
  row.dispatchEvent({ type: 'mousedown', target: studySpan });
  assert.equal(row.getAttribute('draggable'), 'false');

  // Mouseup restores draggable="true"
  (winListeners.get('mouseup') || []).forEach(fn => fn());
  assert.equal(row.getAttribute('draggable'), 'true');

  // Mousedown on drag handle keeps draggable="true"
  row.dispatchEvent({ type: 'mousedown', target: handle });
  assert.equal(row.getAttribute('draggable'), 'true');
});
