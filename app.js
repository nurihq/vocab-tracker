import { Navbar } from './components/navbar.js?v=20261227_ja_numeral_hiragana_sync';
import { Modal } from './components/modal.js?v=20261227_ja_numeral_hiragana_sync';
import { setupPullToRefresh } from './components/pull-to-refresh.js?v=20261227_ja_numeral_hiragana_sync';
import { detectBrowserLanguage, getLanguageByCode } from './languages.js?v=20261227_ja_numeral_hiragana_sync';
import { setI18nBaseLang } from './i18n.js?v=20261227_ja_numeral_hiragana_sync';
import { Auth, syncLocalToCloud, recordLanguageUsage, shouldColorKhmer, copyToClipboard, showCopiedTooltip } from './api.js?v=20261227_ja_numeral_hiragana_sync';
import { trackPageView, trackEvent } from './analytics.js?v=20261227_ja_numeral_hiragana_sync';

const SCREEN_LOADERS = {
  home: () => import('./screens/home.js?v=20261227_ja_numeral_hiragana_sync'),
  signin: () => import('./screens/signin.js?v=20261227_ja_numeral_hiragana_sync'),
  studyLanguages: () => import('./screens/study-languages.js?v=20261227_ja_numeral_hiragana_sync'),
  decks: () => import('./screens/decks.js?v=20261227_ja_numeral_hiragana_sync'),
  deckWords: () => import('./screens/deck-words.js?v=20261227_ja_numeral_hiragana_sync'),
  flashcards: () => import('./screens/flashcards.js?v=20261227_ja_numeral_hiragana_sync'),
  about: () => import('./screens/about.js?v=20261227_ja_numeral_hiragana_sync'),
  blog: () => import('./screens/blog.js?v=20261227_ja_numeral_hiragana_sync'),
  scripts: () => import('./screens/scripts.js?v=20261227_ja_numeral_hiragana_sync'),
  scriptInfo: () => import('./screens/script-info.js?v=20261227_ja_numeral_hiragana_sync'),
  scriptPractice: () => import('./screens/script-practice.js?v=20261227_ja_numeral_hiragana_sync'),
  kanji: () => import('./screens/kanji.js?v=20261227_ja_numeral_hiragana_sync'),
  settings: () => import('./screens/settings.js?v=20261227_ja_numeral_hiragana_sync')
};
const loadedScreens = new Map();
const pendingScreens = new Map();

function loadScreen(key) {
  if (loadedScreens.has(key)) return Promise.resolve(loadedScreens.get(key));
  if (pendingScreens.has(key)) return pendingScreens.get(key);
  const loader = SCREEN_LOADERS[key];
  if (!loader) return Promise.reject(new Error(`Unknown screen: ${key}`));
  const p = loader().then((mod) => {
    loadedScreens.set(key, mod);
    pendingScreens.delete(key);
    return mod;
  }).catch((err) => {
    pendingScreens.delete(key);
    throw err;
  });
  pendingScreens.set(key, p);
  return p;
}

const routeHistory = [];

function normalizeScriptAlias(rawPath) {
  let p = rawPath.replace(/^\/scripts\/japananese(\/|$)/, '/scripts/japanese$1');
  if (p === '/scripts/hiragana') return '/scripts/japanese/hiragana';
  if (p === '/scripts/hiragana/practice') return '/scripts/japanese/hiragana/practice';
  if (p === '/scripts/katakana') return '/scripts/japanese/katakana';
  if (p === '/scripts/katakana/practice') return '/scripts/japanese/katakana/practice';
  return p;
}

