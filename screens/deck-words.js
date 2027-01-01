import { t, getI18nBaseLang, getCachedWordMeaning, fetchWordMeaningTranslation, autoTranslateUi } from '../i18n.js?v=20270101_ignore_parens_translate';
import { getLanguageByCode, getLocalizedLanguageName, formatStudyTextHtml, formatStudyPronunciationHtml, getKhmerWordRomanisation, isKhmerAutoRomanisationEnabled, parseKhmerWordTokens, escapeHtml } from '../languages.js?v=20270101_ignore_parens_translate';
import { Api, getLocalStore, speakText, shouldAutoTranslateKhmerAdd, hasAnyAutoPronunciationEnabled, getWordListReadingDisplay, fetchWordListReading, getCachedJapaneseHiragana, getJapaneseCandidateHint, fetchJapaneseHiragana, getCachedWordRomanisation, translateTextToTarget, getTranslationCandidates, stripParentheticalForTranslation, shouldColorKhmer, shouldColorJapanese, copyToClipboard, showCopiedTooltip } from '../api.js?v=20270101_ignore_parens_translate';
import { Modal } from '../components/modal.js?v=20270101_ignore_parens_translate';
import { trackEvent } from '../analytics.js?v=20270101_ignore_parens_translate';
import { navigate } from '../app.js?v=20270101_ignore_parens_translate';
import { setupDraggableList } from '../components/drag-controller.js?v=20270101_ignore_parens_translate';
import { openKhmerWordZoomModal } from '../components/khmer-word-modal.js?v=20270101_ignore_parens_translate';
import { openJapaneseWordZoomModal, hasJapaneseScript, formatJapaneseStudyTextHtml, ensureJapaneseReadingTypesLoaded } from '../components/japanese-word-modal.js?v=20270101_ignore_parens_translate';

