import { t } from '../i18n.js?v=20270101_ignore_parens_translate';

export const Modal = {
  activeOverlay: null,
  activeEscHandler: null,
  suspendedRoute: null,
  isSuspended: false,

  open({ title, contentHtml, onConfirm, confirmText, confirmClass = 'btn-primary', onCancel }) {
    this.close();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <h3 class="modal-title">${title}</h3>
          <button class="modal-close-btn" id="modal-close">×</button>
        </div>
        <div class="modal-body">
          ${contentHtml}
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" id="modal-cancel">${t('cancel')}</button>
          ${confirmText ? `<button class="btn ${confirmClass}" id="modal-confirm">${confirmText}</button>` : ''}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.activeOverlay = overlay;
    this.isSuspended = false;
    this.suspendedRoute = null;

    // Focus any [autofocus] field synchronously inside the triggering user gesture
    // so both desktop browsers and mobile Safari/Chrome focus it immediately.
    const autoFocusEl = overlay.querySelector('[autofocus]');
    if (autoFocusEl && typeof autoFocusEl.focus === 'function') {
      try {
        autoFocusEl.focus({ preventScroll: true });
      } catch (e) {
        autoFocusEl.focus();
      }
    }

    // Trigger transition
    requestAnimationFrame(() => {
      overlay.classList.add('is-active');
      if (autoFocusEl && document.activeElement !== autoFocusEl && typeof autoFocusEl.focus === 'function') {
        try {
          autoFocusEl.focus({ preventScroll: true });
        } catch (e) {
          autoFocusEl.focus();
        }
      }
    });

    const closeHandler = () => {
      this.close();
      if (onCancel) onCancel();
    };

    overlay.querySelector('#modal-close').addEventListener('click', closeHandler);
    overlay.querySelector('#modal-cancel').addEventListener('click', closeHandler);

    let pointerDownOnOverlay = false;
    overlay.addEventListener('pointerdown', (e) => {
      pointerDownOnOverlay = (e.target === overlay);
    });
    overlay.addEventListener('mousedown', (e) => {
      if (e.target !== overlay) pointerDownOnOverlay = false;
    });

    overlay.addEventListener('click', (e) => {
      const startedOnOverlay = pointerDownOnOverlay;
      pointerDownOnOverlay = false;
      if (!startedOnOverlay || e.target !== overlay) return;
      const sel = window.getSelection?.();
      if (sel && sel.toString().trim().length > 0) return;
      closeHandler();
    });

    const confirmBtn = overlay.querySelector('#modal-confirm');
    if (confirmBtn && onConfirm) {
      confirmBtn.addEventListener('click', async () => {
        const result = await onConfirm(overlay);
        if (result !== false) {
          this.close();
        }
      });
    }

    // Keyboard ESC
    const escHandler = (e) => {
      if (this.isSuspended) return;
      if (e.key === 'Escape') {
        closeHandler();
      }
    };
    this.activeEscHandler = escHandler;
    window.addEventListener('keydown', escHandler);

    return overlay;
  },

  suspend(routePath) {
    if (this.activeOverlay && !this.isSuspended) {
      this.isSuspended = true;
      this.suspendedRoute = routePath || null;
      this.activeOverlay.style.display = 'none';
    }
  },

  resume(routePath) {
    if (this.activeOverlay && this.isSuspended) {
      if (!routePath || this.suspendedRoute === routePath) {
        this.isSuspended = false;
        this.activeOverlay.style.display = '';
        return true;
      }
    }
    return false;
  },

  confirmDeleteDeck({ deckName, onConfirm }) {
    const warning = t('deleteConfirmWarning');
    const typePrompt = t('typeToConfirm', { name: deckName });

    const contentHtml = `
      <p style="color: var(--text-secondary); margin-bottom: 1rem; font-size: 0.95rem;">${warning}</p>
      <div class="form-group">
        <label class="form-label">${typePrompt}</label>
        <input type="text" class="form-input" id="confirm-deck-name-input" placeholder="${deckName}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" />
      </div>
    `;

    const overlay = this.open({
      title: t('deleteConfirmTitle'),
      contentHtml,
      confirmText: t('delete'),
      confirmClass: 'btn-danger',
      onConfirm: async (modalEl) => {
        const input = modalEl.querySelector('#confirm-deck-name-input');
        if (input && input.value.trim() === deckName.trim()) {
          await onConfirm();
          return true;
        } else {
          input.style.borderColor = 'var(--accent-red)';
          input.focus();
          return false;
        }
      }
    });

    const confirmBtn = overlay.querySelector('#modal-confirm');
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.style.opacity = '0.5';
      const input = overlay.querySelector('#confirm-deck-name-input');
      input.addEventListener('input', () => {
        const match = input.value.trim() === deckName.trim();
        confirmBtn.disabled = !match;
        confirmBtn.style.opacity = match ? '1' : '0.5';
      });
      setTimeout(() => input.focus(), 50);
    }
  },

  confirmDeleteWord({ wordName, onConfirm }) {
    const title = t('deleteWord') || 'Delete Word';
    const contentHtml = `
      <p style="color: var(--text-primary); margin-bottom: 0.5rem; font-size: 1.02rem; font-weight: 500;">
        Are you sure you want to delete <span style="color: var(--primary); font-weight: 600;">"${wordName}"</span>?
      </p>
      <p style="color: var(--text-muted); font-size: 0.85rem; margin: 0;">
        This word will be removed from your vocabulary deck.
      </p>
    `;

    return this.open({
      title,
      contentHtml,
      confirmText: t('delete') || 'Delete',
      confirmClass: 'btn-danger',
      onConfirm: async () => {
        await onConfirm();
        return true;
      }
    });
  },

  close() {
    if (this.activeEscHandler) {
      window.removeEventListener('keydown', this.activeEscHandler);
      this.activeEscHandler = null;
    }
    const wasSuspended = this.isSuspended;
    this.isSuspended = false;
    this.suspendedRoute = null;
    if (this.activeOverlay) {
      try {
        if (document.activeElement && this.activeOverlay.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      } catch (e) {}
      this.activeOverlay.classList.remove('is-active');
      this.activeOverlay.style.pointerEvents = 'none';
      const toRemove = this.activeOverlay;
      if (wasSuspended) {
        if (toRemove.parentNode) toRemove.parentNode.removeChild(toRemove);
      } else {
        setTimeout(() => {
          if (toRemove.parentNode) toRemove.parentNode.removeChild(toRemove);
        }, 200);
      }
      this.activeOverlay = null;
    }
  }
};