function normalizeTargetToPath(target) {
  const raw = (target || '/').trim();
  const stripped = raw.replace(/^#/, '').replace(/\/+$/, '') || '/';
  const withSlash = stripped.startsWith('/') ? stripped : '/' + stripped;
  return normalizeScriptAlias(withSlash);
}

function getActiveRoutePath() {
  const rawHash = window.location.hash || '';
  if (rawHash && rawHash !== '#' && rawHash !== '#/') {
    const hashPath = rawHash.replace(/^#/, '').replace(/\/+$/, '') || '/';
    const withSlash = hashPath.startsWith('/') ? hashPath : '/' + hashPath;
    return normalizeScriptAlias(withSlash);
  }
  const pathname = (window.location.pathname || '/').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/';
  if (pathname === '/scripts' || pathname.startsWith('/scripts/')) {
    return normalizeScriptAlias(pathname);
  }
  if (pathname === '/blog' || pathname.startsWith('/blog/')) {
    return pathname;
  }
  return '/';
}

export function navigate(to) {
  const raw = (to || '/').trim();
  const normalized = normalizeScriptAlias(raw.replace(/^#/, '').replace(/\/+$/, '') || '/');
  const isScriptPath = normalized === '/scripts' || normalized.startsWith('/scripts/') || normalized === '/blog' || normalized.startsWith('/blog/');

  if (isScriptPath) {
    if (window.location.pathname.replace(/\/+$/, '') !== normalized || window.location.hash) {
      window.history.pushState(null, '', normalized);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    return;
  }

  let cleanTo = raw;
  if (!cleanTo.startsWith('#')) {
    cleanTo = '#' + (cleanTo.startsWith('/') ? cleanTo : '/' + cleanTo);
  }

  // If currently on a /scripts/* pathname, move back to root path with the target hash
  const currentPathname = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  if (currentPathname !== '/') {
    const nextUrl = cleanTo === '#/' ? '/' : '/' + cleanTo;
    window.history.pushState(null, '', nextUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
    return;
  }

  if (window.location.hash !== cleanTo) {
    window.location.hash = cleanTo;
  } else {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

export function navigateBack(fallbackTarget) {
  if (routeHistory.length >= 2) {
    window.history.back();
    return;
  }
  if (fallbackTarget) {
    navigate(fallbackTarget);
    return;
  }
  navigate('#/');
}

let suppressClickUntil = 0;

export function getKhmerTextFromElement(el) {
  if (!el) return '';
  // Never intercept clicks on UI buttons, deck tiles, navigation links, or action elements
  if (el.closest?.('.tile, button, a, select, input, textarea, .nav-btn, .navbar, .screen-actions, .tile-action-btn, .tile-actions')) {
    return '';
  }

  const withStudyAttr = el.closest?.('[data-study-text]');
  if (withStudyAttr) {
    const text = withStudyAttr.getAttribute('data-study-text');
    if (text && /[\u1780-\u17FF]/.test(text)) return text.trim();
  }
  const wordRow = el.closest?.('.word-row');
  if (wordRow) {
    const studySpan = wordRow.querySelector('.word-study');
    if (studySpan) {
      const text = studySpan.getAttribute('data-study-text') || studySpan.textContent;
      if (text && /[\u1780-\u17FF]/.test(text)) return text.trim();
    }
  }
  const zoomEl = el.closest?.('.khmer-zoom-word');
  if (zoomEl) {
    const text = zoomEl.getAttribute('data-study-text') || zoomEl.textContent;
    if (text && /[\u1780-\u17FF]/.test(text)) return text.trim();
  }
  const cardText = el.closest?.('.card-text-main');
  if (cardText) {
    const text = cardText.getAttribute('data-study-text') || cardText.textContent;
    if (text && /[\u1780-\u17FF]/.test(text)) return text.trim();
  }
  const targetContainer = el.closest?.('.word-study, .khmer-zoom-word, .card-text-main, .khmer-cons-char, [data-khmer-char]');
  if (targetContainer && targetContainer.cloneNode) {
    const clone = targetContainer.cloneNode(true);
    clone.querySelectorAll?.('.khmer-ov-left, .khmer-ov-anchor, .khmer-ov-right, .khmer-ov-box, .khmer-ov-right-box, .khmer-ov-spacer').forEach(n => n.remove());
    const extracted = clone.textContent ? clone.textContent.trim() : '';
    if (/[\u1780-\u17FF]/.test(extracted)) {
      return extracted;
    }
  }
  return '';
}

function setupMobileKhmerLongPressCopy() {
  let touchTimer = null;
  let startX = 0;
  let startY = 0;
  let longPressFired = false;

  const cancelLongPress = () => {
    if (touchTimer) {
      clearTimeout(touchTimer);
      touchTimer = null;
    }
  };

  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) {
      cancelLongPress();
      return;
    }
    const touch = e.touches[0];
    const target = e.target;
    if (target.closest?.('input, textarea, select')) return;

    const khmerText = getKhmerTextFromElement(target);
    if (!khmerText) return;

    cancelLongPress();
    startX = touch.clientX;
    startY = touch.clientY;
    longPressFired = false;

    touchTimer = setTimeout(async () => {
      touchTimer = null;
      longPressFired = true;
      suppressClickUntil = Date.now() + 650;

      const success = await copyToClipboard(khmerText);
      if (success) {
        try {
          if (navigator.vibrate) navigator.vibrate(40);
        } catch (_) {}
        showCopiedTooltip(startX, startY - 30, 'Copied!');
      }
    }, 420);
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!touchTimer) return;
    const touch = e.touches[0];
    if (!touch) {
      cancelLongPress();
      return;
    }
    const distX = Math.abs(touch.clientX - startX);
    const distY = Math.abs(touch.clientY - startY);
    if (distX > 10 || distY > 10) {
      cancelLongPress();
    }
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (longPressFired) {
      suppressClickUntil = Date.now() + 650;
      longPressFired = false;
      if (e.cancelable) e.preventDefault();
    }
    cancelLongPress();
  }, { passive: false });

  document.addEventListener('touchcancel', () => {
    cancelLongPress();
    longPressFired = false;
  }, { passive: true });

  // Suppress clicks triggered by long-press releases
  document.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return;
    }
  }, true);

  // Suppress context menu if long-press copy just occurred
  document.addEventListener('contextmenu', (e) => {
    if (Date.now() < suppressClickUntil || longPressFired) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true);
}

class App {
  constructor() {
    this.navContainer = document.getElementById('nav-container');
    this.mainContainer = document.getElementById('app');

    // Prevent browser history.back() from restoring a scrolled-down offset after SPA route transitions
    if (typeof window !== 'undefined' && window.history && 'scrollRestoration' in window.history) {
      try {
        window.history.scrollRestoration = 'manual';
      } catch (e) {}
    }

    // Initialize Base Language
    const savedBaseLang = localStorage.getItem('vocab_base_lang');
    const detectedLang = detectBrowserLanguage();
    const initialBaseLang = savedBaseLang || detectedLang || 'en';
    setI18nBaseLang(initialBaseLang);

    // Initialize Khmer consonant color setting attribute
    document.documentElement.setAttribute('data-khmer-colors', shouldColorKhmer() ? 'on' : 'off');

    // Initialize mobile long-press to copy Khmer words
    setupMobileKhmerLongPressCopy();

    // Initialize mobile swipe-down to refresh
    setupPullToRefresh({
      onRefresh: async () => {
        if (Auth.isAuthenticated()) {
          await syncLocalToCloud().catch(() => {});
        }
        this.handleRoute();
      }
    });

    this.navbar = new Navbar(
      (newBaseLang) => this.handleBaseLangChange(newBaseLang),
      (newTheme) => this.handleThemeChange(newTheme),
      () => this.handleSignOut()
    );

    // Global capture-phase click handler for colored Khmer consonants:
    // In the word list (.word-row), clicking a Khmer word opens the large Khmer Word Modal first.
    // Inside the Khmer Word Modal, Flashcards, or Settings preview, clicking a consonant navigates to the Khmer keyboard with that letter highlighted.
    document.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }

      // If user highlighted / selected text on desktop, do not navigate to keyboard
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;

      if (!e.target || !e.target.closest) return;
      const khmerCharEl = e.target.closest('.khmer-cons-char[data-khmer-char]');
      if (!khmerCharEl) return;
      if (
        khmerCharEl.closest('.khmer-kb-key') ||
        khmerCharEl.closest('.home-card-stage') ||
        khmerCharEl.closest('.card-stage') ||
        khmerCharEl.closest('.flashcards-container') ||
        khmerCharEl.closest('.word-row') ||
        khmerCharEl.closest('.khmer-zoom-word') ||
        khmerCharEl.closest('.khmer-select') ||
        khmerCharEl.closest('.khmer-auto-translate-box')
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      // If triggered from inside the Khmer word zoom modal, remember it so navigating back reopens it
      const curPathForZoom = getActiveRoutePath();
      const zoomOverlay = khmerCharEl.closest('.khmer-word-zoom-overlay');
      if (zoomOverlay) {
        const zoomWordId = zoomOverlay.getAttribute('data-word-id');
        if (zoomWordId) {
          sessionStorage.setItem('khmer_zoom_return_state', JSON.stringify({
            route: curPathForZoom,
            wordId: zoomWordId
          }));
        }
      }

      // Close any open modal overlay before navigating to the keyboard
      document.querySelectorAll('.modal-overlay').forEach(el => el.remove());

      let targetChar = khmerCharEl.getAttribute('data-khmer-char');
      const subChar = khmerCharEl.getAttribute('data-khmer-sub');
      const vowelChar = khmerCharEl.getAttribute('data-khmer-vowel');
      const vowelPos = khmerCharEl.getAttribute('data-khmer-vowel-pos');

      const rect = khmerCharEl.getBoundingClientRect();
      const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;

      let matchedVowel = false;
      if (vowelChar && vowelPos) {
        if (vowelPos === 'left' && relX < 0.36) matchedVowel = true;
        else if (vowelPos === 'right' && relX > 0.64) matchedVowel = true;
        else if (vowelPos === 'circumfix' && (relX < 0.30 || relX > 0.72)) matchedVowel = true;
        else if (vowelPos === 'above' && relY < 0.32) matchedVowel = true;
        else if (vowelPos === 'below' && !subChar && relY > 0.66) matchedVowel = true;
        else if (vowelPos === 'below' && subChar && relY > 0.78) matchedVowel = true;
      }

      if (matchedVowel) {
        targetChar = vowelChar;
      } else if (subChar && relY > 0.58) {
        targetChar = subChar;
      }

      // Save return route so the navbar Back button returns the user straight back to their deck/card
      const curPath = getActiveRoutePath();
      const returnToken = curPath === '/' ? '#/' : (curPath.startsWith('/scripts') ? curPath : `#${curPath}`);
      sessionStorage.setItem('khmer_kb_return_route', returnToken);

      const hlPayload = {
        char: targetChar,
        subChar: subChar || vowelChar || null,
        timestamp: Date.now()
      };
      window.__activeKhmerHighlight = hlPayload;
      sessionStorage.setItem('khmer_kb_highlight', JSON.stringify(hlPayload));

      trackEvent('khmer_consonant_locate', { char: targetChar });
      navigate('/scripts/khmer');
    }, true);

    // Global safeguard: prevent auto-capitalization and auto-correction on mobile inputs
    document.addEventListener('focusin', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (!e.target.hasAttribute('autocapitalize')) e.target.setAttribute('autocapitalize', 'none');
        if (!e.target.hasAttribute('autocorrect')) e.target.setAttribute('autocorrect', 'off');
        if (!e.target.hasAttribute('spellcheck')) e.target.setAttribute('spellcheck', 'false');
      }
    });

    window.addEventListener('hashchange', () => this.handleRoute());
    window.addEventListener('popstate', () => this.handleRoute());

    // Intercept any internal links for instant SPA navigation (unless opening in a new tab/window)
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link && link.getAttribute('href')) {
        if (
          link.getAttribute('target') === '_blank' ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          (typeof e.button === 'number' && e.button !== 0)
        ) {
          return;
        }
        const href = link.getAttribute('href');
        if (href.startsWith('#/') || href === '/scripts' || href.startsWith('/scripts/')) {
          e.preventDefault();
          navigate(href);
        }
      }
    });

    // Start initial background sync
    syncLocalToCloud();

    // Auto-sync from cloud when switching back to tab/window or unlocking screen
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Auth.isAuthenticated()) {
        syncLocalToCloud();
      }
    });

    window.addEventListener('focus', () => {
      if (Auth.isAuthenticated()) {
        syncLocalToCloud();
      }
    });

    window.addEventListener('vocab-auth-changed', () => {
      const path = getActiveRoutePath();
      const routeToken = path === '/' ? '#/' : `#${path}`;
      this.navbar.render(this.navContainer, routeToken);
      if (path === '/' || path === '') {
        this.mountScreen('home', (m) => m.renderHomeScreen(this.mainContainer));
      }
    });

    // Periodic live sync every 15 seconds if active & immediate auth expiration detection
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        if (Auth.isAuthenticated()) {
          syncLocalToCloud();
        } else if (localStorage.getItem('vocab_tracker_auth_token')) {
          // Token expired locally! Clean up and surface banner
          Auth.signOut();
        }
      }
    }, 10000);
  }

  init() {
    this.handleRoute();
  }

  handleBaseLangChange() {
    this.handleRoute();
  }

  handleThemeChange() {}

  handleSignOut() {
    navigate('#/');
  }

  scrollToTop() {
    const reset = () => {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      } catch (e) {
        window.scrollTo(0, 0);
      }
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    reset();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (document.querySelector('[data-locator-target="true"], [data-locator-compact="true"]')) return;
        reset();
      });
    }
  }

  mountScreen(key, renderFn, onLoaded = null) {
    const cached = loadedScreens.get(key);
    if (cached) {
      renderFn(cached);
      if (onLoaded) onLoaded();
      return;
    }

    const mountToken = this.mainContainer.__mountToken;
    const spinnerTimer = setTimeout(() => {
      if (this.mainContainer.__mountToken === mountToken) {
        this.mainContainer.innerHTML = `<div class="empty-state" style="padding: 3rem 1rem; opacity: 0.7;"><p>Loading…</p></div>`;
      }
    }, 180);

    loadScreen(key).then((mod) => {
      clearTimeout(spinnerTimer);
      if (this.mainContainer.__mountToken !== mountToken) return;
      this.scrollToTop();
      renderFn(mod);
      if (onLoaded) onLoaded();
    }).catch((err) => {
      clearTimeout(spinnerTimer);
      console.error(`Failed to load screen "${key}":`, err);
      if (this.mainContainer.__mountToken !== mountToken) return;
      this.mainContainer.innerHTML = `
        <div class="empty-state" style="padding: 3rem 1rem;">
          <p style="margin-bottom: 1rem;">Could not load this page. Check your connection and try again.</p>
          <button type="button" class="btn btn-primary" id="retry-screen-load-btn">Retry</button>
        </div>
      `;
      this.mainContainer.querySelector('#retry-screen-load-btn')?.addEventListener('click', () => this.handleRoute());
    });
  }

  handleRoute() {
    const prevPath = this.currentPath || null;
    const path = getActiveRoutePath();
    const routeToken = path === '/' ? '#/' : `#${path}`;

    // Always scroll to top when changing routes (both immediately and after render/popstate)
    // so tapping Back never leaves the title bar / Back button scrolled out of view.
    if (prevPath !== null && prevPath !== path) {
      this.scrollToTop();
    }

    if (routeHistory.length >= 2 && routeHistory[routeHistory.length - 2] === path) {
      routeHistory.pop();
    } else if (routeHistory[routeHistory.length - 1] !== path) {
      routeHistory.push(path);
    }

    const practiceMatch = path.match(/^\/scripts\/(?:japanese\/(hiragana|katakana)|(khmer|thai|vietnamese|korean|arabic|russian|georgian))\/practice$/);
    const infoMatch = path.match(/^\/scripts\/(?:japanese\/(hiragana|katakana)|(khmer|russian|georgian|thai|vietnamese|korean|arabic))$/);
    const kanjiStudyMatch = path.match(/^\/scripts\/japanese\/kanji\/([^/]+)\/study$/);
    const kanjiPracticeMatch = path.match(/^\/scripts\/japanese\/kanji\/([^/]+)\/practice$/);
    const kanjiCollectionMatch = path.match(/^\/scripts\/japanese\/kanji\/(joyo|jinmeiyo|hyogai)$/);
    const kanjiDeckMatch = path.match(/^\/scripts\/japanese\/kanji\/([^/]+)$/);
    const blogPostMatch = path.match(/^\/blog\/([^/]+)$/);
    const isKanjiHub = path === '/scripts/japanese/kanji';
    const isJapaneseLanding = path === '/scripts/japanese';
    const isScriptsRoute = path === '/scripts' || path.startsWith('/scripts/');

    // Track whether the user entered a language's decks from Home vs Languages
    if (path === '/languages') {
      sessionStorage.setItem('vocab_decks_back_source', 'languages');
    } else if (/^\/languages\/[^/]+\/decks$/.test(path)) {
      if (prevPath === '/' || prevPath === '') {
        sessionStorage.setItem('vocab_decks_back_source', 'home');
      } else if (prevPath === '/languages') {
        sessionStorage.setItem('vocab_decks_back_source', 'languages');
      }
    }

    // Close any floating custom zoom/detail overlays when changing routes
    if (prevPath && prevPath !== path) {
      document.querySelectorAll('.kanji-detail-overlay, .khmer-word-zoom-overlay, .japanese-word-zoom-overlay').forEach(el => el.remove());
    }

    // Track return route for Kanji practice / study screens (and clean up stale modal return state)
    if (kanjiPracticeMatch || kanjiStudyMatch) {
      if (prevPath && prevPath !== path) {
        const returnToken = prevPath === '/' ? '#/' : (prevPath.startsWith('/scripts') ? prevPath : `#${prevPath}`);
        sessionStorage.setItem('kanji_sub_return_route', returnToken);
      }
    } else {
      sessionStorage.removeItem('kanji_sub_return_route');
      try {
        const rawKanjiModal = sessionStorage.getItem('kanji_modal_return_state');
        if (rawKanjiModal) {
          const parsedKanjiModal = JSON.parse(rawKanjiModal);
          if (!parsedKanjiModal || parsedKanjiModal.route !== path) {
            sessionStorage.removeItem('kanji_modal_return_state');
          }
        }
      } catch (e) {
        sessionStorage.removeItem('kanji_modal_return_state');
      }
    }

    // Track return route when navigating to script pages from decks/modals or scripts hub
    if (path === '/scripts/khmer') {
      if (prevPath && prevPath !== '/scripts/khmer' && prevPath !== '/scripts/khmer/practice') {
        const returnToken = prevPath === '/' ? '#/' : (prevPath.startsWith('/scripts') ? prevPath : `#${prevPath}`);
        sessionStorage.setItem('khmer_kb_return_route', returnToken);
      }
    } else if (path === '/scripts/japanese') {
      if (prevPath && !prevPath.startsWith('/scripts')) {
        const returnToken = prevPath === '/' ? '#/' : `#${prevPath}`;
        sessionStorage.setItem('japanese_scripts_return_route', returnToken);
      } else if (prevPath === '/scripts') {
        sessionStorage.removeItem('japanese_scripts_return_route');
      }
    }

    // Suspend any open modal when jumping to scripts/keyboards, and restore it when coming back
    if (isScriptsRoute) {
      if (Modal.activeOverlay && !Modal.isSuspended && prevPath && !prevPath.startsWith('/scripts')) {
        Modal.suspend(prevPath);
      }
    } else {
      sessionStorage.removeItem('japanese_scripts_return_route');
      if (Modal.activeOverlay && Modal.isSuspended) {
        if (Modal.suspendedRoute === path) {
          Modal.resume(path);
        } else {
          Modal.close();
        }
      } else if (Modal.activeOverlay && !Modal.isSuspended && prevPath && prevPath !== path) {
        Modal.close();
      }
      for (const zoomKey of ['khmer_zoom_return_state', 'japanese_zoom_return_state']) {
        try {
          const rawZoom = sessionStorage.getItem(zoomKey);
          if (rawZoom) {
            const parsedZoom = JSON.parse(rawZoom);
            if (!parsedZoom || parsedZoom.route !== path) {
              sessionStorage.removeItem(zoomKey);
            }
          }
        } catch (e) {
          sessionStorage.removeItem(zoomKey);
        }
      }
    }

    this.currentPath = path;
    this.mainContainer.__mountToken = Symbol(path);

    document.body.classList.toggle('is-script-practice-route', Boolean(practiceMatch || kanjiPracticeMatch));

    // Re-render navbar (and global unauthenticated warning banner) with updated active state
    this.navbar.render(this.navContainer, routeToken);

    // Router Pattern Matching with Dynamic Title & GA4 Page View Tracking
    if (path === '/' || path === '') {
      document.title = 'Free Anki Alternative — Audio Flashcards, Vocabulary Tracker & Script Practice | monogenesis';
      trackPageView('/', document.title);
      this.mountScreen('home', (m) => m.renderHomeScreen(this.mainContainer));
    } else if (path === '/about') {
      document.title = 'About — Vocabulary Growth & CEFR Milestones | monogenesis';
      trackPageView('/about', document.title);
      this.mountScreen('about', (m) => m.renderAboutScreen(this.mainContainer));
    } else if (path === '/blog') {
      document.title = 'Blog — Stories & Guides | monogenesis';
      trackPageView('/blog', document.title);
      this.mountScreen('blog', (m) => m.renderBlogScreen(this.mainContainer));
    } else if (blogPostMatch) {
      const slug = decodeURIComponent(blogPostMatch[1]);
      document.title = 'Blog — How monogenesis Works | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('blog', (m) => m.renderBlogScreen(this.mainContainer, slug));
    } else if (path === '/scripts') {
      document.title = 'Scripts & Writing Systems — Interactive Keyboards & Stroke Practice | monogenesis';
      trackPageView('/scripts', document.title);
      this.mountScreen('scripts', (m) => m.renderScriptsScreen(this.mainContainer));
    } else if (isJapaneseLanding) {
      document.title = 'Japanese Writing Systems — Hiragana, Katakana & Kanji | monogenesis';
      trackPageView('/scripts/japanese', document.title);
      this.mountScreen('scriptInfo', (m) => m.renderJapaneseScriptsLandingScreen(this.mainContainer));
    } else if (isKanjiHub) {
      document.title = 'Japanese Kanji (6,973) — Jōyō, Jinmeiyō & Hyōgai Decks | monogenesis';
      trackPageView('/scripts/japanese/kanji', document.title);
      this.mountScreen('kanji', (m) => m.renderKanjiHubScreen(this.mainContainer));
    } else if (kanjiCollectionMatch) {
      const colId = kanjiCollectionMatch[1].toLowerCase();
      const colTitles = {
        joyo: '2,136 Jōyō Kanji — Decks, Stroke Order & Etymology | monogenesis',
        jinmeiyo: '863 Jinmeiyō Kanji — Name, Nature & Everyday Kanji Decks | monogenesis',
        hyogai: '3,974 Hyōgai Kanji — Extended Dictionary & JIS Kanji Decks | monogenesis'
      };
      document.title = colTitles[colId] || 'Kanji Collection | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('kanji', (m) => m.renderKanjiCollectionScreen(this.mainContainer, colId));
    } else if (kanjiStudyMatch) {
      const deckId = decodeURIComponent(kanjiStudyMatch[1]);
      document.title = 'Kanji Flashcards | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('kanji', (m) => m.renderKanjiFlashcardsScreen(this.mainContainer, deckId));
    } else if (kanjiPracticeMatch) {
      const deckId = decodeURIComponent(kanjiPracticeMatch[1]);
      document.title = 'Kanji Stroke Order Practice | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('kanji', (m) => m.renderKanjiPracticeScreen(this.mainContainer, deckId));
    } else if (kanjiDeckMatch) {
      const deckId = decodeURIComponent(kanjiDeckMatch[1]);
      document.title = 'Kanji Deck | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('kanji', (m) => m.renderKanjiDeckScreen(this.mainContainer, deckId));
    } else if (infoMatch) {
      const scriptId = (infoMatch[1] || infoMatch[2]).toLowerCase();
      const infoTitles = {
        hiragana: 'Hiragana Guide, Romanisation & Phone Keyboard Layout | monogenesis',
        katakana: 'Katakana Guide, Romanisation & Phone Keyboard Layout | monogenesis',
        khmer: 'Khmer Script Guide, Phone Keyboard Layout & A/O Series Vowels | monogenesis',
        russian: 'Russian Cyrillic Alphabet & ЙЦУКЕН Phone Keyboard Layout | monogenesis',
        georgian: 'Georgian Mkhedruli Alphabet & Phone Keyboard Layout | monogenesis',
        thai: 'Thai Script (44 Consonants, Vowels & Tones) & Phone Keyboard | monogenesis',
        vietnamese: 'Vietnamese Alphabet (Chữ Quốc Ngữ & Tone Marks) & Keyboard | monogenesis',
        korean: 'Korean Hangul (한글) 40 Jamo & 2-Set Phone Keyboard Layout | monogenesis',
        arabic: 'Arabic Script (28 Letters & Hamza Forms) & Phone Keyboard | monogenesis'
      };
      document.title = infoTitles[scriptId] || 'Script Guide | monogenesis';
      trackPageView(path, document.title);
      window.scrollTo(0, 0);
      this.mountScreen('scriptInfo', (m) => m.renderScriptInfoScreen(this.mainContainer, { scriptId }));
    } else if (practiceMatch) {
      const scriptId = (practiceMatch[1] || practiceMatch[2]).toLowerCase();
      const practiceTitles = {
        hiragana: 'Hiragana Writing Practice — Interactive Stroke Order | monogenesis',
        katakana: 'Katakana Writing Practice — Interactive Stroke Order | monogenesis',
        khmer: 'Khmer Script Writing Practice — Interactive Stroke Order | monogenesis',
        thai: 'Thai Script Writing Practice | monogenesis',
        vietnamese: 'Vietnamese Alphabet Writing Practice | monogenesis',
        korean: 'Korean Hangul Writing Practice — Interactive Stroke Order | monogenesis',
        arabic: 'Arabic Script Writing Practice | monogenesis',
        russian: 'Russian Cyrillic Writing Practice | monogenesis',
        georgian: 'Georgian Mkhedruli Writing Practice | monogenesis'
      };
      document.title = practiceTitles[scriptId] || 'Script Practice | monogenesis';
      trackPageView(path, document.title);
      this.mountScreen('scriptPractice', (m) => m.renderScriptPracticeScreen(this.mainContainer, { scriptId }));
    } else if (path === '/signin') {
      if (Auth.isAuthenticated()) {
        navigate('#/languages');
      } else {
        document.title = 'Sign In | monogenesis';
        trackPageView('/signin', document.title);
        this.mountScreen('signin', (m) => m.renderSignInScreen(this.mainContainer));
      }
    } else if (path === '/languages') {
      document.title = 'Study Languages | monogenesis';
      trackPageView('/languages', document.title);
      this.mountScreen('studyLanguages', (m) => m.renderStudyLanguagesScreen(this.mainContainer));
    } else if (path === '/settings') {
      document.title = 'Settings | monogenesis';
      trackPageView('/settings', document.title);
      this.mountScreen('settings', (m) => m.renderSettingsScreen(this.mainContainer));
    } else {
      // Regex routes
      const studyMatch = path.match(/^\/languages\/([^/]+)\/decks\/([^/]+)\/study$/);
      if (studyMatch) {
        recordLanguageUsage(studyMatch[1]);
        const lang = getLanguageByCode(studyMatch[1])?.name || studyMatch[1].toUpperCase();
        document.title = `Flashcards (${lang}) | monogenesis`;
        trackPageView(path, document.title);
        this.mountScreen('flashcards', (m) => m.renderFlashcardsScreen(this.mainContainer, { code: studyMatch[1], deckId: studyMatch[2] }));
        return;
      }

      const deckWordsMatch = path.match(/^\/languages\/([^/]+)\/decks\/([^/]+)$/);
      if (deckWordsMatch) {
        recordLanguageUsage(deckWordsMatch[1]);
        const lang = getLanguageByCode(deckWordsMatch[1])?.name || deckWordsMatch[1].toUpperCase();
        document.title = `Deck Words (${lang}) | monogenesis`;
        trackPageView(path, document.title);
        this.mountScreen('deckWords', (m) => m.renderDeckWordsScreen(this.mainContainer, { code: deckWordsMatch[1], deckId: deckWordsMatch[2] }));
        return;
      }

      const decksMatch = path.match(/^\/languages\/([^/]+)\/decks$/);
      if (decksMatch) {
        recordLanguageUsage(decksMatch[1]);
        const lang = getLanguageByCode(decksMatch[1])?.name || decksMatch[1].toUpperCase();
        document.title = `Decks (${lang}) | monogenesis`;
        trackPageView(path, document.title);
        this.mountScreen(
          'decks',
          (m) => m.renderDecksScreen(this.mainContainer, { code: decksMatch[1] }),
          () => setTimeout(() => loadScreen('deckWords').catch(() => {}), 250)
        );
        return;
      }

      // Fallback
      document.title = 'Free Anki Alternative — Audio Flashcards, Vocabulary Tracker & Script Practice | monogenesis';
      trackPageView('/', document.title);
      this.mountScreen('home', (m) => m.renderHomeScreen(this.mainContainer));
    }
  }
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  if (window.__monogenesisAppInitialized) return;
  window.__monogenesisAppInitialized = true;
  const app = new App();
  app.init();
});