export function renderDeckWordsScreen(container, params = {}) {
  const langCode = params.code || 'ja';
  const deckId = params.deckId || 'inbox';
  const isAllDeck = deckId.toLowerCase() === 'all';
  const langInfo = getLanguageByCode(langCode);
  const currentBase = getI18nBaseLang();
  const localizedStudyLangName = getLocalizedLanguageName(langCode, currentBase);
  const localizedBaseLangName = getLocalizedLanguageName(currentBase, currentBase);
  // Exact-route + instance-scoped guard so stale async work from a previous visit can never re-render
  // over a different screen (or over a newer instance of this one).
  const mountToken = Symbol('deck-words-screen');
  container.__mountToken = mountToken;
  const isStillMounted = () => {
    if (container.__mountToken !== mountToken) return false;
    const hash = (window.location.hash || '').split('?')[0].replace(/\/+$/, '');
    return hash === `#/languages/${langCode}/decks/${deckId}`;
  };

  const scriptKeyboardLink = langCode === 'ja'
    ? { url: '/scripts/japanese', icon: 'あ', label: t('scripts') || 'Scripts' }
    : langCode === 'km'
    ? { url: '/scripts/khmer', icon: 'ក', label: 'Khmer Keyboard' }
    : langCode === 'ru'
    ? { url: '/scripts/russian', icon: 'Я', label: 'Russian Keyboard' }
    : langCode === 'ka'
    ? { url: '/scripts/georgian', icon: 'ა', label: 'Georgian Keyboard' }
    : null;

  let currentSort = !isAllDeck ? 'custom' : 'newest';
  let searchQuery = '';
  let refreshSeq = 0;
  let autoPronRunId = 0;

  // Instant optimistic render from local store
  const store = getLocalStore();
  let rawWords = (store.words[langCode] || []).filter(w => deckId === 'all' || w.deckId === deckId);
  let words = currentSort === 'custom'
    ? rawWords.sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)))
    : rawWords.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  let allDecks = store.decks[langCode] || [
    { deckId: 'inbox', name: 'Inbox', icon: '📥', langCode, isDefault: true },
    { deckId: 'emotions', name: 'Emotions', icon: '❤️', langCode, isDefault: true },
    { deckId: 'verbs', name: 'Verbs', icon: '🏃🏽‍♀️', langCode, isDefault: true },
    { deckId: 'adjectives', name: 'Adjectives', icon: '🔥', langCode, isDefault: true },
    { deckId: 'nouns', name: 'Nouns', icon: '👘', langCode, isDefault: true },
    { deckId: 'colors', name: 'Colors', icon: '🌈', langCode, isDefault: true },
    { deckId: 'fruits', name: 'Fruits', icon: '🍏', langCode, isDefault: true },
    { deckId: 'numbers', name: 'Numbers', icon: '🔢', langCode, isDefault: true },
    { deckId: 'all', name: 'All', icon: '📚', langCode, isDefault: true }
  ];

  // Render immediately on frame 0 (0ms latency!)
  render();
  if (langCode === 'ja' || words.some(w => hasJapaneseScript(w.studyWord))) {
    ensureJapaneseReadingTypesLoaded().then((loaded) => {
      if (loaded && isStillMounted()) render();
    });
  }
  translateWordMeanings();

  // If opened from the Decks page search button, focus the search input synchronously
  const pendingSearchFocus = window.__pendingDeckSearchFocus;
  if (pendingSearchFocus && pendingSearchFocus.langCode === langCode && pendingSearchFocus.deckId === deckId) {
    window.__pendingDeckSearchFocus = null;
    const searchInput = container.querySelector('#word-search-input');
    if (searchInput) {
      searchInput.focus();
    }
  }

  Api.syncLocalToCloud().catch(() => {});

  // Re-render live if cross-device settings (e.g. Auto Hiragana, Auto Romanisation, Colors) sync while viewing this deck
  const onSettingsChanged = () => {
    if (!isStillMounted()) {
      window.removeEventListener?.('vocab-settings-changed', onSettingsChanged);
      return;
    }
    render();
  };
  window.addEventListener?.('vocab-settings-changed', onSettingsChanged);

  // Background async refresh from DynamoDB
  async function refreshBackground() {
    if (!isStillMounted()) return;
    const mySeq = ++refreshSeq;
    try {
      const oldDataStr = JSON.stringify(words.map(w => ({ id: w.wordId, order: w.order, study: w.studyWord, base: w.baseWord, deck: w.deckId, pron: w.pronunciation || '', hira: w.hiragana || '', rom: w.romanisation || '' })));
      const oldDeckName = getDeckDisplayName(deckId);
      const oldDecksSig = JSON.stringify(allDecks.map(d => ({ id: d.deckId, name: d.name, icon: d.icon, hidden: d.hidden })));

      const [wordsRes, decksRes] = await Promise.all([
        Api.getWords(langCode, deckId, currentSort),
        Api.getDecks(langCode)
      ]);
      if (!isStillMounted() || mySeq !== refreshSeq) return;
      words = wordsRes.words || [];
      allDecks = decksRes.decks || [];

      const newDataStr = JSON.stringify(words.map(w => ({ id: w.wordId, order: w.order, study: w.studyWord, base: w.baseWord, deck: w.deckId, pron: w.pronunciation || '', hira: w.hiragana || '', rom: w.romanisation || '' })));
      const newDeckName = getDeckDisplayName(deckId);
      const newDecksSig = JSON.stringify(allDecks.map(d => ({ id: d.deckId, name: d.name, icon: d.icon, hidden: d.hidden })));
      if (oldDataStr !== newDataStr || oldDeckName !== newDeckName || oldDecksSig !== newDecksSig) {
        const activeEl = document.activeElement;
        const isUserInteractingWithDropdown = activeEl && activeEl.closest('.word-move-dropdown');
        const isSearchFocused = activeEl && activeEl.id === 'word-search-input';
        const selStart = isSearchFocused ? activeEl.selectionStart : null;
        const selEnd = isSearchFocused ? activeEl.selectionEnd : null;
        if (isUserInteractingWithDropdown) {
          activeEl.addEventListener('blur', () => {
            if (!isStillMounted() || mySeq !== refreshSeq) return;
            render();
            translateWordMeanings();
          }, { once: true });
        } else {
          render();
          translateWordMeanings();
          if (isSearchFocused) {
            const nextSearch = container.querySelector('#word-search-input');
            if (nextSearch) {
              nextSearch.focus();
              try {
                if (selStart !== null && selEnd !== null) {
                  nextSearch.setSelectionRange(selStart, selEnd);
                }
              } catch (e) {}
            }
          }
        }
      }
    } catch (err) {
      console.warn('Background words refresh:', err);
    }
  }
  refreshBackground();

  // Dynamically hydrate auto Hiragana / auto Romanisation on word list rows that need it
  function hydrateAutoPronunciations(targetWords = words) {
    if (langCode === 'km' || !hasAnyAutoPronunciationEnabled(langCode)) return;
    const runId = ++autoPronRunId;
    const queue = [];
    for (const w of targetWords) {
      if (!(w.studyWord || '').trim()) continue;
      const disp = getWordListReadingDisplay(w, langCode);
      if (disp.needsHydrate) {
        queue.push(w);
      }
    }
    if (queue.length === 0) return;

    let cursor = 0;
    const concurrency = 3;
    const worker = async () => {
      while (cursor < queue.length) {
        if (!isStillMounted() || runId !== autoPronRunId) return;
        const w = queue[cursor++];
        let autoText = await fetchWordListReading(w, langCode);
        // Retry once after a brief backoff if a mobile network blip or rate limit returned empty
        if (!autoText && isStillMounted() && runId === autoPronRunId) {
          await new Promise(r => setTimeout(r, 600));
          if (!isStillMounted() || runId !== autoPronRunId) return;
          autoText = await fetchWordListReading(w, langCode);
        }
        if (!isStillMounted() || runId !== autoPronRunId || !autoText) continue;
        const el = container.querySelector(`[data-auto-pron-id="${w.wordId}"]`);
        if (el) {
          el.textContent = autoText;
          el.style.display = '';
          if (langCode === 'ja' && /[\u3040-\u309F]/.test(autoText)) {
            el.classList.add('is-modal-clickable');
            el.setAttribute('data-hiragana-modal-trigger', 'true');
            el.setAttribute('title', 'Open hiragana modal');
          } else {
            el.classList.remove('is-modal-clickable');
            el.removeAttribute('data-hiragana-modal-trigger');
            el.removeAttribute('title');
          }
        }
      }
    };
    for (let i = 0; i < Math.min(concurrency, queue.length); i++) {
      worker();
    }
  }

  // Dynamically translate all base meanings to the active base language
  function translateWordMeanings() {
    for (const w of words) {
      fetchWordMeaningTranslation(w.studyWord, w.baseWord, langCode, currentBase).then(trans => {
        if (!isStillMounted()) return;
        if (trans) {
          const el = container.querySelector(`[data-word-base-id="${w.wordId}"]`);
          if (el && el.textContent !== trans) {
            el.textContent = trans;
          }
        }
      });
    }
  }

  function getDeckDisplayName(dId) {
    if (dId === 'all') return t('all');
    const match = allDecks.find(d => d.deckId === dId);
    const dName = match?.name;
    if (dId === 'inbox') {
      if (!dName || dName === 'Inbox' || dName === 'inbox') return t('inbox') || 'Inbox';
      return dName;
    }
    if (dId === 'emotions') {
      if (!dName || dName === 'Emotions' || dName === 'emotions') return t('emotions') || 'Emotions';
      return dName;
    }
    if (dId === 'verbs') {
      if (!dName || dName === 'Verbs' || dName === 'verbs') return t('verbs') || 'Verbs';
      return dName;
    }
    if (dId === 'adjectives') {
      if (!dName || dName === 'Adjectives' || dName === 'adjectives') return t('adjectives') || 'Adjectives';
      return dName;
    }
    if (dId === 'nouns') {
      if (!dName || dName === 'Nouns' || dName === 'nouns') return t('nouns') || 'Nouns';
      return dName;
    }
    if (dId === 'colors' || dId === 'colours') {
      if (!dName || dName === 'Colors' || dName === 'Colours' || dName === 'colors' || dName === 'colours') return t('colors') || t('colours') || 'Colors';
      return dName;
    }
    if (dId === 'fruits') {
      if (!dName || dName === 'Fruits' || dName === 'fruits') return t('fruits') || 'Fruits';
      return dName;
    }
    if (dId === 'numbers') {
      if (!dName || dName === 'Numbers' || dName === 'numbers') return t('numbers') || 'Numbers';
      return dName;
    }
    if (dId === 'nouns_practice') {
      if (!dName || dName === 'Nouns practice' || dName === 'Nouns (practice)' || dName === 'nouns_practice') return t('nounsPractice') || 'Nouns (practice)';
      return dName;
    }
    if (dId === 'nouns_mastered') {
      if (!dName || dName === 'Nouns mastered' || dName === 'Nouns (mastered)' || dName === 'nouns_mastered') return t('nounsMastered') || 'Nouns (mastered)';
      return dName;
    }
    if (dId === 'practicing') {
      if (!dName || dName === 'Practicing') return t('practicing');
      return dName;
    }
    if (dId === 'mastered') {
      if (!dName || dName === 'Mastered') return t('mastered');
      return dName;
    }
    if (dName) return dName;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dId) || /^deck_[a-z0-9]+$/i.test(dId)) {
      return t('deck') || 'Deck';
    }
    return dId;
  }

  function render() {
    if (!isStillMounted()) return;

    const isAllDeck = deckId.toLowerCase() === 'all';
    const deckName = getDeckDisplayName(deckId);
    const q = searchQuery.toLowerCase().trim();

    const filteredWords = q ? words.filter(w => {
      const studyMatch = (w.studyWord || '').toLowerCase().includes(q);
      const baseMatch = (w.baseWord || '').toLowerCase().includes(q);
      const pronMatch = (w.pronunciation || '').toLowerCase().includes(q);
      const hiraMatch = (w.hiragana || '').toLowerCase().includes(q);
      const romMatch = (w.romanisation || '').toLowerCase().includes(q);
      const dynamicBase = (getCachedWordMeaning(w.studyWord, w.baseWord, langCode, currentBase) || '').toLowerCase();
      const dynamicMatch = dynamicBase.includes(q);
      return studyMatch || baseMatch || pronMatch || hiraMatch || romMatch || dynamicMatch;
    }) : words;

    const canDrag = !isAllDeck && !q && currentSort === 'custom';

    container.innerHTML = `
      <div class="screen-header">
        <div class="screen-title-group">
          <div class="screen-lang-tag">
            <span>${langInfo.flag}</span>
            <span>${localizedStudyLangName}</span>
          </div>
          <h2 class="screen-title">${deckName}</h2>
        </div>
        <div class="screen-actions">
          ${scriptKeyboardLink ? `
            <a href="${scriptKeyboardLink.url}" class="btn btn-secondary" id="open-script-kb-btn" title="${scriptKeyboardLink.label}" style="text-decoration: none;">
              <span>${scriptKeyboardLink.icon}</span>
              <span>${scriptKeyboardLink.label}</span>
            </a>
          ` : ''}
          ${words.length > 0 ? `
            <a href="#/languages/${langCode}/decks/${deckId}/study" class="btn btn-primary" id="study-deck-btn" data-i18n="studyDeck">
              ${t('studyDeck')}
            </a>
          ` : ''}
          <button class="btn btn-secondary" id="add-word-btn">
            + <span data-i18n="addWord">${t('addWord')}</span>
          </button>
        </div>
      </div>

      <div class="word-list-container">
        <div class="word-list-toolbar">
          <div class="word-search-wrapper">
            <svg class="word-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.3-4.3"/>
            </svg>
            <input type="text" 
                   id="word-search-input" 
                   class="word-search-input" 
                   placeholder="${t('searchWords') || 'Search words in deck...'}" 
                   value="${searchQuery.replace(/"/g, '&quot;')}" 
                   autocomplete="off">
            ${searchQuery ? `<button type="button" id="word-search-clear" class="word-search-clear-btn" title="Clear">✕</button>` : ''}
          </div>

          <div class="word-list-toolbar-meta">
            <div class="sort-select-wrapper">
              <span data-i18n="sortBy">${t('sortBy')}</span>:
              <select class="sort-select" id="sort-dropdown">
                <option value="newest" ${currentSort === 'newest' ? 'selected' : ''}>${t('sortNewest')}</option>
                <option value="alpha" ${currentSort === 'alpha' ? 'selected' : ''}>${t('sortAlpha')}</option>
                <option value="custom" ${currentSort === 'custom' ? 'selected' : ''}>${t('sortCustom')}</option>
              </select>
            </div>
            <span class="word-count-badge">
              ${q ? `${filteredWords.length} / ${words.length}` : `${words.length}`} ${words.length === 1 ? t('word') : t('words')}
            </span>
          </div>
        </div>

        <div id="words-list">
          ${filteredWords.map((w, index) => {
            const initialMeaning = getCachedWordMeaning(w.studyWord, w.baseWord, langCode, currentBase);
            const isKhmerDeck = langCode === 'km';
            const isKhmerWord = /[\u1780-\u17FF]/.test(w.studyWord || '');
            const isJapaneseWord = langCode === 'ja' || hasJapaneseScript(w.studyWord || '');
            const khmerPronHtml = isKhmerDeck ? formatStudyPronunciationHtml(w.pronunciation, w.studyWord, langCode) : '';
            const nonKhmerReading = !isKhmerDeck ? getWordListReadingDisplay(w, langCode) : null;
            const showReadingSlot = Boolean(nonKhmerReading && (nonKhmerReading.text || nonKhmerReading.needsHydrate));
            const hasReadingHiragana = Boolean(langCode === 'ja' && nonKhmerReading?.text && /[\u3040-\u309F]/.test(nonKhmerReading.text));
            const personalNote = !isKhmerDeck ? String(w.pronunciation || '').trim() : '';
            const studyHasKanji = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(w.studyWord || '');
            const studyHasHiragana = /[\u3040-\u309F]/.test(w.studyWord || '');
            const studyModalTitle = isJapaneseWord
              ? (studyHasKanji ? 'Open kanji modal' : (studyHasHiragana ? 'Open hiragana modal' : 'Open katakana modal'))
              : (isKhmerWord ? 'Open Khmer breakdown' : '');
            const rowTitle = (!isJapaneseWord && !isKhmerWord) ? `${t('editWord')} (Click to edit)` : '';

            return `
              <div class="word-row ${canDrag ? 'draggable-row' : ''}" 
                   ${canDrag ? 'draggable="true"' : ''}
                   data-word-id="${w.wordId}" 
                   data-index="${index}">
                <div class="word-main-row">
                  <div class="word-content edit-word-trigger" data-word-id="${w.wordId}" ${rowTitle ? `title="${escapeHtml(rowTitle)}"` : ''}>
                    <div class="word-study-row">
                      <span class="word-study ${(isJapaneseWord || isKhmerWord) ? 'is-modal-clickable' : ''}" data-study-text="${escapeHtml(w.studyWord)}" ${studyModalTitle ? `title="${escapeHtml(studyModalTitle)}"` : ''}>${isJapaneseWord ? formatJapaneseStudyTextHtml(w.studyWord, shouldColorJapanese()) : formatStudyTextHtml(w.studyWord)}</span>
                      ${isKhmerDeck
                        ? (khmerPronHtml ? `<span class="word-pronunciation">${khmerPronHtml}</span>` : '')
                        : (showReadingSlot
                            ? `<span class="word-pronunciation ${hasReadingHiragana ? 'is-modal-clickable' : ''}" data-auto-pron-id="${w.wordId}" ${hasReadingHiragana ? 'data-hiragana-modal-trigger="true" title="Open hiragana modal"' : ''} ${nonKhmerReading.text ? '' : 'style="display: none;"'}>${escapeHtml(nonKhmerReading.text)}</span>`
                            : '')}
                    </div>
                    <div class="word-base" data-word-base-id="${w.wordId}">${initialMeaning}</div>
                    ${personalNote ? `<div class="word-note-text">${escapeHtml(personalNote)}</div>` : ''}
                  </div>
                  ${canDrag ? `
                    <div class="word-drag-handle" title="${t('dragToReorder') || 'Hold / drag to reorder'}" onclick="event.preventDefault(); event.stopPropagation();">⋮⋮</div>
                  ` : ''}
                </div>

                <div class="word-actions" draggable="false" ondragstart="event.preventDefault(); event.stopPropagation();">
                  <select class="move-select word-move-dropdown" data-word-id="${w.wordId}" title="${t('moveWord')}" draggable="false" onclick="event.stopPropagation();">
                    <option value="" disabled selected>${t('moveWord')}...</option>
                    ${allDecks.filter(d => d.deckId !== 'all').map(d => {
                      const isCurrent = d.deckId === w.deckId;
                      return `<option value="${d.deckId}" ${isCurrent ? 'disabled' : ''}>${isCurrent ? `✓ ${getDeckDisplayName(d.deckId)} (Current)` : getDeckDisplayName(d.deckId)}</option>`;
                    }).join('')}
                  </select>

                  ${(w.studyWord || '').trim() ? `
                    <button class="tile-action-btn speak-word-btn" 
                            data-word-id="${w.wordId}" 
                            title="Listen in ${localizedStudyLangName}">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
                        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
                      </svg>
                    </button>
                  ` : ''}

                  <button class="tile-action-btn edit-word-btn" 
                          data-word-id="${w.wordId}" 
                          title="${t('editWord')}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                      <path d="m15 5 4 4"/>
                    </svg>
                  </button>

                  <button class="tile-action-btn delete-hover delete-word-btn" 
                          data-word-id="${w.wordId}" 
                          data-deck-id="${w.deckId || 'practicing'}" 
                          title="${t('delete')}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
                      <path d="M3 6h18"/>
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                    </svg>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        ${words.length === 0 ? `
          <div class="empty-state">
            <p data-i18n="noWordsYet">${t('noWordsYet')}</p>
          </div>
        ` : (filteredWords.length === 0 ? `
          <div class="empty-state">
            <p data-i18n="noWordsMatching">${t('noWordsMatching') || 'No words matching your search.'}</p>
          </div>
        ` : '')}
      </div>
    `;

    autoTranslateUi(container);
    hydrateAutoPronunciations(filteredWords);

    const addWordBtn = container.querySelector('#add-word-btn');
    if (addWordBtn) addWordBtn.addEventListener('click', openAddWordModal);

    const studyDeckBtn = container.querySelector('#study-deck-btn');
    if (studyDeckBtn) {
      studyDeckBtn.addEventListener('click', (e) => {
        e.preventDefault();
        trackEvent('study_deck_click', { langCode, deckId, wordCount: words.length });
        navigate(`#/languages/${langCode}/decks/${deckId}/study`);
      });
    }

    const sortDropdown = container.querySelector('#sort-dropdown');
    if (sortDropdown) {
      sortDropdown.addEventListener('change', async (e) => {
        currentSort = e.target.value;
        trackEvent('sort_words', { langCode, deckId, sort: currentSort });
        if (currentSort === 'custom') {
          words.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        } else if (currentSort === 'newest') {
          words.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        } else if (currentSort === 'alpha') {
          words.sort((a, b) => (a.studyWord || '').localeCompare(b.studyWord || ''));
        }
        render();
        refreshBackground();
      });
    }

    container.querySelectorAll('.word-move-dropdown').forEach(select => {
      select.addEventListener('mousedown', (e) => e.stopPropagation());
      select.addEventListener('pointerdown', (e) => e.stopPropagation());

      select.addEventListener('change', async (e) => {
        const wordId = select.getAttribute('data-word-id');
        const toDeckId = e.target.value;
        if (!toDeckId) return;

        const wordObj = words.find(w => w.wordId === wordId);
        const fromDeckId = (wordObj && wordObj.deckId && wordObj.deckId.toLowerCase() !== 'all') ? wordObj.deckId : deckId;

        // Instant Optimistic UI Update:
        refreshSeq++;
        if (!isAllDeck) {
          words = words.filter(w => w.wordId !== wordId);
        } else if (wordObj) {
          wordObj.deckId = toDeckId;
        }
        render();
        translateWordMeanings();

        try {
          await Api.moveWord(langCode, wordId, fromDeckId, toDeckId);
          trackEvent('move_word', { langCode, fromDeckId, toDeckId });
          refreshBackground();
        } catch (err) {
          console.error('Failed to move word:', err);
        }
      });
    });

    container.querySelectorAll('.speak-word-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const wordId = btn.getAttribute('data-word-id');
        const wordObj = words.find(w => w.wordId === wordId);
        if (wordObj && wordObj.studyWord) {
          trackEvent('speak_word', { langCode, wordId });
          const speakInput = (langCode === 'ja' && (wordObj.hiragana || '').trim())
            ? wordObj.hiragana.trim()
            : wordObj.studyWord;
          speakText(speakInput, langCode, btn);
        }
      });
    });

    // Word Click & Edit Word Handlers
    container.querySelectorAll('.edit-word-btn, .edit-word-trigger').forEach(trigger => {
      trigger.addEventListener('click', (e) => {
        // If text was selected / highlighted with the mouse, do not open modal
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;

        if (e.target.closest('.word-actions') && !e.target.closest('.edit-word-btn')) return;
        const wordId = trigger.getAttribute('data-word-id');
        const wordObj = words.find(w => w.wordId === wordId);
        if (!wordObj) return;

        const isEditButton = Boolean(trigger.classList.contains('edit-word-btn') || e.target.closest('.edit-word-btn'));
        const hiraTriggerEl = !isEditButton ? e.target.closest('[data-hiragana-modal-trigger="true"]') : null;
        const hasKhmerScript = /[\u1780-\u17FF]/.test(wordObj.studyWord || '');
        const isJapaneseWord = langCode === 'ja' || hasJapaneseScript(wordObj.studyWord || '');

        if (hiraTriggerEl && langCode === 'ja') {
          const pillText = (hiraTriggerEl.textContent || '').trim();
          const hiraChars = (pillText.match(/[\u3040-\u309F\u30FC]+/g) || []).join('');
          if (hiraChars) {
            const romMatch = pillText.match(/\(([^)]+)\)/);
            openJapaneseWordZoomModal({
              ...wordObj,
              studyWord: hiraChars,
              pronunciation: romMatch ? romMatch[1].trim() : ''
            }, { langCode, modalMode: 'hiragana' });
            return;
          }
        }

        if (!isEditButton && hasKhmerScript) {
          openKhmerWordZoomModal(wordObj);
        } else if (!isEditButton && isJapaneseWord) {
          openJapaneseWordZoomModal(wordObj, { langCode });
        } else {
          openEditWordModal(wordObj);
        }
      });
    });

    container.querySelectorAll('.delete-word-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const wordId = btn.getAttribute('data-word-id');
        const targetDeck = btn.getAttribute('data-deck-id') || deckId;
        const wordObj = words.find(w => w.wordId === wordId);
        const displayName = wordObj ? (wordObj.studyWord || wordObj.baseWord || 'Word') : 'this word';

        Modal.confirmDeleteWord({
          wordName: displayName,
          onConfirm: async () => {
            try {
              refreshSeq++;
              words = words.filter(w => w.wordId !== wordId);
              render();
              await Api.deleteWord(langCode, targetDeck, wordId);
              trackEvent('delete_word', { langCode, deckId: targetDeck, wordId });
              refreshBackground();
            } catch (err) {
              console.error('Failed to delete word:', err);
            }
          }
        });
      });
    });

    const searchInput = container.querySelector('#word-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        const selStart = e.target.selectionStart;
        const selEnd = e.target.selectionEnd;
        searchQuery = val;
        render();
        const nextInput = container.querySelector('#word-search-input');
        if (nextInput) {
          nextInput.focus();
          try {
            nextInput.setSelectionRange(selStart, selEnd);
          } catch (err) {}
        }
      });
    }

    const searchClearBtn = container.querySelector('#word-search-clear');
    if (searchClearBtn) {
      searchClearBtn.addEventListener('click', () => {
        searchQuery = '';
        render();
        const nextInput = container.querySelector('#word-search-input');
        if (nextInput) nextInput.focus();
      });
    }

    if (canDrag) {
      setupWordDragAndDrop();
    }
  }

  function setupWordDragAndDrop() {
    const listEl = container.querySelector('#words-list');
    if (!listEl) return;

    setupDraggableList({
      container: listEl,
      itemSelector: '.draggable-row',
      getItemKey: (el) => el.getAttribute('data-word-id'),
      onReorder: async (fromIdx, toIdx) => {
        if (currentSort !== 'custom') {
          currentSort = 'custom';
          const sortDropdown = container.querySelector('#sort-dropdown');
          if (sortDropdown) sortDropdown.value = 'custom';
        }

        const [moved] = words.splice(fromIdx, 1);
        words.splice(toIdx, 0, moved);

        const orderList = words.map((w, idx) => {
          w.order = idx;
          return { wordId: w.wordId, order: idx };
        });

        render();
        translateWordMeanings();

        try {
          await Api.reorderWords(langCode, deckId, orderList);
          trackEvent('reorder_words', { langCode, deckId, count: words.length });
        } catch (err) {
          console.error('Failed to save word reorder:', err);
        }
      }
    });
  }

  function getBaseExample() {
    const code = currentBase.toLowerCase().split('-')[0];
    if (code === 'ko') return '예: 감사합니다';
    if (code === 'ru') return 'например, Спасибо';
    if (code === 'es') return 'ej. Gracias';
    if (code === 'fr') return 'ex. Merci';
    if (code === 'de') return 'z.B. Danke';
    if (code === 'ja') return '例: ありがとう';
    if (code === 'zh') return '例如：谢谢';
    if (code === 'id') return 'misal: Terima kasih';
    if (code === 'hi') return 'उदा. धन्यवाद';
    if (code === 'pa') return 'ਜਿਵੇਂ: ਧੰਨਵਾਦ';
    return 'e.g. Thank you';
  }

  function getStudyExample() {
    const code = langCode.toLowerCase().split('-')[0];
    if (code === 'ja') return 'ありがとう\narigatou';
    if (code === 'ru') return 'Спасибо\nspasibo';
    if (code === 'zh') return '谢谢\nxièxie';
    if (code === 'ko') return '감사합니다\ngamsahamnida';
    if (code === 'ar') return 'شكرا\nshukran';
    if (code === 'ka') return 'მადლობა\nmadloba';
    if (code === 'es') return 'Gracias\ngrah-syahs';
    return 'e.g. Word in script\nTransliteration / romanization';
  }

  function reloadFromLocalAndCloud() {
    const updatedStore = getLocalStore();
    let updatedRaw = (updatedStore.words[langCode] || []).filter(w => deckId === 'all' || w.deckId === deckId);
    if (currentSort === 'alpha') {
      words = updatedRaw.sort((a, b) => (a.studyWord || '').localeCompare(b.studyWord || ''));
    } else if (currentSort === 'custom') {
      words = updatedRaw.sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
    } else {
      words = updatedRaw.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    render();
    translateWordMeanings();
    refreshBackground();
  }
  container._reloadDeckWords = reloadFromLocalAndCloud;

  function bindKhmerLiveRomanisation(studyInput, pronInput, previewEl, isEdit = false) {
    if (!studyInput || !pronInput || !previewEl) return;
    if (langCode !== 'km') return;

    let lastAutoBreakdown = getKhmerWordRomanisation(studyInput.value || '');

    if (isEdit && !pronInput.value.trim() && lastAutoBreakdown && isKhmerAutoRomanisationEnabled()) {
      pronInput.value = lastAutoBreakdown;
    }

    function updatePreview() {
      const studyVal = studyInput.value || '';
      const autoBreakdown = getKhmerWordRomanisation(studyVal);
      const pronVal = pronInput.value.trim();

      if (!isKhmerAutoRomanisationEnabled() || (!autoBreakdown && !(langCode === 'km' && pronVal))) {
        previewEl.style.display = 'none';
        previewEl.innerHTML = '';
        return;
      }

      const displayTarget = pronVal || autoBreakdown;
      const html = formatStudyPronunciationHtml(displayTarget, studyVal, langCode);
      if (html) {
        previewEl.style.display = 'flex';
        previewEl.innerHTML = `<span class="khmer-live-rom-badge">Romanisation</span><span class="khmer-live-rom-text">${html}</span>`;
      } else {
        previewEl.style.display = 'none';
        previewEl.innerHTML = '';
      }
    }

    studyInput.addEventListener('input', () => {
      const nextBreakdown = getKhmerWordRomanisation(studyInput.value || '');
      if (isKhmerAutoRomanisationEnabled()) {
        const curPron = pronInput.value.trim();
        if (!curPron || curPron === lastAutoBreakdown) {
          pronInput.value = nextBreakdown;
        } else if (lastAutoBreakdown && curPron.endsWith(lastAutoBreakdown)) {
          const idx = pronInput.value.lastIndexOf(lastAutoBreakdown);
          const prefix = pronInput.value.slice(0, idx);
          pronInput.value = nextBreakdown ? (prefix + nextBreakdown) : prefix.replace(/\s*=\s*$/, '');
        } else if (curPron.endsWith('=') && nextBreakdown) {
          pronInput.value = `${curPron} ${nextBreakdown}`;
        } else if (!curPron.includes('=') && !curPron.includes('+') && nextBreakdown) {
          pronInput.value = `${curPron} = ${nextBreakdown}`;
        }
      }
      lastAutoBreakdown = nextBreakdown;
      updatePreview();
    });

    pronInput.addEventListener('input', () => {
      updatePreview();
    });

    updatePreview();
  }

  function openAddWordModal() {
    const baseExample = getBaseExample();
    const studyExample = getStudyExample();
    const targetDestinationDeck = deckId.toLowerCase() === 'all'
      ? (allDecks.find(d => d.deckId.toLowerCase() !== 'all')?.deckId || 'practicing')
      : deckId;
    const isKhmer = langCode === 'km';
    const isJapanese = langCode === 'ja';
    const canAutoTranslate = Boolean(langCode) && langCode.toLowerCase().split('-')[0] !== currentBase.toLowerCase().split('-')[0];
    let isAutoTranslateMode = canAutoTranslate && (!isKhmer || shouldAutoTranslateKhmerAdd());

    let latestTranslatedWord = '';
    let lastTranslatedBase = '';
    let currentCandidates = [];
    let jaHintRunId = 0;

    const contentHtml = `
      ${canAutoTranslate ? `
        <div class="add-word-mode-bar" style="display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);">
          <span class="form-label" style="margin-bottom: 0;">Input Mode</span>
          <div class="segmented-control" role="group" aria-label="Add Word Input Mode">
            <button type="button" class="segmented-btn ${isAutoTranslateMode ? 'is-active' : ''}" data-add-mode="auto" title="Auto-translate from ${localizedBaseLangName}">
              ✨ Auto-Translate
            </button>
            <button type="button" class="segmented-btn ${!isAutoTranslateMode ? 'is-active' : ''}" data-add-mode="manual" title="Type ${localizedStudyLangName} manually">
              ✍️ Manual Entry
            </button>
          </div>
        </div>
      ` : ''}

      <div class="form-group">
        <label class="form-label">${t('wordInBase', { lang: localizedBaseLangName })}</label>
        <input type="text" class="form-input" id="new-base-word-input" placeholder="${baseExample}" autofocus autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" />
        ${canAutoTranslate ? `
          <div id="khmer-auto-translate-preview" class="khmer-auto-translate-box" style="display: none;">
            <div class="khmer-auto-translate-header">
              <span class="khmer-auto-translate-tag">${langInfo.flag || '🌐'} ${localizedStudyLangName} Translation</span>
              <span id="khmer-translate-status" class="khmer-auto-translate-status"></span>
            </div>
            <div class="khmer-select" id="khmer-select">
              <div class="khmer-auto-translate-result khmer-select-trigger" id="khmer-options-toggle" role="button" tabindex="0" aria-haspopup="listbox" aria-expanded="false">
                <span id="khmer-translated-text" class="khmer-translated-word"></span>
                <span id="khmer-translated-rom" class="khmer-translated-rom"></span>
                <button type="button" id="khmer-auto-translate-speaker" class="khmer-auto-translate-speaker" title="Listen to pronunciation" style="display: none;">🔊</button>
                <svg class="khmer-select-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display: none;"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </div>
              <div id="khmer-auto-translate-options" class="khmer-select-menu" role="listbox" style="display: none;"></div>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="form-group" id="manual-study-word-group" style="${isAutoTranslateMode ? 'display: none;' : ''}">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.35rem;">
          <label class="form-label" style="margin-bottom: 0;">${localizedStudyLangName} Translation</label>
          ${scriptKeyboardLink ? `
            <a href="${scriptKeyboardLink.url}" class="btn btn-secondary btn-sm" style="padding: 0.22rem 0.6rem; font-size: 0.76rem; text-decoration: none;" title="${scriptKeyboardLink.label}">
              <span>${scriptKeyboardLink.icon}</span>
              <span>${scriptKeyboardLink.label}</span>
            </a>
          ` : ''}
        </div>
        <textarea class="form-input" id="new-study-word-input" rows="2" placeholder="${studyExample}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"></textarea>
        <div id="new-khmer-rom-preview" class="khmer-live-rom-preview" style="display: none;"></div>
      </div>

      <div class="form-group">
        <label class="form-label">${t('pronunciationNotes')}</label>
        <textarea class="form-input" id="new-pronunciation-input" rows="2" placeholder="e.g. Tone, phonetic hints, or context notes" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"></textarea>
      </div>
    `;

    const overlay = Modal.open({
      title: t('addWord'),
      contentHtml,
      confirmText: t('save'),
      onConfirm: async (modalEl) => {
        const baseInput = modalEl.querySelector('#new-base-word-input');
        const studyInput = modalEl.querySelector('#new-study-word-input');
        const pronInput = modalEl.querySelector('#new-pronunciation-input');
        const confirmBtn = modalEl.querySelector('#modal-confirm');

        const baseWord = baseInput ? baseInput.value.trim() : '';
        let studyWord = studyInput ? studyInput.value.trim() : '';

        if (isAutoTranslateMode) {
          const queryBase = stripParentheticalForTranslation(baseWord);
          if (!queryBase) {
            baseInput?.focus();
            return false;
          }

          if (!latestTranslatedWord || lastTranslatedBase !== queryBase) {
            if (confirmBtn) {
              confirmBtn.disabled = true;
              confirmBtn.textContent = 'Translating...';
            }
            try {
              const candidates = await getTranslationCandidates(queryBase, langCode, currentBase);
              studyWord = candidates[0] || '';
              latestTranslatedWord = studyWord;
              lastTranslatedBase = queryBase;
            } catch (e) {}
          } else {
            studyWord = latestTranslatedWord;
          }

          if (!studyWord) {
            alert(`Unable to find ${localizedStudyLangName} translation. Please check connection, try another term, or switch to Manual Entry.`);
            if (confirmBtn) {
              confirmBtn.disabled = false;
              confirmBtn.textContent = t('save');
            }
            return false;
          }
        }

        let pronunciation = pronInput ? pronInput.value.trim() : '';
        if (!pronunciation && langCode === 'km' && isKhmerAutoRomanisationEnabled()) {
          pronunciation = getKhmerWordRomanisation(studyWord);
        }

        if (!baseWord && !studyWord) return false;

        try {
          if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Saving...';
          }
          await Api.addWord(langCode, targetDestinationDeck, baseWord, studyWord, pronunciation);
          trackEvent('add_word', { langCode, deckId: targetDestinationDeck, hasPronunciation: !!pronunciation, autoTranslated: isAutoTranslateMode });
          if (container._reloadDeckWords) {
            container._reloadDeckWords();
          } else {
            reloadFromLocalAndCloud();
          }
          return true;
        } catch (err) {
          console.error(err);
          if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = t('save');
          }
          return false;
        }
      }
    });

    const baseInput = overlay.querySelector('#new-base-word-input');
    const studyInput = overlay.querySelector('#new-study-word-input');
    const manualGroup = overlay.querySelector('#manual-study-word-group');
    const previewBox = overlay.querySelector('#khmer-auto-translate-preview');
    const statusEl = overlay.querySelector('#khmer-translate-status');
    const textEl = overlay.querySelector('#khmer-translated-text');
    const romEl = overlay.querySelector('#khmer-translated-rom');
    const speakerBtn = overlay.querySelector('#khmer-auto-translate-speaker');
    const optionsWrap = overlay.querySelector('#khmer-auto-translate-options');
    const toggleBtn = overlay.querySelector('#khmer-options-toggle');
    const chevronEl = overlay.querySelector('.khmer-select-chevron');
    const selectEl = overlay.querySelector('#khmer-select');
    const pronInput = overlay.querySelector('#new-pronunciation-input');
    let translateTimer = null;

    bindKhmerLiveRomanisation(
      studyInput,
      pronInput,
      overlay.querySelector('#new-khmer-rom-preview'),
      false
    );

    if (canAutoTranslate) {
      const setHasOptions = (has) => {
        if (chevronEl) chevronEl.style.display = has ? '' : 'none';
        if (toggleBtn) toggleBtn.classList.toggle('has-options', has);
      };

      const getCandidateSpeakText = (word) => {
        if (isJapanese) {
          const hira = getJapaneseCandidateHint(word);
          return hira || word;
        }
        return word;
      };

      const renderSelectedHint = (word) => {
        if (!romEl) return '';
        if (isKhmer) {
          const autoRom = getKhmerWordRomanisation(word);
          if (autoRom) {
            romEl.innerHTML = `(${formatStudyPronunciationHtml(autoRom, word, 'km')})`;
            romEl.style.display = '';
          } else {
            romEl.innerHTML = '';
            romEl.style.display = 'none';
          }
          return autoRom;
        }
        if (isJapanese) {
          const jaHira = getJapaneseCandidateHint(word);
          if (jaHira) {
            romEl.textContent = `(${jaHira})`;
            romEl.style.display = '';
          } else {
            romEl.textContent = '';
            romEl.style.display = 'none';
          }
          return '';
        }
        romEl.innerHTML = '';
        romEl.style.display = 'none';
        return '';
      };

      function setSelectedCandidate(word, isManualSelection = false) {
        if (!word) return;
        latestTranslatedWord = word;
        if (textEl) textEl.innerHTML = isKhmer ? formatStudyTextHtml(word, shouldColorKhmer()) : escapeHtml(word);

        const autoRom = renderSelectedHint(word);

        if (speakerBtn) {
          speakerBtn.style.display = 'inline-flex';
          speakerBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            speakText(getCandidateSpeakText(word), langCode, speakerBtn);
          };
        }

        if (isKhmer && pronInput && (!pronInput.value.trim() || isManualSelection) && autoRom && isKhmerAutoRomanisationEnabled()) {
          pronInput.value = autoRom;
        }
      }

      function setOptionsOpen(open) {
        if (!optionsWrap || !toggleBtn) return;
        if (open && !toggleBtn.classList.contains('has-options')) return;
        optionsWrap.style.display = open ? 'flex' : 'none';
        toggleBtn.classList.toggle('is-open', open);
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      function renderOptionTiles() {
        if (!optionsWrap) return;
        optionsWrap.innerHTML = currentCandidates.map((c, idx) => {
          const cRom = isKhmer ? getKhmerWordRomanisation(c) : '';
          const cJaHira = isJapanese ? getJapaneseCandidateHint(c) : '';
          const isSel = c === latestTranslatedWord;
          const hintHtml = isKhmer
            ? (cRom ? `<span class="khmer-translated-rom">(${formatStudyPronunciationHtml(cRom, c, 'km')})</span>` : '')
            : isJapanese
              ? `<span class="khmer-translated-rom" data-ja-hint-idx="${idx}"${cJaHira ? '' : ' style="display: none;"'}>${cJaHira ? `(${escapeHtml(cJaHira)})` : ''}</span>`
              : '';
          return `
            <div class="khmer-option-tile ${isSel ? 'is-selected' : ''}" data-idx="${idx}" role="option" aria-selected="${isSel}" tabindex="0">
              <span class="khmer-translated-word">${isKhmer ? formatStudyTextHtml(c, shouldColorKhmer()) : escapeHtml(c)}</span>
              ${hintHtml}
              <button type="button" class="khmer-auto-translate-speaker khmer-option-speaker" data-idx="${idx}" title="Listen">🔊</button>
              <span class="khmer-option-check">${isSel ? '✓' : ''}</span>
            </div>
          `;
        }).join('');

        optionsWrap.querySelectorAll('.khmer-option-tile').forEach(tile => {
          const word = currentCandidates[Number(tile.dataset.idx)];
          const choose = () => {
            setSelectedCandidate(word, true);
            renderOptionTiles();
            setOptionsOpen(false);
          };
          tile.addEventListener('click', choose);
          tile.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              choose();
            }
          });
          const spk = tile.querySelector('.khmer-option-speaker');
          if (spk) {
            spk.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              speakText(getCandidateSpeakText(word), langCode, spk);
            });
          }
        });
      }

      function hydrateJapaneseCandidateHints(candidates) {
        if (!isJapanese || !Array.isArray(candidates) || candidates.length === 0) return;
        const runId = ++jaHintRunId;
        candidates.forEach((word, idx) => {
          if (!/[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(word)) return;
          if (getJapaneseCandidateHint(word)) return;
          fetchJapaneseHiragana(word).then((hira) => {
            if (runId !== jaHintRunId || !hira || hira === word) return;
            const hintEl = optionsWrap?.querySelector(`[data-ja-hint-idx="${idx}"]`);
            if (hintEl) {
              hintEl.textContent = `(${hira})`;
              hintEl.style.display = '';
            }
            if (latestTranslatedWord === word && romEl) {
              romEl.textContent = `(${hira})`;
              romEl.style.display = '';
            }
          }).catch(() => {});
        });
      }

      async function doAutoTranslate() {
        if (!isAutoTranslateMode) return;
        const val = (baseInput ? baseInput.value : '').trim();
        const queryVal = stripParentheticalForTranslation(val);
        if (!queryVal) {
          jaHintRunId++;
          latestTranslatedWord = '';
          lastTranslatedBase = '';
          currentCandidates = [];
          if (previewBox) previewBox.style.display = 'none';
          if (speakerBtn) speakerBtn.style.display = 'none';
          setHasOptions(false);
          setOptionsOpen(false);
          return;
        }
        if (queryVal === lastTranslatedBase && latestTranslatedWord) {
          if (previewBox) previewBox.style.display = 'flex';
          return;
        }

        if (previewBox) previewBox.style.display = 'flex';
        if (statusEl) statusEl.textContent = 'Translating...';

        try {
          const candidates = await getTranslationCandidates(queryVal, langCode, currentBase);
          if (!isAutoTranslateMode || stripParentheticalForTranslation(baseInput?.value || '') !== queryVal) return;
          if (candidates.length > 0) {
            currentCandidates = candidates;
            lastTranslatedBase = queryVal;
            if (statusEl) statusEl.textContent = candidates.length > 1 ? `${candidates.length} options` : '✓';

            setSelectedCandidate(candidates[0]);
            renderOptionTiles();
            setOptionsOpen(false);
            setHasOptions(candidates.length > 1);
            hydrateJapaneseCandidateHints(candidates);
          } else {
            if (statusEl) statusEl.textContent = 'Translation not found';
            if (speakerBtn) speakerBtn.style.display = 'none';
            setHasOptions(false);
            setOptionsOpen(false);
          }
        } catch (err) {
          if (statusEl) statusEl.textContent = 'Translation failed';
          if (speakerBtn) speakerBtn.style.display = 'none';
          setHasOptions(false);
          setOptionsOpen(false);
        }
      }

      // Wire the Input Mode segmented buttons inside the modal
      overlay.querySelectorAll('[data-add-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nextMode = btn.getAttribute('data-add-mode');
          const nextIsAuto = nextMode === 'auto';
          if (nextIsAuto === isAutoTranslateMode) return;
          isAutoTranslateMode = nextIsAuto;

          overlay.querySelectorAll('[data-add-mode]').forEach(b => {
            b.classList.toggle('is-active', b.getAttribute('data-add-mode') === nextMode);
          });

          if (isAutoTranslateMode) {
            if (manualGroup) manualGroup.style.display = 'none';
            doAutoTranslate();
          } else {
            setOptionsOpen(false);
            if (previewBox) previewBox.style.display = 'none';
            if (manualGroup) manualGroup.style.display = '';
            // If an auto-translated candidate was already resolved and manual study input is blank, pre-fill it for easy editing
            if (studyInput && !studyInput.value.trim() && latestTranslatedWord) {
              studyInput.value = latestTranslatedWord;
              studyInput.dispatchEvent(new Event('input'));
            }
          }
          trackEvent('add_word_mode_switch', { langCode, mode: nextMode });
        });
      });

      if (toggleBtn) {
        toggleBtn.addEventListener('click', (e) => {
          if (e.target && e.target.closest('#khmer-auto-translate-speaker')) return;
          e.preventDefault();
          setOptionsOpen(optionsWrap.style.display === 'none');
        });
        toggleBtn.addEventListener('keydown', (e) => {
          if (e.target !== toggleBtn) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOptionsOpen(optionsWrap.style.display === 'none');
          } else if (e.key === 'Escape') {
            setOptionsOpen(false);
          }
        });
        overlay.addEventListener('click', (e) => {
          if (selectEl && !selectEl.contains(e.target)) setOptionsOpen(false);
        });
      }

      if (baseInput) {
        baseInput.addEventListener('input', () => {
          clearTimeout(translateTimer);
          if (isAutoTranslateMode) {
            translateTimer = setTimeout(doAutoTranslate, 300);
          }
        });
        baseInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && isAutoTranslateMode) {
            e.preventDefault();
            overlay.querySelector('#modal-confirm')?.click();
          }
        });
      }
    }

    const input = overlay.querySelector('#new-base-word-input');
    if (input) {
      try {
        input.focus({ preventScroll: true });
      } catch (e) {
        input.focus();
      }
      requestAnimationFrame(() => {
        if (document.activeElement !== input) {
          try {
            input.focus({ preventScroll: true });
          } catch (e) {
            input.focus();
          }
        }
      });
    }
  }

  function openEditWordModal(word) {
    const baseExample = getBaseExample();
    const studyExample = getStudyExample();
    const targetDestinationDeck = word.deckId || (deckId.toLowerCase() === 'all' ? 'practicing' : deckId);

    const isJaDeck = langCode === 'ja';
    const showRomOverride = langCode !== 'km';
    const autoHiraPlaceholder = isJaDeck ? (getCachedJapaneseHiragana(word.studyWord) || 'Leave blank for auto') : '';
    const autoRomPlaceholder = showRomOverride ? (getCachedWordRomanisation(word.studyWord, langCode) || 'Leave blank for auto') : '';

    const contentHtml = `
      <div class="form-group">
        <label class="form-label">${t('wordInBase', { lang: localizedBaseLangName })}</label>
        <input type="text" class="form-input" id="edit-base-word-input" value="${(word.baseWord || '').replace(/"/g, '&quot;')}" placeholder="${baseExample}" autofocus autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" />
      </div>

      <div class="form-group">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.35rem;">
          <label class="form-label" style="margin-bottom: 0;">${localizedStudyLangName} Translation</label>
          ${scriptKeyboardLink ? `
            <a href="${scriptKeyboardLink.url}" class="btn btn-secondary btn-sm" style="padding: 0.22rem 0.6rem; font-size: 0.76rem; text-decoration: none;" title="${scriptKeyboardLink.label}">
              <span>${scriptKeyboardLink.icon}</span>
              <span>${scriptKeyboardLink.label}</span>
            </a>
          ` : ''}
        </div>
        <textarea class="form-input" id="edit-study-word-input" rows="2" placeholder="${studyExample}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">${word.studyWord || ''}</textarea>
        <div id="edit-khmer-rom-preview" class="khmer-live-rom-preview" style="display: none;"></div>
      </div>

      ${showRomOverride ? `
        <div class="edit-reading-overrides-grid ${isJaDeck ? 'is-two-col' : ''}">
          ${isJaDeck ? `
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Hiragana Override <span style="font-weight: normal; opacity: 0.65;">(optional)</span></label>
              <input type="text" class="form-input" id="edit-hiragana-input" value="${escapeHtml(word.hiragana || '')}" placeholder="${escapeHtml(autoHiraPlaceholder)}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" />
            </div>
          ` : ''}
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label">Romanisation Override <span style="font-weight: normal; opacity: 0.65;">(optional)</span></label>
            <input type="text" class="form-input" id="edit-romanisation-input" value="${escapeHtml(word.romanisation || '')}" placeholder="${escapeHtml(autoRomPlaceholder)}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" />
          </div>
        </div>
      ` : ''}

      <div class="form-group">
        <label class="form-label">${langCode === 'km' ? t('pronunciationNotes') : 'Notes <span style="font-weight: normal; opacity: 0.7;">(optional)</span>'}</label>
        <textarea class="form-input" id="edit-pronunciation-input" rows="2" placeholder="${langCode === 'km' ? 'e.g. Tone, phonetic hints, or context notes' : 'e.g. Context, formality, or memory notes (always shown)'}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">${word.pronunciation || ''}</textarea>
      </div>
    `;

    const overlay = Modal.open({
      title: t('editWord'),
      contentHtml,
      confirmText: t('save'),
      onConfirm: async (modalEl) => {
        const baseInput = modalEl.querySelector('#edit-base-word-input');
        const studyInput = modalEl.querySelector('#edit-study-word-input');
        const pronInput = modalEl.querySelector('#edit-pronunciation-input');
        const hiraInput = modalEl.querySelector('#edit-hiragana-input');
        const romInput = modalEl.querySelector('#edit-romanisation-input');

        const baseWord = baseInput ? baseInput.value.trim() : '';
        const studyWord = studyInput ? studyInput.value.trim() : '';
        let pronunciation = pronInput ? pronInput.value.trim() : '';
        const readingOverrides = showRomOverride
          ? {
              hiragana: hiraInput ? hiraInput.value.trim() : '',
              romanisation: romInput ? romInput.value.trim() : ''
            }
          : null;
        if (!pronunciation && langCode === 'km' && isKhmerAutoRomanisationEnabled()) {
          pronunciation = getKhmerWordRomanisation(studyWord);
        }

        if (!baseWord && !studyWord) return false;

        try {
          await Api.updateWord(langCode, targetDestinationDeck, word.wordId, baseWord, studyWord, pronunciation, readingOverrides);
          trackEvent('edit_word', { langCode, wordId: word.wordId, hasPronunciation: !!pronunciation });
          if (container._reloadDeckWords) {
            container._reloadDeckWords();
          } else {
            reloadFromLocalAndCloud();
          }
          return true;
        } catch (err) {
          console.error(err);
          return false;
        }
      }
    });

    bindKhmerLiveRomanisation(
      overlay.querySelector('#edit-study-word-input'),
      overlay.querySelector('#edit-pronunciation-input'),
      overlay.querySelector('#edit-khmer-rom-preview'),
      true
    );

    const input = overlay.querySelector('#edit-base-word-input');
    if (input) {
      try {
        input.focus({ preventScroll: true });
      } catch (e) {
        input.focus();
      }
      requestAnimationFrame(() => {
        if (document.activeElement !== input) {
          try {
            input.focus({ preventScroll: true });
          } catch (e) {
            input.focus();
          }
        }
      });
    }
  }



  // Reopen Khmer or Japanese word zoom modal if returning from scripts/keyboards/kanji
  try {
    const rawZoom = sessionStorage.getItem('khmer_zoom_return_state');
    if (rawZoom) {
      const parsedZoom = JSON.parse(rawZoom);
      const expectedPath = `/languages/${langCode}/decks/${deckId}`;
      if (parsedZoom && parsedZoom.route === expectedPath && parsedZoom.wordId) {
        sessionStorage.removeItem('khmer_zoom_return_state');
        const targetWord = words.find(w => w.wordId === parsedZoom.wordId);
        if (targetWord) {
          openKhmerWordZoomModal(targetWord);
        }
      }
    }
  } catch (e) {}

  try {
    const rawJpZoom = sessionStorage.getItem('japanese_zoom_return_state');
    if (rawJpZoom) {
      const parsedJpZoom = JSON.parse(rawJpZoom);
      const expectedPath = `/languages/${langCode}/decks/${deckId}`;
      if (parsedJpZoom && parsedJpZoom.route === expectedPath && parsedJpZoom.wordId) {
        sessionStorage.removeItem('japanese_zoom_return_state');
        const targetWord = words.find(w => w.wordId === parsedJpZoom.wordId);
        if (targetWord) {
          if (parsedJpZoom.modalMode === 'hiragana' && parsedJpZoom.overrideStudyWord) {
            openJapaneseWordZoomModal({
              ...targetWord,
              studyWord: parsedJpZoom.overrideStudyWord,
              pronunciation: parsedJpZoom.overridePronunciation || ''
            }, { langCode, modalMode: 'hiragana' });
          } else {
            openJapaneseWordZoomModal(targetWord, { langCode });
          }
        }
      }
    }
  } catch (e) {}
}

