import { CONFIG } from './config.js?v=20270101_ignore_parens_translate';
import { getI18nBaseLang } from './i18n.js?v=20270101_ignore_parens_translate';

const STORAGE_PREFIX = 'vocab_tracker_';
const AUTH_TOKEN_KEY = `${STORAGE_PREFIX}auth_token`;
const USER_KEY = `${STORAGE_PREFIX}user`;
const LOCAL_DATA_KEY = `${STORAGE_PREFIX}local_data`;

// Tracks in-flight / recent optimistic word moves so concurrent GET /words
// cannot briefly resurrect a moved word in its previous deck.
const pendingWordMoves = new Map();

// Tracks in-flight / recent optimistic word deletes so concurrent GET /words
// or syncLocalToCloud() cannot resurrect a deleted word.
const pendingWordDeletes = new Map();

// Tracks in-flight / recently created decks so an earlier concurrent GET /decks
// cannot wipe a brand-new deck out of localStorage right after creation.
const pendingDeckAdds = new Map();

// Tracks duplicate cloud wordIds that deduplicateWords() collapsed into one visible row
// (same studyWord + baseWord, different wordIds), so deleting or moving the visible word
// also deletes its hidden cloud duplicate(s) in DynamoDB.
const duplicateCloudWordIds = new Map();

function recordCloudDuplicateIds(cloudWords = []) {
  if (!Array.isArray(cloudWords) || cloudWords.length < 2) return;
  const groups = new Map();
  for (const w of cloudWords) {
    if (!w || !w.wordId || !w.studyWord || isTempWord(w)) continue;
    const key = getWordContentKey(w);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    const list = groups.get(key);
    if (!list.some(item => item.wordId === w.wordId)) {
      list.push({ wordId: w.wordId, deckId: w.deckId || 'practicing' });
    }
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    for (const item of list) {
      if (!duplicateCloudWordIds.has(item.wordId)) {
        duplicateCloudWordIds.set(item.wordId, new Map());
      }
      const sibMap = duplicateCloudWordIds.get(item.wordId);
      for (const other of list) {
        if (other.wordId !== item.wordId) {
          sibMap.set(other.wordId, other.deckId);
        }
      }
    }
  }
}

function consumeDuplicateCloudIds(wordId) {
  const sibMap = duplicateCloudWordIds.get(wordId);
  duplicateCloudWordIds.delete(wordId);
  const siblings = [];
  if (sibMap) {
    for (const [sibId, sibDeckId] of sibMap.entries()) {
      siblings.push({ wordId: sibId, deckId: sibDeckId });
      const reverse = duplicateCloudWordIds.get(sibId);
      if (reverse) {
        reverse.delete(wordId);
        if (reverse.size === 0) duplicateCloudWordIds.delete(sibId);
      }
    }
  }
  return siblings;
}

function getActivePendingDeckAdds(langCode) {
  if (pendingDeckAdds.size === 0) return [];
  const now = Date.now();
  const list = [];
  for (const [key, info] of pendingDeckAdds.entries()) {
    if (!info || info.expiresAt <= now) {
      pendingDeckAdds.delete(key);
    } else if (info.langCode === langCode && info.deck) {
      list.push(info.deck);
    }
  }
  return list;
}

function applyPendingMoves(wordsList = []) {
  if (pendingWordMoves.size === 0) return wordsList;
  const now = Date.now();
  for (const [wid, info] of pendingWordMoves.entries()) {
    if (!info || info.expiresAt <= now) {
      pendingWordMoves.delete(wid);
    }
  }
  if (pendingWordMoves.size === 0) return wordsList;
  return wordsList.map(w => {
    if (!w || !w.wordId) return w;
    const pending = pendingWordMoves.get(w.wordId);
    if (pending && w.deckId !== pending.toDeckId) {
      return {
        ...w,
        deckId: pending.toDeckId,
        updatedAt: pending.updatedAt || w.updatedAt
      };
    }
    return w;
  });
}

function getActivePendingDeletes() {
  const now = Date.now();
  const list = [];
  for (const [key, info] of pendingWordDeletes.entries()) {
    if (!info || info.expiresAt <= now) {
      pendingWordDeletes.delete(key);
    } else {
      list.push(info);
    }
  }
  return list;
}

export function generateUuidV4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isTempWord(word) {
  // ONLY words explicitly flagged _isLocalOnly (created offline and never confirmed by cloud)
  // are local-only. Never treat legacy cloud wordIds starting with "w_" as local-only,
  // or deleteWord() / syncLocalToCloud() will skip deleting them in DynamoDB and re-upload clones.
  return Boolean(word && word._isLocalOnly === true);
}

function getWordContentKey(word) {
  if (!word) return '';
  const studyKey = (word.studyWord || '').toLowerCase().trim();
  if (!studyKey) return '';
  const baseKey = (word.baseWord || '').toLowerCase().trim();
  return `${studyKey}::${baseKey}`;
}

function mergeDeletedWords(existing = [], incoming = []) {
  const byKey = new Map();
  for (const item of [...existing, ...incoming]) {
    if (!item) continue;
    const wid = item.wordId || '';
    const contentKey = getWordContentKey(item);
    const key = wid || (contentKey ? `text:${contentKey}` : '');
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        wordId: wid,
        studyWord: item.studyWord || '',
        baseWord: item.baseWord || '',
        deckId: item.deckId || '',
        deletedAt: item.deletedAt || new Date().toISOString(),
        isLocalOnly: Boolean(item.isLocalOnly),
        pendingSync: Boolean(item.pendingSync)
      });
    } else {
      const prevTime = new Date(prev.deletedAt || 0).getTime();
      const nextTime = new Date(item.deletedAt || 0).getTime();
      byKey.set(key, {
        wordId: wid || prev.wordId,
        studyWord: item.studyWord || prev.studyWord,
        baseWord: item.baseWord || prev.baseWord,
        deckId: item.deckId || prev.deckId,
        deletedAt: nextTime >= prevTime ? (item.deletedAt || prev.deletedAt) : prev.deletedAt,
        isLocalOnly: item.isLocalOnly !== undefined ? Boolean(item.isLocalOnly) : Boolean(prev.isLocalOnly),
        pendingSync: item.pendingSync !== undefined ? Boolean(item.pendingSync) : prev.pendingSync
      });
    }
  }
  return Array.from(byKey.values());
}

function isWordDeleted(word, deletedList = []) {
  if (!word) return false;
  const wid = word.wordId;
  const studyKey = (word.studyWord || '').toLowerCase().trim();
  const baseKey = (word.baseWord || '').toLowerCase().trim();
  const wordTime = new Date(word.updatedAt || word.createdAt || 0).getTime();
  const isTempWordEntry = isTempWord(word) || !wid;

  for (const d of deletedList) {
    if (!d) continue;
    if (wid && d.wordId && d.wordId === wid) return true;
    // Never match two distinct cloud words by studyWord alone (homonyms share the same studyWord).
    // Only fall back to content matching for unsynced local temp words or tombstones without a wordId.
    if (isTempWordEntry || !d.wordId) {
      const dStudyKey = (d.studyWord || '').toLowerCase().trim();
      const dBaseKey = (d.baseWord || '').toLowerCase().trim();
      if (studyKey && dStudyKey && studyKey === dStudyKey && (!dBaseKey || !baseKey || dBaseKey === baseKey)) {
        const delTime = new Date(d.deletedAt || 0).getTime();
        if (!delTime || !wordTime || wordTime <= delTime) {
          return true;
        }
      }
    }
  }
  return false;
}

function filterOutDeletedWords(wordsList = [], deletedList = []) {
  const combinedDeleted = [...deletedList, ...getActivePendingDeletes()];
  if (combinedDeleted.length === 0) return wordsList;
  return wordsList.filter(w => !isWordDeleted(w, combinedDeleted));
}

// Client fallback auto-translate helper
async function clientAutoTranslate(text, fromLang, toLang) {
  if (!text) return '';
  const cleanFrom = (fromLang || 'auto').toLowerCase().split('-')[0];
  const cleanTo = (toLang || 'en').toLowerCase().split('-')[0];
  if (cleanFrom === cleanTo) return text;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(cleanFrom)}&tl=${encodeURIComponent(cleanTo)}&dt=t&q=${encodeURIComponent(text.trim())}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data && data[0]) {
      return data[0].map(item => item[0]).join('');
    }
  } catch (e) {}
  return text;
}

// Strict word deduplicator: ensures each unique word belongs to only one deck,
// preserving the latest updated/moved state and true cloud IDs over temporary IDs
export function deduplicateWords(words = []) {
  const byId = new Map();
  for (const w of words) {
    if (!w || !w.studyWord) continue;
    const wid = w.wordId;
    if (wid) {
      if (!byId.has(wid)) {
        byId.set(wid, w);
      } else {
        const existing = byId.get(wid);
        const wTime = new Date(w.updatedAt || w.createdAt || 0).getTime();
        const exTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        if (wTime >= exTime) {
          byId.set(wid, w);
        }
      }
    }
  }

  const byText = new Map();
  for (const w of words) {
    if (!w || !w.studyWord) continue;
    if (w.wordId && byId.get(w.wordId) !== w) continue;

    // Key by (studyWord + baseWord) so homonyms with the same target script
    // (e.g. "south" and "gem" both translating to ត្បូង) are preserved as distinct words.
    const textKey = getWordContentKey(w);
    if (!byText.has(textKey)) {
      byText.set(textKey, w);
    } else {
      const existing = byText.get(textKey);
      const isExistingTemp = isTempWord(existing);
      const isNewTemp = isTempWord(w);

      if (isExistingTemp && !isNewTemp) {
        byText.set(textKey, w);
      } else if (!isExistingTemp && isNewTemp) {
        // Keep existing cloud word
      } else {
        const wTime = new Date(w.updatedAt || w.createdAt || 0).getTime();
        const exTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        if (wTime >= exTime) {
          byText.set(textKey, w);
        }
      }
    }
  }

  return Array.from(byText.values());
}

export function migrateLegacyDefaultDecks(store) {
  if (!store || !store.decks) return;
  for (const code of Object.keys(store.decks)) {
    const decks = store.decks[code] || [];
    const words = store.words?.[code] || [];
    const isLegacyV1 = decks.length === 3 &&
      decks.some(d => d.deckId === 'practicing') &&
      decks.some(d => d.deckId === 'mastered') &&
      decks.some(d => d.deckId === 'all');
    const isLegacyV2 = decks.length === 6 &&
      decks.some(d => d.deckId === 'nouns_practice') &&
      decks.some(d => d.deckId === 'nouns_mastered') &&
      decks.some(d => d.deckId === 'colours');

    // If language has empty default decks and no words, migrate seamlessly
    if ((isLegacyV1 || isLegacyV2) && words.length === 0) {
      store.decks[code] = [
        { deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: code, order: 0, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'emotions', name: 'Emotions', icon: '❤️', langCode: code, order: 1, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'verbs', name: 'Verbs', icon: '🏃🏽‍♀️', langCode: code, order: 2, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'adjectives', name: 'Adjectives', icon: '🔥', langCode: code, order: 3, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'nouns', name: 'Nouns', icon: '👘', langCode: code, order: 4, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'colors', name: 'Colors', icon: '🌈', langCode: code, order: 5, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'fruits', name: 'Fruits', icon: '🍏', langCode: code, order: 6, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'numbers', name: 'Numbers', icon: '🔢', langCode: code, order: 7, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'all', name: 'All', icon: '📚', langCode: code, order: 8, hidden: false, isDefault: true, createdAt: new Date().toISOString() }
      ];
    } else if (decks.length > 0) {
      // If language has modern default decks but is missing adjectives and adjectives hasn't been deleted
      const hasAdjectives = decks.some(d => d.deckId === 'adjectives');
      const isDeleted = store.deletedDecks?.[code]?.includes('adjectives');
      if (!hasAdjectives && !isDeleted) {
        const adjDeck = { deckId: 'adjectives', name: 'Adjectives', icon: '🔥', langCode: code, order: 3, hidden: false, isDefault: true, createdAt: new Date().toISOString() };
        decks.splice(3, 0, adjDeck);
        decks.forEach((d, idx) => { d.order = idx; });
      }
    }
  }
}

export function getLocalStore() {
  const raw = localStorage.getItem(LOCAL_DATA_KEY);
  if (raw) {
    try { 
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.languages)) {
        if (!parsed.deletedDecks) parsed.deletedDecks = {};
        if (!parsed.deletedWords) parsed.deletedWords = {};
        // Auto-deduplicate words in all languages
        if (parsed.words) {
          for (const code of Object.keys(parsed.words)) {
            parsed.words[code] = deduplicateWords(parsed.words[code]);
          }
        }
        migrateLegacyDefaultDecks(parsed);
        return parsed;
      }
    } catch (e) {}
  }
  const defaultStore = {
    languages: [],
    decks: {},
    words: {},
    deletedDecks: {},
    deletedWords: {}
  };
  saveLocalStore(defaultStore);
  return defaultStore;
}

export function saveLocalStore(store) {
  if (store && store.words) {
    for (const code of Object.keys(store.words)) {
      store.words[code] = deduplicateWords(store.words[code]);
    }
  }
  localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(store));
}

const RECENT_LANGUAGES_KEY = `${STORAGE_PREFIX}recent_languages`;

export function recordLanguageUsage(langCode) {
  if (!langCode) return;
  const cleanCode = langCode.toLowerCase().trim();
  try {
    const raw = localStorage.getItem(RECENT_LANGUAGES_KEY);
    let list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];

    // Filter out existing entry for this code
    list = list.filter(item => {
      const c = typeof item === 'string' ? item : item?.code;
      return c && c.toLowerCase() !== cleanCode;
    });

    // Unshift new entry with timestamp
    list.unshift({ code: cleanCode, lastUsed: Date.now() });

    // Limit to 20
    list = list.slice(0, 20);
    localStorage.setItem(RECENT_LANGUAGES_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('Failed to record language usage:', e);
  }
}

export function getLearnedKanjiCount() {
  try {
    const raw = localStorage.getItem('kanji-learned');
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return 0;
    return Object.values(parsed).filter(Boolean).length;
  } catch (e) {
    return 0;
  }
}

export function getLanguageTotalWordCount(langCode, vocabWordCount = 0) {
  const base = Number.isFinite(vocabWordCount) ? vocabWordCount : 0;
  return String(langCode || '').toLowerCase() === 'ja'
    ? base + getLearnedKanjiCount()
    : base;
}

export function getRecentStudyLanguages(limit = 3) {
  const store = getLocalStore();
  const allLanguages = (store.languages || []).filter(l => !l.hidden);
  if (allLanguages.length === 0) return [];

  // Read recorded recent languages from localStorage
  let recentList = [];
  try {
    const raw = localStorage.getItem(RECENT_LANGUAGES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        recentList = parsed;
      }
    }
  } catch (e) {}

  const recentMap = new Map();
  recentList.forEach((item, idx) => {
    const code = typeof item === 'string' ? item.toLowerCase() : item?.code?.toLowerCase();
    const ts = typeof item === 'object' && item?.lastUsed ? Number(item.lastUsed) : (Date.now() - (idx * 60000));
    if (code && !recentMap.has(code)) {
      recentMap.set(code, ts);
    }
  });

  // Calculate recency score for every language using the newest timestamp across
  // BOTH local device navigation (recentMap) AND cloud-synced word/deck/language activity
  // so edits made on web immediately promote that language on mobile.
  const scoredLanguages = allLanguages.map(lang => {
    const code = lang.code.toLowerCase();
    const localLastUsed = recentMap.has(code) ? recentMap.get(code) : 0;

    const words = store.words?.[lang.code] || [];
    let latestWordTime = 0;
    for (const w of words) {
      const time = new Date(w.updatedAt || w.createdAt || 0).getTime();
      if (Number.isFinite(time) && time > latestWordTime) latestWordTime = time;
    }

    const decks = store.decks?.[lang.code] || [];
    let latestDeckTime = 0;
    for (const d of decks) {
      if (d.isDefault) continue;
      const time = new Date(d.updatedAt || d.createdAt || 0).getTime();
      if (Number.isFinite(time) && time > latestDeckTime) latestDeckTime = time;
    }

    const langCreatedTime = lang.createdAt ? new Date(lang.createdAt).getTime() : 0;
    const validCreatedTime = Number.isFinite(langCreatedTime) ? langCreatedTime : 0;

    let kanjiActivityTime = 0;
    if (code === 'ja') {
      try {
        const rawKanjiTs = localStorage.getItem('kanji-learned-updatedAt');
        if (rawKanjiTs) {
          const tVal = new Date(rawKanjiTs).getTime();
          if (Number.isFinite(tVal)) kanjiActivityTime = tVal;
        }
      } catch (e) {}
    }

    let score = Math.max(localLastUsed, latestWordTime, latestDeckTime, validCreatedTime, kanjiActivityTime);
    if (!score) {
      score = 1000 - (lang.order ?? 0);
    }

    return {
      ...lang,
      wordCount: getLanguageTotalWordCount(lang.code, words.length),
      deckCount: decks.filter(d => !d.hidden).length,
      recencyScore: score
    };
  });

  // Sort descending by recency score
  scoredLanguages.sort((a, b) => b.recencyScore - a.recencyScore);

  return scoredLanguages.slice(0, limit);
}

const SETTINGS_KEY = `${STORAGE_PREFIX}settings`;

const DEFAULT_SETTINGS = {
  globalColorsOverride: 'inherit',
  globalAutoRomOverride: 'inherit',
  globalAutoTranslateOverride: 'inherit',
  khmerConsonantColors: true,
  allLanguagesColors: true,
  khmerAutoRomanisation: false,
  languageAutoRomanisation: {},
  japaneseAutoHiragana: false,
  khmerAutoTranslateAdd: true,
  kanjiChineseExpandedByDefault: true
};

export function getAppSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (e) {}
  return { ...DEFAULT_SETTINGS };
}

export function updateAppSettings(partial = {}, options = {}) {
  const { fromCloud = false } = options;
  const current = getAppSettings();
  const next = {
    ...current,
    ...partial,
    languageAutoRomanisation: partial.languageAutoRomanisation !== undefined
      ? { ...(partial.languageAutoRomanisation || {}) }
      : { ...(current.languageAutoRomanisation || {}) }
  };
  if (!fromCloud) {
    next.updatedAt = new Date().toISOString();
  } else if (partial.updatedAt) {
    next.updatedAt = partial.updatedAt;
  }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (e) {}
  if (typeof document !== 'undefined' && document.documentElement && typeof document.documentElement.setAttribute === 'function') {
    const isKhmerColor = (next.globalColorsOverride === 'force_on')
      || (next.globalColorsOverride !== 'force_off' && next.allLanguagesColors !== false && next.khmerConsonantColors !== false);
    document.documentElement.setAttribute(
      'data-khmer-colors',
      isKhmerColor ? 'on' : 'off'
    );
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('vocab-settings-changed', { detail: next }));
  }
  if (!fromCloud) {
    notifyScriptProgressChange('appSettings', next);
  }
  return next;
}

export function shouldColorKhmer() {
  const s = getAppSettings();
  if (s.globalColorsOverride === 'force_on') return true;
  if (s.globalColorsOverride === 'force_off') return false;
  if (s.allLanguagesColors === false) return false;
  return s.khmerConsonantColors !== false;
}

export function shouldColorJapanese() {
  const s = getAppSettings();
  if (s.globalColorsOverride === 'force_on') return true;
  if (s.globalColorsOverride === 'force_off') return false;
  return s.allLanguagesColors !== false;
}

export function shouldExpandKanjiChineseByDefault() {
  const s = getAppSettings();
  return s.kanjiChineseExpandedByDefault !== false;
}

export function getLanguageAutoRomanisationPref(langCode) {
  const s = getAppSettings();
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (code && s.languageAutoRomanisation && typeof s.languageAutoRomanisation[code] === 'boolean') {
    return s.languageAutoRomanisation[code];
  }
  if (code === 'km') {
    return Boolean(s.khmerAutoRomanisation);
  }
  return false;
}

export function setLanguageAutoRomanisationPref(langCode, enabled) {
  const s = getAppSettings();
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (!code) return s;
  const val = Boolean(enabled);
  const nextMap = { ...(s.languageAutoRomanisation || {}), [code]: val };
  const patch = { languageAutoRomanisation: nextMap };
  if (code === 'km') {
    patch.khmerAutoRomanisation = val;
  }
  return updateAppSettings(patch);
}

export function shouldAutoRomaniseLanguage(langCode) {
  const s = getAppSettings();
  if (s.globalAutoRomOverride === 'force_on') return true;
  if (s.globalAutoRomOverride === 'force_off') return false;
  return getLanguageAutoRomanisationPref(langCode);
}

export function shouldAutoRomaniseKhmer() {
  return shouldAutoRomaniseLanguage('km');
}

export function shouldAutoHiraganaJapanese() {
  const s = getAppSettings();
  return Boolean(s.japaneseAutoHiragana);
}

export function setJapaneseAutoHiraganaPref(enabled) {
  return updateAppSettings({ japaneseAutoHiragana: Boolean(enabled) });
}

export function hasAnyAutoPronunciationEnabled(langCode) {
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (shouldAutoRomaniseLanguage(code)) return true;
  if (code === 'ja' && shouldAutoHiraganaJapanese()) return true;
  return false;
}

export function shouldAutoTranslateKhmerAdd() {
  const s = getAppSettings();
  if (s.globalAutoTranslateOverride === 'force_on') return true;
  if (s.globalAutoTranslateOverride === 'force_off') return false;
  return s.khmerAutoTranslateAdd !== false;
}

function getEnglishStemVariants(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return [];
  const variants = [t];
  const addV = (v) => {
    const clean = String(v || '').trim();
    if (clean && !variants.includes(clean)) variants.push(clean);
  };

  if (t.startsWith('to ') && t.length > 3) {
    const base = t.slice(3).trim();
    addV(base);
    addV(`${base}ing`);
    if (base.endsWith('e')) addV(`${base.slice(0, -1)}ing`);
  } else if (t.endsWith('ing') && t.length > 4) {
    const stem = t.slice(0, -3);
    addV(`${stem}e`);
    addV(stem);
    if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      addV(stem.slice(0, -1));
    }
    addV(`to ${stem}e`);
    addV(`to ${stem}`);
  } else if (!t.includes(' ') && t.length > 2) {
    addV(`to ${t}`);
  }
  return variants;
}

const JOTOBA_LANG_MAP = {
  en: 'English',
  auto: 'English',
  de: 'German',
  es: 'Spanish',
  ru: 'Russian',
  sv: 'Swedish',
  nl: 'Dutch',
  fr: 'French',
  hu: 'Hungarian',
  sl: 'Slovenian'
};

function hasJapaneseScriptChars(str) {
  return /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF]/.test(String(str || ''));
}

function isPureKatakana(str) {
  const s = String(str || '').trim();
  return Boolean(s) && /^[\u30A0-\u30FF\u30FC・\s]+$/.test(s);
}

function normalizeGlossForMatch(gloss) {
  return String(gloss || '')
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripParentheticalForTranslation(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\s*[\(（][^\)）]*[\)）]/g, ' ')
    .replace(/\s*[\(（][^\)）]*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function getTranslationCandidates(text, targetLang = 'km', sourceLang = 'auto') {
  const trimmed = stripParentheticalForTranslation(text);
  if (!trimmed) return [];
  const cleanTo = (targetLang || 'km').toLowerCase().split('-')[0];
  const cleanFrom = (sourceLang || 'auto').toLowerCase().split('-')[0];
  const variants = getEnglishStemVariants(trimmed);
  const variantSet = new Set(variants);

  // Mobile keyboards often auto-capitalize single words ("Eleven", "Apple"), causing
  // Google Translate to treat common nouns/numbers as proper nouns ("イレブン" instead of "十一").
  // Normalize single title-cased words to lowercase for consistent mobile & desktop queries.
  const isSingleTitleCaseWord =
    !/\s/.test(trimmed) &&
    trimmed.length > 1 &&
    trimmed[0] === trimmed[0].toUpperCase() &&
    trimmed[0] !== trimmed[0].toLowerCase() &&
    trimmed.slice(1) === trimmed.slice(1).toLowerCase();
  const queryText = isSingleTitleCaseWord ? trimmed.toLowerCase() : trimmed;

  const wiktTemplates = [];
  const wiktLemmas = [];
  const jaNativePri = [];
  const jaNativeKana = [];
  const jaLoanPri = [];
  const jaUncommon = [];
  const jaCandidateReadings = new Map();
  const gtxPri = [];
  const mmExact = [];
  const mmPrimary = [];
  const lowPri = [];
  const nonNounLowerSet = new Set();
  const nounProperMap = new Map();
  const firstChar = trimmed[0] || '';
  const isInputLowercase = firstChar !== firstChar.toUpperCase() && firstChar === firstChar.toLowerCase();

  function addToBucket(bucket, rawStr) {
    if (!rawStr) return;
    const raw = String(rawStr).trim();
    const parts = (raw.includes('/') && raw.length < 38) ? [...raw.split('/'), raw] : [raw];
    for (const part of parts) {
      let s = String(part || '').trim();
      if (cleanTo === 'km') {
        s = s.replace(/[\u200b-\u200d\ufeff]/g, '');
        s = s.replace(/^[a-zA-Z]{1,4}\.\s*/, '');
        s = s.replace(/[!?,.:;។៕\s]+$/, '').trim();
      }
      if (!s || s.length > 65) continue;
      const lowerS = s.toLowerCase();
      if (lowerS.startsWith('invalid') || lowerS.includes('mymemory warning')) continue;
      // Drop dictionary compound-prefix fragments like "mango-" / "manga-"
      if (s.endsWith('-') && s.length > 1) continue;
      if (cleanTo === 'km') {
        // Must contain Khmer script and not contain untranslated English words (e.g. "spinach ទឹក")
        if (!/[\u1780-\u17FF]/.test(s)) continue;
        if (/[a-zA-Z]/.test(s)) continue;
      }
      if (cleanTo === 'ja') {
        // Must contain actual Japanese script (drops Arabic numerals like "11"/"7") and no Latin leaks (e.g. "Apple（アップル）")
        if (!hasJapaneseScriptChars(s)) continue;
        if (/[a-zA-Z]/.test(s)) continue;
      }
      if (!bucket.includes(s)) {
        bucket.push(s);
      }
    }
  }

  // Run all translation & dictionary sources in parallel (each writes only to its own bucket for deterministic merge order)
  const tasks = [];

  // 1. Wiktionary exact translation templates & reverse lemma search for Khmer
  if (cleanTo === 'km') {
    tasks.push((async () => {
      try {
        const titlesParam = encodeURIComponent(variants.slice(0, 4).join('|'));
        const url = `https://en.wiktionary.org/w/api.php?action=query&prop=revisions&titles=${titlesParam}&rvprop=content&format=json&origin=*`;
        const res = await fetch(url);
        const data = await res.json();
        const pages = data?.query?.pages || {};
        for (const p of Object.values(pages)) {
          const content = p?.revisions?.[0]?.['*'] || '';
          const regex = /\{\{t\+?\+?t?\s*\|\s*km\s*\|\s*([^|}\n]+)/g;
          let match;
          while ((match = regex.exec(content)) !== null) {
            addToBucket(wiktTemplates, match[1]);
          }
        }
      } catch (e) {}
    })());

    // 2. Wiktionary reverse lemma search in Category:Khmer_lemmas (finds exact Khmer headwords like ត្រកួន for "water spinach" and ឈ្លក់ for "choke")
    tasks.push((async () => {
      try {
        const qQuoted = `"${queryText}" incategory:Khmer_lemmas`;
        const url1 = `https://en.wiktionary.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(qQuoted)}&srlimit=8&format=json&origin=*`;
        const res1 = await fetch(url1);
        const data1 = await res1.json();
        const hits1 = data1?.query?.search || [];
        for (const h of hits1) {
          addToBucket(wiktLemmas, h?.title);
        }
        if (hits1.length === 0 && variants.length > 1) {
          const stemQuery = `"${variants[1]}" incategory:Khmer_lemmas`;
          const url2 = `https://en.wiktionary.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(stemQuery)}&srlimit=6&format=json&origin=*`;
          const res2 = await fetch(url2);
          const data2 = await res2.json();
          for (const h of (data2?.query?.search || [])) {
            addToBucket(wiktLemmas, h?.title);
          }
        }
      } catch (e) {}
    })());
  }

  // 2B. Jotoba (JMdict-backed Japanese dictionary, CORS-enabled, case-insensitive, no per-IP quota)
  const jotobaLang = cleanTo === 'ja' ? JOTOBA_LANG_MAP[cleanFrom] : null;
  if (cleanTo === 'ja' && jotobaLang && queryText.length <= 40) {
    tasks.push((async () => {
      try {
        const res = await fetch('https://jotoba.de/api/search/words', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: queryText.toLowerCase(), language: jotobaLang })
        });
        if (!res.ok) return;
        const data = await res.json();
        const words = Array.isArray(data?.words) ? data.words : [];
        const badMiscRe = /Archaism|Obsolete|Rare|Slang|Vulgar|CompanyName|Derogatory|Jocular/i;

        for (const entry of words) {
          const senses = Array.isArray(entry?.senses) ? entry.senses : [];
          let matchedSenseIdx = -1;
          let usuallyKana = false;
          for (let sIdx = 0; sIdx < senses.length; sIdx++) {
            const sense = senses[sIdx];
            const miscStr = Array.isArray(sense?.misc) ? sense.misc.join(' ') : String(sense?.misc || '');
            if (badMiscRe.test(miscStr)) continue;
            const glosses = Array.isArray(sense?.glosses) ? sense.glosses : [];
            if (glosses.some(g => variantSet.has(normalizeGlossForMatch(g)))) {
              matchedSenseIdx = sIdx;
              if (/UsuallyWrittenInKana/i.test(miscStr)) usuallyKana = true;
              break;
            }
          }
          if (matchedSenseIdx < 0) continue;

          const isCommon = Boolean(entry?.common);
          const rawKanji = String(entry?.reading?.kanji || '').trim();
          const rawKana = String(entry?.reading?.kana || '').trim();
          const kanji = hasJapaneseScriptChars(rawKanji) ? rawKanji : '';
          const kana = hasJapaneseScriptChars(rawKana) ? rawKana : '';
          if (!kanji && !kana) continue;

          if (kanji && kana) {
            const hira = katakanaToHiragana(kana);
            if (hira && hira !== kanji && !jaCandidateReadings.has(kanji)) {
              jaCandidateReadings.set(kanji, hira);
            }
          }

          if (!isCommon) {
            if (kanji) addToBucket(jaUncommon, kanji);
            if (kana && !isPureKatakana(kana)) addToBucket(jaUncommon, kana);
            continue;
          }
          if (matchedSenseIdx > 0) continue;

          if (!kanji && isPureKatakana(kana)) {
            addToBucket(jaLoanPri, kana);
          } else if (usuallyKana) {
            if (kana) addToBucket(jaNativePri, kana);
            if (kanji) addToBucket(jaNativeKana, kanji);
          } else {
            if (kanji) addToBucket(jaNativePri, kanji);
            if (kana && !isPureKatakana(kana)) addToBucket(jaNativeKana, kana);
          }
        }
      } catch (e) {}
    })());
  }

  // 3. Google Translate GTX with translation (dt=t), dictionary words (dt=bd), and alternative translations (dt=at)
  tasks.push((async () => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(cleanFrom)}&tl=${encodeURIComponent(cleanTo)}&dt=t&dt=bd&dt=at&q=${encodeURIComponent(queryText)}`;
      const res = await fetch(url);
      const data = await res.json();

      // Primary translation
      if (data && data[0]) {
        const prim = data[0].map(item => item && item[0] ? item[0] : '').join('').trim();
        addToBucket(gtxPri, prim);
      }

      // Alternative translations (dt=at): Google's NMT beam-search hypotheses frequently
      // hallucinate neighboring nouns in well-resourced languages (e.g. "the peach" -> "de peer",
      // "the mango" -> "de mangosteen"), so only include dt=at for low-resource Khmer.
      if (cleanTo === 'km' && data && data[5] && Array.isArray(data[5])) {
        for (const altGroup of data[5]) {
          if (altGroup && Array.isArray(altGroup[2])) {
            for (const a of altGroup[2]) {
              if (a && a[0]) addToBucket(gtxPri, a[0]);
            }
          }
        }
      }

      // Dictionary words / synonyms (dt=bd)
      if (data && data[1] && Array.isArray(data[1])) {
        for (const entry of data[1]) {
          const pos = String(entry?.[0] || '').toLowerCase();
          if (entry && Array.isArray(entry[1])) {
            for (const dWord of entry[1]) {
              const s = String(dWord || '').trim();
              if (cleanTo === 'de' && pos === 'noun' && s) {
                nounProperMap.set(s.toLowerCase(), s);
              } else if ((cleanTo !== 'de' || pos !== 'noun') && s && s[0] === s[0].toLowerCase()) {
                nonNounLowerSet.add(s.toLowerCase());
              }
              addToBucket(gtxPri, dWord);
            }
          }
        }
      }
    } catch (e) {}
  })());

  // 4. MyMemory translation memory & exact segment matches
  // Skip MyMemory for Japanese (where Jotoba JMdict + Google GTX are deterministic, clean,
  // and unaffected by mobile carrier-NAT IP quotas or noisy JMdict bracket dumps like "十一 [じゅういち]").
  if (cleanTo !== 'ja') {
    tasks.push((async () => {
      try {
        const fromPair = cleanFrom === 'auto' ? 'en' : cleanFrom;
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(queryText)}&langpair=${encodeURIComponent(fromPair)}|${encodeURIComponent(cleanTo)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data && Array.isArray(data.matches)) {
          for (const m of data.matches) {
            const seg = String(m?.segment || '').trim().toLowerCase();
            const quality = Number(m?.quality ?? 0);
            if (m && m.translation) {
              if (variantSet.has(seg)) {
                if (cleanTo === 'km' || quality >= 68) {
                  addToBucket(mmExact, m.translation);
                }
              } else if (cleanTo === 'km' && seg.length <= trimmed.length + 18) {
                addToBucket(lowPri, m.translation);
              }
            }
          }
        }
        if (data && data.responseData && data.responseData.translatedText) {
          addToBucket(mmPrimary, data.responseData.translatedText);
        }
      } catch (e) {}
    })());
  }

  await Promise.all(tasks);

  // Merge in deterministic priority order:
  // - Khmer: Wiktionary -> MyMemory exact -> Google Translate -> MyMemory primary -> partial
  // - Japanese: Exact cardinal number (when applicable) -> Jotoba native -> Google Translate (excluding katakana loans if native exists, and excluding redundant "Xの" forms) -> Jotoba kana -> Jotoba loan (if no native) -> uncommon fallback
  // - Other languages: Google Translate -> MyMemory exact -> MyMemory primary -> partial
  let priorityLists;
  if (cleanTo === 'km') {
    priorityLists = [wiktTemplates, wiktLemmas, mmExact, gtxPri, mmPrimary, lowPri];
  } else if (cleanTo === 'ja') {
    const jaCardinal = (cleanFrom === 'en' || cleanFrom === 'auto')
      ? getJapaneseCardinalNumberInfo(queryText)
      : null;

    if (jaCardinal && jaCardinal.value >= 11) {
      // For compound/multi-digit cardinal numbers (>= 11), Google Translate & Jotoba frequently return
      // Arabic/full-width digits ("30", "３０", "１万"), broken determiner forms ("三十の"), or dictionary
      // typos ("匕十" for 70). Always lead with the exact mathematical Kanji + standard Hiragana,
      // followed only by clean pure-kana readings from Jotoba (e.g. じゅうし alongside じゅうよん).
      const jaNumPri = [jaCardinal.kanji, jaCardinal.hiragana, ...jaCardinal.extras].filter(Boolean);
      const cleanKanaAlts = jaNativeKana.filter(x => /^[\u3040-\u309F]+$/.test(x));
      priorityLists = [jaNumPri, cleanKanaAlts];
    } else {
      const jaNumPri = jaCardinal
        ? [jaCardinal.kanji, jaCardinal.hiragana, ...jaCardinal.extras].filter(Boolean)
        : [];
      const hasNativeJa = jaNumPri.length > 0 || jaNativePri.length > 0 || jaNativeKana.length > 0;
      const baseKnownSet = new Set([...jaNumPri, ...jaNativePri, ...gtxPri]);
      const filteredGtxJa = gtxPri.filter(x => {
        if (hasNativeJa && isPureKatakana(x)) return false;
        // Drop redundant/determiner "Xの" forms from Google dictionary (e.g. "三十の", "黄色の") when "X" exists
        if (x.length >= 2 && x.endsWith('の') && baseKnownSet.has(x.slice(0, -1))) return false;
        if (jaCardinal && /[0-9０-９]/.test(x)) return false;
        return true;
      });
      priorityLists = [jaNumPri, jaNativePri, filteredGtxJa, jaNativeKana];
      if (!hasNativeJa) {
        priorityLists.push(jaLoanPri);
        if (jaLoanPri.length === 0) priorityLists.push(jaUncommon);
      }
    }
  } else {
    priorityLists = [wiktTemplates, wiktLemmas, gtxPri, mmExact, mmPrimary, lowPri];
  }

  const finalCandidates = [];
  const finalSeen = new Set();
  const pushCandidate = (val) => {
    if (!val || finalSeen.has(val)) return;
    finalSeen.add(val);
    finalCandidates.push(val);
  };
  for (const list of priorityLists) {
    for (let item of list) {
      const lower = item.toLowerCase();
      if (isInputLowercase && nonNounLowerSet.has(lower)) {
        item = lower;
      } else if (cleanTo === 'de' && nounProperMap.has(lower) && !nonNounLowerSet.has(lower)) {
        item = nounProperMap.get(lower);
      }
      if (cleanTo === 'ja' && /[0-9０-９]/.test(item)) {
        const kanjiForm = replaceArabicDigitsWithJapaneseKanji(item);
        if (kanjiForm && kanjiForm !== item) {
          if (jaCandidateReadings.has(item) && !jaCandidateReadings.has(kanjiForm)) {
            jaCandidateReadings.set(kanjiForm, jaCandidateReadings.get(item));
          }
          pushCandidate(kanjiForm);
        }
      }
      pushCandidate(item);
    }
  }

  if (cleanTo === 'ja') {
    lastJaCandidateHiraganaMap = jaCandidateReadings;
    if (jaCandidateReadings.size > 0) {
      const store = getJaHiraStore();
      let mutated = false;
      for (const [k, hira] of jaCandidateReadings.entries()) {
        if (!store[k] && hira && hira !== k) {
          store[k] = hira;
          mutated = true;
        }
      }
      if (mutated) savePersistentCache(JA_HIRA_STORAGE_KEY, store);
    }
  }

  return finalCandidates;
}

export async function translateTextToTarget(text, targetLang = 'km', sourceLang = 'auto') {
  const candidates = await getTranslationCandidates(text, targetLang, sourceLang);
  return candidates[0] || '';
}

const AUTO_ROM_STORAGE_KEY = 'vocab_auto_rom_cache_v1';
const JA_HIRA_STORAGE_KEY = 'vocab_ja_hiragana_cache_v1';
let autoRomStoreCache = null;
let lastJaCandidateHiraganaMap = new Map();
let jaHiraStoreCache = null;
const inflightRomPromises = new Map();
const inflightJaHiraPromises = new Map();

function loadPersistentCache(storageKey, currentRef) {
  if (currentRef) return currentRef;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}
  return {};
}

function savePersistentCache(storageKey, obj) {
  try {
    const keys = Object.keys(obj);
    if (keys.length > 800) {
      for (const k of keys.slice(0, keys.length - 650)) delete obj[k];
    }
    localStorage.setItem(storageKey, JSON.stringify(obj));
  } catch (e) {}
}

function getAutoRomStore() {
  autoRomStoreCache = loadPersistentCache(AUTO_ROM_STORAGE_KEY, autoRomStoreCache);
  return autoRomStoreCache;
}

function getJaHiraStore() {
  jaHiraStoreCache = loadPersistentCache(JA_HIRA_STORAGE_KEY, jaHiraStoreCache);
  return jaHiraStoreCache;
}

const ROMAJI_TO_HIRA_TABLE = [
  ['kya', 'きゃ'], ['kyu', 'きゅ'], ['kyo', 'きょ'],
  ['sha', 'しゃ'], ['shu', 'しゅ'], ['sho', 'しょ'],
  ['sya', 'しゃ'], ['syu', 'しゅ'], ['syo', 'しょ'],
  ['cha', 'ちゃ'], ['chu', 'ちゅ'], ['cho', 'ちょ'],
  ['tya', 'ちゃ'], ['tyu', 'ちゅ'], ['tyo', 'ちょ'],
  ['nya', 'にゃ'], ['nyu', 'にゅ'], ['nyo', 'にょ'],
  ['hya', 'ひゃ'], ['hyu', 'ひゅ'], ['hyo', 'ひょ'],
  ['mya', 'みゃ'], ['myu', 'みゅ'], ['myo', 'みょ'],
  ['rya', 'りゃ'], ['ryu', 'りゅ'], ['ryo', 'りょ'],
  ['gya', 'ぎゃ'], ['gyu', 'ぎゅ'], ['gyo', 'ぎょ'],
  ['ja', 'じゃ'], ['ju', 'じゅ'], ['jo', 'じょ'],
  ['jya', 'じゃ'], ['jyu', 'じゅ'], ['jyo', 'じょ'],
  ['bya', 'びゃ'], ['byu', 'びゅ'], ['byo', 'びょ'],
  ['pya', 'ぴゃ'], ['pyu', 'ぴゅ'], ['pyo', 'ぴょ'],
  ['shi', 'し'], ['chi', 'ち'], ['tsu', 'つ'],
  ['fa', 'ふぁ'], ['fi', 'ふぃ'], ['fe', 'ふぇ'], ['fo', 'ふぉ'],
  ['ka', 'か'], ['ki', 'き'], ['ku', 'く'], ['ke', 'け'], ['ko', 'こ'],
  ['sa', 'さ'], ['si', 'し'], ['su', 'す'], ['se', 'せ'], ['so', 'そ'],
  ['ta', 'た'], ['ti', 'ち'], ['tu', 'つ'], ['te', 'て'], ['to', 'と'],
  ['na', 'な'], ['ni', 'に'], ['nu', 'ぬ'], ['ne', 'ね'], ['no', 'の'],
  ['ha', 'は'], ['hi', 'ひ'], ['fu', 'ふ'], ['hu', 'ふ'], ['he', 'へ'], ['ho', 'ほ'],
  ['ma', 'ま'], ['mi', 'み'], ['mu', 'む'], ['me', 'め'], ['mo', 'も'],
  ['ya', 'や'], ['yu', 'ゆ'], ['yo', 'よ'],
  ['ra', 'ら'], ['ri', 'り'], ['ru', 'る'], ['re', 'れ'], ['ro', 'ろ'],
  ['wa', 'わ'], ['wo', 'を'],
  ['ga', 'が'], ['gi', 'ぎ'], ['gu', 'ぐ'], ['ge', 'げ'], ['go', 'ご'],
  ['za', 'ざ'], ['ji', 'じ'], ['zi', 'じ'], ['zu', 'ず'], ['ze', 'ぜ'], ['zo', 'ぞ'],
  ['da', 'だ'], ['di', 'ぢ'], ['du', 'づ'], ['de', 'で'], ['do', 'ど'],
  ['ba', 'ば'], ['bi', 'び'], ['bu', 'ぶ'], ['be', 'べ'], ['bo', 'ぼ'],
  ['pa', 'ぱ'], ['pi', 'ぴ'], ['pu', 'ぷ'], ['pe', 'ぺ'], ['po', 'ぽ'],
  ['a', 'あ'], ['i', 'い'], ['u', 'う'], ['e', 'え'], ['o', 'お']
];

export function romajiToHiragana(romaji) {
  let s = String(romaji || '').trim().toLowerCase();
  if (!s) return '';
  // Expand Hepburn macrons into hiragana long-vowel pairs
  s = s
    .replace(/ā/g, 'aa')
    .replace(/ī/g, 'ii')
    .replace(/ū/g, 'uu')
    .replace(/ē/g, 'ee')
    .replace(/ō/g, 'ou')
    .replace(/['’-]/g, '');

  let out = '';
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Geminate consonant (kk, ss, tt, pp, cc, etc.) -> っ
    if (i + 1 < s.length && ch === s[i + 1] && /[bcdfghjklmpqrstvwxyz]/.test(ch) && ch !== 'n') {
      out += 'っ';
      i++;
      continue;
    }
    if (s.startsWith('tch', i)) {
      out += 'っ';
      i++;
      continue;
    }
    // Syllabic n -> ん when followed by non-vowel (not y) or end of string
    if (ch === 'n') {
      const next = s[i + 1] || '';
      if (!next || (!/[aiueoy]/.test(next))) {
        out += 'ん';
        i++;
        if (next === 'n' && (!s[i + 1] || !/[aiueoy]/.test(s[i + 1]))) {
          // keep next n for following syllable (e.g. konnichiwa -> こんにちは)
        }
        continue;
      }
    }
    let matched = false;
    for (const [lat, hira] of ROMAJI_TO_HIRA_TABLE) {
      if (s.startsWith(lat, i)) {
        out += hira;
        i += lat.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += ch;
      i++;
    }
  }
  return out;
}

export function getCachedWordRomanisation(text, langCode = 'ja') {
  const trimmed = String(text || '').trim();
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (!trimmed || !code || code === 'km' || !/[^\u0000-\u007F]/.test(trimmed)) return '';
  if (code === 'ja') {
    const timeOrMonth = getJapaneseTimeOrMonthReading(trimmed);
    if (timeOrMonth) return timeOrMonth.romaji;
  }
  const store = getAutoRomStore();
  return store[`${code}:${trimmed}`] || '';
}

export async function fetchWordRomanisation(text, langCode = 'ja') {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (!code || code === 'km') return '';
  // Skip purely ASCII Latin text (no non-Latin script to romanise)
  if (!/[^\u0000-\u007F]/.test(trimmed)) return '';
  if (code === 'ja') {
    const timeOrMonth = getJapaneseTimeOrMonthReading(trimmed);
    if (timeOrMonth) return timeOrMonth.romaji;
  }

  const cacheKey = `${code}:${trimmed}`;
  const store = getAutoRomStore();
  if (store[cacheKey]) return store[cacheKey];
  if (inflightRomPromises.has(cacheKey)) return inflightRomPromises.get(cacheKey);

  const promise = (async () => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(code)}&tl=en&dt=t&dt=rm&q=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url);
      if (!res.ok) return '';
      const data = await res.json();
      let rom = '';
      if (data && Array.isArray(data[0])) {
        const parts = [];
        for (const row of data[0]) {
          if (Array.isArray(row) && typeof row[3] === 'string' && row[3].trim()) {
            parts.push(row[3].trim());
          }
        }
        rom = parts.join(' ').replace(/\s{2,}/g, ' ').trim();
      }
      if (rom && rom.toLowerCase() !== trimmed.toLowerCase()) {
        rom = rom.toLowerCase();
        store[cacheKey] = rom;
        savePersistentCache(AUTO_ROM_STORAGE_KEY, store);
        return rom;
      }
    } catch (e) {}
    return '';
  })();

  inflightRomPromises.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inflightRomPromises.delete(cacheKey);
  }
}

export function katakanaToHiragana(text) {
  return String(text || '').replace(/[\u30A1-\u30F6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

export function getJapaneseCandidateHint(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  const hasKanji = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(trimmed);
  const hasKatakana = /[\u30A1-\u30F6]/.test(trimmed);
  if (!hasKanji && !hasKatakana) return '';
  const queryMatch = lastJaCandidateHiraganaMap.get(trimmed);
  if (queryMatch && queryMatch !== trimmed) return queryMatch;
  const cached = getCachedJapaneseHiragana(trimmed);
  if (cached && cached !== trimmed) return cached;
  if (STANDALONE_KANJI_SPEECH_MAP[trimmed]) return STANDALONE_KANJI_SPEECH_MAP[trimmed];
  return '';
}

export function getCachedJapaneseHiragana(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  const hasKanji = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(trimmed);
  const hasKatakana = /[\u30A1-\u30F6]/.test(trimmed);
  // Skip pure Hiragana (already Hiragana) and non-Japanese text
  if (!hasKanji && !hasKatakana) return '';
  // Words with Katakana (pure Katakana or Katakana + Hiragana like マジうける) convert synchronously
  if (!hasKanji && hasKatakana) {
    return katakanaToHiragana(trimmed);
  }
  const numReading = japaneseKanjiNumberToHiragana(trimmed);
  if (numReading) return numReading;
  const timeOrMonth = getJapaneseTimeOrMonthReading(trimmed);
  if (timeOrMonth) return timeOrMonth.hiragana;
  if (STANDALONE_KANJI_SPEECH_MAP[trimmed]) return STANDALONE_KANJI_SPEECH_MAP[trimmed];
  const store = getJaHiraStore();
  return store[trimmed] ? katakanaToHiragana(store[trimmed]) : '';
}

export async function fetchJapaneseHiragana(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  const hasKanji = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(trimmed);
  const hasKatakana = /[\u30A1-\u30F6]/.test(trimmed);
  if (!hasKanji && !hasKatakana) return '';
  if (!hasKanji && hasKatakana) {
    return katakanaToHiragana(trimmed);
  }
  const numReading = japaneseKanjiNumberToHiragana(trimmed);
  if (numReading) return numReading;
  const timeOrMonth = getJapaneseTimeOrMonthReading(trimmed);
  if (timeOrMonth) return timeOrMonth.hiragana;

  const store = getJaHiraStore();
  if (store[trimmed]) return katakanaToHiragana(store[trimmed]);
  if (inflightJaHiraPromises.has(trimmed)) return inflightJaHiraPromises.get(trimmed);

  const promise = (async () => {
    let reading = '';
    // 1. Jotoba JMdict exact kanji match (most accurate dictionary furigana/kana).
    // Also match digit-normalized JMdict entries (e.g. "２時" -> "二時") so common modern
    // counter readings beat rare/archaic Edo-period kanji entries (e.g. 二時 ふたとき).
    try {
      const res = await fetch('https://jotoba.de/api/search/words', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, language: 'English' })
      });
      if (res.ok) {
        const data = await res.json();
        const words = Array.isArray(data?.words) ? data.words : [];
        const normalizedTarget = replaceArabicDigitsWithJapaneseKanji(trimmed) || trimmed;
        const exactMatches = words.filter(w => {
          const wk = String(w?.reading?.kanji || '').trim();
          if (!wk || !w?.reading?.kana) return false;
          return wk === trimmed || replaceArabicDigitsWithJapaneseKanji(wk) === normalizedTarget;
        });
        const preferred =
          exactMatches.find(w => w.common && !isPureKatakana(w.reading.kana)) ||
          exactMatches.find(w => !isPureKatakana(w.reading.kana)) ||
          exactMatches.find(w => w.common) ||
          exactMatches[0];
        if (preferred?.reading?.kana) {
          reading = katakanaToHiragana(String(preferred.reading.kana).trim());
        }
      }
    } catch (e) {}

    // 2. Fallback for full phrases/sentences not in JMdict: convert Google dt=rm romaji -> hiragana
    if (!reading) {
      const rom = await fetchWordRomanisation(trimmed, 'ja');
      if (rom) {
        const converted = romajiToHiragana(rom);
        if (converted && /[\u3040-\u309F]/.test(converted)) {
          reading = converted;
        }
      }
    }

    if (reading && reading !== trimmed) {
      store[trimmed] = reading;
      savePersistentCache(JA_HIRA_STORAGE_KEY, store);
      return reading;
    }
    return '';
  })();

  inflightJaHiraPromises.set(trimmed, promise);
  try {
    return await promise;
  } finally {
    inflightJaHiraPromises.delete(trimmed);
  }
}

function formatJapaneseAutoPronunciation(hira, rom) {
  if (hira && rom) return `${hira} (${rom})`;
  if (hira) return hira;
  if (rom) return `(${rom})`;
  return '';
}

// Compute the reading/romanisation pill to display on the word list for non-Khmer languages.
// Uses per-word manual overrides (word.hiragana / word.romanisation) when set, falling back to
// auto-computed/cached readings. Completely independent of personal notes (word.pronunciation).
export function getWordListReadingDisplay(word, langCode) {
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  const studyWord = String(word?.studyWord || '').trim();
  if (!studyWord || !code || code === 'km') {
    return { text: '', needsHydrate: false, needsHiraHydrate: false, needsRomHydrate: false };
  }

  if (code === 'ja') {
    const wantHira = shouldAutoHiraganaJapanese();
    const wantRom = shouldAutoRomaniseLanguage('ja');
    if (!wantHira && !wantRom) {
      return { text: '', needsHydrate: false, needsHiraHydrate: false, needsRomHydrate: false };
    }
    const overrideHira = String(word?.hiragana || '').trim();
    const overrideRom = String(word?.romanisation || '').trim();
    const hira = wantHira ? (overrideHira || getCachedJapaneseHiragana(studyWord)) : '';
    const rom = wantRom ? (overrideRom || getCachedWordRomanisation(studyWord, 'ja')) : '';
    const hasKanji = /[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(studyWord);
    const needsHiraHydrate = Boolean(wantHira && !overrideHira && !hira && hasKanji);
    const needsRomHydrate = Boolean(wantRom && !overrideRom && !rom && /[^\u0000-\u007F]/.test(studyWord));
    return {
      text: formatJapaneseAutoPronunciation(hira, rom),
      needsHydrate: needsHiraHydrate || needsRomHydrate,
      needsHiraHydrate,
      needsRomHydrate
    };
  }

  const wantRom = shouldAutoRomaniseLanguage(code);
  if (!wantRom) {
    return { text: '', needsHydrate: false, needsHiraHydrate: false, needsRomHydrate: false };
  }
  const overrideRom = String(word?.romanisation || '').trim();
  const rom = overrideRom || getCachedWordRomanisation(studyWord, code);
  const needsRomHydrate = Boolean(!overrideRom && !rom && /[^\u0000-\u007F]/.test(studyWord));
  return {
    text: rom,
    needsHydrate: needsRomHydrate,
    needsHiraHydrate: false,
    needsRomHydrate
  };
}

export async function fetchWordListReading(word, langCode) {
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  const studyWord = String(word?.studyWord || '').trim();
  if (!studyWord || !code || code === 'km') return '';

  if (code === 'ja') {
    const wantHira = shouldAutoHiraganaJapanese();
    const wantRom = shouldAutoRomaniseLanguage('ja');
    if (!wantHira && !wantRom) return '';
    const overrideHira = String(word?.hiragana || '').trim();
    const overrideRom = String(word?.romanisation || '').trim();
    const [hira, rom] = await Promise.all([
      wantHira ? (overrideHira ? Promise.resolve(overrideHira) : fetchJapaneseHiragana(studyWord)) : Promise.resolve(''),
      wantRom ? (overrideRom ? Promise.resolve(overrideRom) : fetchWordRomanisation(studyWord, 'ja')) : Promise.resolve('')
    ]);
    return formatJapaneseAutoPronunciation(hira, rom);
  }

  if (!shouldAutoRomaniseLanguage(code)) return '';
  const overrideRom = String(word?.romanisation || '').trim();
  return overrideRom || await fetchWordRomanisation(studyWord, code);
}

export function getCachedAutoPronunciation(studyWord, langCode) {
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (!studyWord || !code || code === 'km') return '';
  if (code === 'ja') {
    const wantHira = shouldAutoHiraganaJapanese();
    const wantRom = shouldAutoRomaniseLanguage('ja');
    if (!wantHira && !wantRom) return '';
    const hira = wantHira ? getCachedJapaneseHiragana(studyWord) : '';
    const rom = wantRom ? getCachedWordRomanisation(studyWord, 'ja') : '';
    return formatJapaneseAutoPronunciation(hira, rom);
  }
  if (!shouldAutoRomaniseLanguage(code)) return '';
  return getCachedWordRomanisation(studyWord, code);
}

export async function fetchAutoPronunciation(studyWord, langCode) {
  const code = String(langCode || '').trim().toLowerCase().split('-')[0];
  if (!studyWord || !code || code === 'km') return '';
  if (code === 'ja') {
    const wantHira = shouldAutoHiraganaJapanese();
    const wantRom = shouldAutoRomaniseLanguage('ja');
    if (!wantHira && !wantRom) return '';
    const [hira, rom] = await Promise.all([
      wantHira ? fetchJapaneseHiragana(studyWord) : Promise.resolve(''),
      wantRom ? fetchWordRomanisation(studyWord, 'ja') : Promise.resolve('')
    ]);
    return formatJapaneseAutoPronunciation(hira, rom);
  }
  if (!shouldAutoRomaniseLanguage(code)) return '';
  return await fetchWordRomanisation(studyWord, code);
}

let activeTtsAudio = null;
let activeTtsBtn = null;
let activeTtsWatchdog = null;
let ttsPlaybackId = 0;
let ttsLifecycleBound = false;

function clearActiveTtsWatchdog() {
  if (activeTtsWatchdog) {
    clearTimeout(activeTtsWatchdog);
    activeTtsWatchdog = null;
  }
}

function clearActiveTtsState() {
  clearActiveTtsWatchdog();
  if (activeTtsBtn) {
    activeTtsBtn.classList.remove('is-speaking');
    activeTtsBtn = null;
  }
}

function disposeAudioElement(audio) {
  if (!audio) return;
  try {
    audio.onended = null;
    audio.onerror = null;
    audio.onplaying = null;
    audio.onstalled = null;
    audio.onabort = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } catch (e) {}
}

function stopActiveTtsPlayback() {
  ttsPlaybackId += 1;
  clearActiveTtsState();
  if (activeTtsAudio) {
    const prev = activeTtsAudio;
    activeTtsAudio = null;
    disposeAudioElement(prev);
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch (e) {}
  }
}

function ensureTtsLifecycleHooks() {
  if (ttsLifecycleBound || typeof window === 'undefined') return;
  ttsLifecycleBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopActiveTtsPlayback();
    }
  });
  window.addEventListener('pagehide', () => stopActiveTtsPlayback());
}

// Deterministic modern Japanese numeral converter (e.g. 十四 -> じゅうよん, 十七 -> じゅうなな,
// 十九 -> じゅうきゅう, 八 -> はち, 八百 -> はっぴゃく, 三千 -> さんぜん).
// Shared by both Auto Hiragana and Japanese TTS so displayed readings and spoken audio always match.
const JA_DIGIT_READINGS = {
  '一': 'いち',
  '二': 'に',
  '三': 'さん',
  '四': 'よん',
  '五': 'ご',
  '六': 'ろく',
  '七': 'なな',
  '八': 'はち',
  '九': 'きゅう'
};

const JA_HYAKU_READINGS = {
  '': 'ひゃく',
  '一': 'ひゃく',
  '二': 'にひゃく',
  '三': 'さんびゃく',
  '四': 'よんひゃく',
  '五': 'ごひゃく',
  '六': 'ろっぴゃく',
  '七': 'ななひゃく',
  '八': 'はっぴゃく',
  '九': 'きゅうひゃく'
};

const JA_SEN_READINGS = {
  '': 'せん',
  '一': 'せん',
  '二': 'にせん',
  '三': 'さんぜん',
  '四': 'よんせん',
  '五': 'ごせん',
  '六': 'ろくせん',
  '七': 'ななせん',
  '八': 'はっせん',
  '九': 'きゅうせん'
};

function parseJapaneseNumChunk(chunk) {
  if (!chunk) return '';
  const m = chunk.match(/^(?:([一二三四五六七八九])?千)?(?:([一二三四五六七八九])?百)?(?:([一二三四五六七八九])?十)?([一二三四五六七八九])?$/);
  if (!m) return null;
  const hasSen = chunk.includes('千');
  const hasHyaku = chunk.includes('百');
  const hasJu = chunk.includes('十');
  const [_, senD, hyakuD, juD, onesD] = m;
  let out = '';
  if (hasSen) out += JA_SEN_READINGS[senD || ''];
  if (hasHyaku) out += JA_HYAKU_READINGS[hyakuD || ''];
  if (hasJu) out += (juD && juD !== '一' ? JA_DIGIT_READINGS[juD] : '') + 'じゅう';
  if (onesD) out += JA_DIGIT_READINGS[onesD];
  return out || null;
}

export function japaneseKanjiNumberToHiragana(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s === '零' || s === '〇') return 'れい';
  if (s === '万') return 'まん';
  if (s === '億') return 'おく';
  if (s === '兆') return 'ちょう';
  // Avoid reinterpreting idioms like 万一 ("just in case") as numbers
  if (s === '万一') return '';
  if (!/^[一二三四五六七八九十百千万億兆]+$/.test(s)) return '';

  // Split by descending large units: 兆 -> 億 -> 万 -> remainder
  let rest = s;
  let out = '';
  for (const [unit, unitRead] of [['兆', 'ちょう'], ['億', 'おく'], ['万', 'まん']]) {
    const idx = rest.indexOf(unit);
    if (idx === -1) continue;
    if (rest.indexOf(unit, idx + 1) !== -1) return ''; // duplicate unit
    const left = rest.slice(0, idx);
    rest = rest.slice(idx + 1);
    if (!left) return ''; // e.g. bare 万X without leading count
    const leftRead = parseJapaneseNumChunk(left);
    if (!leftRead) return '';
    out += leftRead + unitRead;
  }
  if (rest) {
    const tailRead = parseJapaneseNumChunk(rest);
    if (!tailRead) return '';
    out += tailRead;
  }
  return out;
}

// Common standalone kanji that Google TTS often mispronounces using On'yomi when spoken in isolation
const STANDALONE_KANJI_SPEECH_MAP = {
  '私': 'わたし', '俺': 'おれ', '僕': 'ぼく', '君': 'きみ', '彼': 'かれ', '誰': 'だれ', '何': 'なに', '皆': 'みんな',
  '人': 'ひと', '男': 'おとこ', '女': 'おんな', '子': 'こ', '父': 'ちち', '母': 'はは',
  '兄': 'あに', '姉': 'あね', '弟': 'おとうと', '妹': 'いもうと', '友': 'とも',
  '家': 'いえ', '店': 'みせ', '車': 'くるま', '道': 'みち', '国': 'くに', '町': 'まち', '村': 'むら',
  '水': 'みず', '火': 'ひ', '木': 'き', '金': 'かね', '土': 'つち',
  '海': 'うみ', '山': 'やま', '川': 'かわ', '空': 'そら', '風': 'かぜ', '雨': 'あめ', '雪': 'ゆき', '花': 'はな',
  '魚': 'さかな', '犬': 'いぬ', '猫': 'ねこ', '鳥': 'とり', '虫': 'むし', '米': 'こめ', '酒': 'さけ',
  '日': 'ひ', '月': 'つき', '年': 'とし', '時': 'とき', '今': 'いま', '朝': 'あさ', '昼': 'ひる', '夜': 'よる',
  '手': 'て', '目': 'め', '口': 'くち', '耳': 'みみ', '足': 'あし', '頭': 'あたま', '顔': 'かお', '体': 'からだ',
  '心': 'こころ', '声': 'こえ', '力': 'ちから', '音': 'おと', '石': 'いし', '数': 'かず', '方': 'かた',
  '上': 'うえ', '下': 'した', '前': 'まえ', '後': 'うしろ', '中': 'なか', '外': 'そと', '右': 'みぎ', '左': 'ひだり'
};

const JA_HOUR_READINGS = {
  '零': ['れいじ', 'reiji'], '〇': ['れいじ', 'reiji'],
  '一': ['いちじ', 'ichiji'],
  '二': ['にじ', 'niji'],
  '三': ['さんじ', 'sanji'],
  '四': ['よじ', 'yoji'],
  '五': ['ごじ', 'goji'],
  '六': ['ろくじ', 'rokuji'],
  '七': ['しちじ', 'shichiji'],
  '八': ['はちじ', 'hachiji'],
  '九': ['くじ', 'kuji'],
  '十': ['じゅうじ', 'jūji'],
  '十一': ['じゅういちじ', 'jūichiji'],
  '十二': ['じゅうにじ', 'jūniji'],
  '十三': ['じゅうさんじ', 'jūsanji'],
  '十四': ['じゅうよじ', 'jūyoji'],
  '十五': ['じゅうごじ', 'jūgoji'],
  '十六': ['じゅうろくじ', 'jūrokuji'],
  '十七': ['じゅうしちじ', 'jūshichiji'],
  '十八': ['じゅうはちじ', 'jūhachiji'],
  '十九': ['じゅうくじ', 'jūkuji'],
  '二十': ['にじゅうじ', 'nijūji'],
  '二十一': ['にじゅういちじ', 'nijūichiji'],
  '二十二': ['にじゅうにじ', 'nijūniji'],
  '二十三': ['にじゅうさんじ', 'nijūsanji'],
  '二十四': ['にじゅうよじ', 'nijūyoji']
};

const JA_MONTH_READINGS = {
  '一': ['いちがつ', 'ichigatsu'],
  '二': ['にがつ', 'nigatsu'],
  '三': ['さんがつ', 'sangatsu'],
  '四': ['しがつ', 'shigatsu'],
  '五': ['ごがつ', 'gogatsu'],
  '六': ['ろくがつ', 'rokugatsu'],
  '七': ['しちがつ', 'shichigatsu'],
  '八': ['はちがつ', 'hachigatsu'],
  '九': ['くがつ', 'kugatsu'],
  '十': ['じゅうがつ', 'jūgatsu'],
  '十一': ['じゅういちがつ', 'jūichigatsu'],
  '十二': ['じゅうにがつ', 'jūnigatsu']
};

export function replaceArabicDigitsWithJapaneseKanji(text) {
  const raw = String(text || '').trim();
  if (!raw || !hasJapaneseScriptChars(raw)) return raw;
  const ascii = raw.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  if (!/\d/.test(ascii)) return raw;
  return ascii.replace(/\d+/g, (match, offset, full) => {
    const prev = offset > 0 ? full[offset - 1] : '';
    const next = offset + match.length < full.length ? full[offset + match.length] : '';
    // Keep decimals (2.5), clock colons (2:30), and 4-digit calendar years (2026年)
    if (prev === '.' || next === '.' || prev === ':' || next === ':') return match;
    const n = Number(match);
    if (!Number.isSafeInteger(n) || n < 0 || n > 999999999999) return match;
    if (next === '年' && match.length === 4 && n >= 1000 && n <= 2999) return match;
    return intToJapaneseKanji(n) || match;
  });
}

export function getJapaneseTimeOrMonthReading(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const norm = replaceArabicDigitsWithJapaneseKanji(raw);
  const hourMatch = norm.match(/^(午前|午後)?([零〇一二三四五六七八九十]+)時(半)?$/);
  if (hourMatch) {
    const [, period, numPart, half] = hourMatch;
    const base = JA_HOUR_READINGS[numPart];
    if (base) {
      const pHira = period === '午前' ? 'ごぜん' : period === '午後' ? 'ごご' : '';
      const pRom = period === '午前' ? 'gozen ' : period === '午後' ? 'gogo ' : '';
      return {
        hiragana: pHira + base[0] + (half ? 'はん' : ''),
        romaji: pRom + base[1] + (half ? 'han' : '')
      };
    }
  }
  const monthMatch = norm.match(/^([一二三四五六七八九十]+)月$/);
  if (monthMatch) {
    const base = JA_MONTH_READINGS[monthMatch[1]];
    if (base) {
      return { hiragana: base[0], romaji: base[1] };
    }
  }
  return null;
}

export function normalizeJapaneseSpeechText(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  const numHira = japaneseKanjiNumberToHiragana(s);
  if (numHira) return numHira;
  const timeOrMonth = getJapaneseTimeOrMonthReading(s);
  if (timeOrMonth) return timeOrMonth.hiragana;
  if (STANDALONE_KANJI_SPEECH_MAP[s]) return STANDALONE_KANJI_SPEECH_MAP[s];
  if (/[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(s)) {
    const cachedHira = getCachedJapaneseHiragana(s);
    if (cachedHira) return cachedHira;
  }
  return s;
}

const EN_NUM_ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
};

const EN_NUM_TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const EN_NUM_SCALES = {
  thousand: 1000,
  million: 1000000,
  billion: 1000000000
};

export function parseEnglishCardinalNumber(text) {
  const raw = String(text || '').trim().toLowerCase();
  if (!raw) return null;

  // Plain non-negative integer digits (e.g. "30", "1,000")
  if (/^\d{1,3}(?:,\d{3})*$|^\d+$/.test(raw)) {
    const num = Number(raw.replace(/,/g, ''));
    return (Number.isSafeInteger(num) && num >= 0 && num <= 999999999999) ? num : null;
  }

  const tokens = raw.replace(/-/g, ' ').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  if (tokens.length === 1 && tokens[0] === 'zero') return 0;
  if (tokens.includes('zero')) return null;

  let total = 0;
  let group = 0;
  let hasNumberToken = false;
  let lastKind = 'start'; // 'start' | 'a' | 'one' | 'ten' | 'hundred' | 'scale' | 'and'
  let lastScale = Infinity;

  for (const tok of tokens) {
    if (tok === 'and') {
      if (lastKind !== 'hundred' && lastKind !== 'scale') return null;
      lastKind = 'and';
      continue;
    }
    if (tok === 'a') {
      if (lastKind !== 'start' && lastKind !== 'scale') return null;
      group += 1;
      lastKind = 'a';
      continue;
    }
    if (tok in EN_NUM_ONES) {
      const val = EN_NUM_ONES[tok];
      if (lastKind === 'ten' && val >= 1 && val <= 9) {
        group += val;
      } else if (lastKind === 'start' || lastKind === 'hundred' || lastKind === 'scale' || lastKind === 'and') {
        group += val;
      } else {
        return null;
      }
      hasNumberToken = true;
      lastKind = 'one';
      continue;
    }
    if (tok in EN_NUM_TENS) {
      if (lastKind !== 'start' && lastKind !== 'hundred' && lastKind !== 'scale' && lastKind !== 'and') return null;
      group += EN_NUM_TENS[tok];
      hasNumberToken = true;
      lastKind = 'ten';
      continue;
    }
    if (tok === 'hundred') {
      if (lastKind === 'start' || lastKind === 'scale') {
        group = 100;
      } else if ((lastKind === 'one' || lastKind === 'a') && group >= 1 && group <= 9) {
        group *= 100;
      } else {
        return null;
      }
      hasNumberToken = true;
      lastKind = 'hundred';
      continue;
    }
    if (tok in EN_NUM_SCALES) {
      const scale = EN_NUM_SCALES[tok];
      if (scale >= lastScale) return null;
      if (lastKind === 'start' || lastKind === 'scale') {
        group = 1;
      } else if (lastKind === 'and') {
        return null;
      }
      total += group * scale;
      group = 0;
      lastScale = scale;
      hasNumberToken = true;
      lastKind = 'scale';
      continue;
    }
    return null;
  }

  if (!hasNumberToken || lastKind === 'and' || lastKind === 'a') return null;
  const result = total + group;
  return (Number.isSafeInteger(result) && result >= 0 && result <= 999999999999) ? result : null;
}

const JA_KANJI_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function intChunkToJapaneseKanji(n) {
  let out = '';
  const thousands = Math.floor(n / 1000);
  const hundreds = Math.floor((n % 1000) / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;
  if (thousands > 0) out += (thousands === 1 ? '' : JA_KANJI_DIGITS[thousands]) + '千';
  if (hundreds > 0) out += (hundreds === 1 ? '' : JA_KANJI_DIGITS[hundreds]) + '百';
  if (tens > 0) out += (tens === 1 ? '' : JA_KANJI_DIGITS[tens]) + '十';
  if (ones > 0) out += JA_KANJI_DIGITS[ones];
  return out;
}

export function intToJapaneseKanji(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n > 999999999999) return '';
  if (n === 0) return '零';

  let rem = n;
  let out = '';
  for (const [unitVal, unitChar] of [[100000000, '億'], [10000, '万']]) {
    if (rem >= unitVal) {
      const chunk = Math.floor(rem / unitVal);
      rem %= unitVal;
      out += intChunkToJapaneseKanji(chunk) + unitChar;
    }
  }
  if (rem > 0) out += intChunkToJapaneseKanji(rem);
  return out;
}

export function getJapaneseCardinalNumberInfo(text) {
  const value = parseEnglishCardinalNumber(text);
  if (value === null) return null;
  const kanji = intToJapaneseKanji(value);
  if (!kanji) return null;
  const hiragana = japaneseKanjiNumberToHiragana(kanji);
  const extras = [];
  if (value === 0) extras.push('ゼロ');
  if (value === 10000) extras.push('万', 'まん');
  if (value === 100000000) extras.push('億', 'おく');
  return { value, kanji, hiragana, extras };
}

export function speakText(text, langCode = 'km', btnEl = null) {
  const rawCleanText = String(text || '')
    .replace(/[\uFEFF\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!rawCleanText || typeof window === 'undefined') return;

  const normalizedLang = String(langCode || 'km').trim().toLowerCase().split('-')[0];
  const cleanText = normalizedLang === 'ja' ? normalizeJapaneseSpeechText(rawCleanText) : rawCleanText;

  ensureTtsLifecycleHooks();

  // Keep iOS WebKit audio session in playback mode when supported (iOS 16.4+)
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
      navigator.audioSession.type = 'playback';
    }
  } catch (e) {}

  stopActiveTtsPlayback();
  const playbackId = ttsPlaybackId;

  if (btnEl) {
    btnEl.classList.add('is-speaking');
    activeTtsBtn = btnEl;
  }

  const encodedLang = encodeURIComponent(langCode);
  const encodedText = encodeURIComponent(cleanText);
  const customTtsUrl = normalizedLang === 'xh' && CONFIG.API_ENDPOINTS.tts
    ? `${CONFIG.API_ENDPOINTS.tts}?lang=xh&v=3&q=${encodedText}`
    : null;
  const urls = customTtsUrl
    ? [customTtsUrl]
    : [
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodedLang}&q=${encodedText}`,
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodedLang}&q=${encodedText}&_=${Date.now()}`
      ];
  const stallTimeoutMs = customTtsUrl ? 15000 : 3500;

  // Always create a fresh HTMLAudioElement per tap and dispose the previous one.
  // Caching HTMLAudioElement instances for no-store / non-range TTS streams causes
  // poisoned cache entries on transient play() rejections and exhausts iOS WebKit's
  // AVPlayer pool (especially after switching apps or keyboard input during manual add).
  const audio = new Audio();
  audio.preload = 'auto';
  try {
    audio.setAttribute('playsinline', '');
  } catch (e) {}
  activeTtsAudio = audio;

  let attemptIdx = 0;
  let hasStartedPlaying = false;
  let fallbackTriggered = false;

  const finishPlayback = () => {
    if (playbackId !== ttsPlaybackId) return;
    if (activeTtsAudio === audio) {
      activeTtsAudio = null;
      disposeAudioElement(audio);
    }
    clearActiveTtsState();
  };

  const fallbackSpeech = () => {
    if (playbackId !== ttsPlaybackId || fallbackTriggered) return;
    fallbackTriggered = true;
    if (activeTtsAudio === audio) {
      activeTtsAudio = null;
      disposeAudioElement(audio);
    }
    clearActiveTtsWatchdog();

    if ('speechSynthesis' in window) {
      try {
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const langPrefix = String(langCode || '').toLowerCase().split('-')[0];
        const hasMatchingVoice = !voices.length || voices.some(v => (v.lang || '').toLowerCase().startsWith(langPrefix));
        if (!hasMatchingVoice) {
          clearActiveTtsState();
          return;
        }

        const speakUtterance = () => {
          if (playbackId !== ttsPlaybackId) return;
          try {
            const utter = new SpeechSynthesisUtterance(cleanText);
            utter.lang = langCode === 'km' ? 'km-KH' : langCode;
            utter.onend = () => {
              if (playbackId === ttsPlaybackId) clearActiveTtsState();
            };
            utter.onerror = () => {
              if (playbackId === ttsPlaybackId) clearActiveTtsState();
            };
            activeTtsWatchdog = setTimeout(() => {
              if (playbackId === ttsPlaybackId) clearActiveTtsState();
            }, 8000);
            window.speechSynthesis.speak(utter);
          } catch (e) {
            if (playbackId === ttsPlaybackId) clearActiveTtsState();
          }
        };

        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          setTimeout(speakUtterance, 50);
        } else {
          speakUtterance();
        }
        return;
      } catch (e) {}
    }
    clearActiveTtsState();
  };

  const tryNextOrFallback = () => {
    if (playbackId !== ttsPlaybackId) return;
    clearActiveTtsWatchdog();
    attemptIdx += 1;
    if (attemptIdx < urls.length) {
      startAttempt(attemptIdx);
    } else {
      fallbackSpeech();
    }
  };

  const startAttempt = (idx) => {
    if (playbackId !== ttsPlaybackId) return;
    hasStartedPlaying = false;
    clearActiveTtsWatchdog();

    audio.onplaying = null;
    audio.onended = null;
    audio.onerror = null;

    try {
      audio.src = urls[idx];
      if (idx > 0) {
        audio.load();
      }
    } catch (e) {
      if (playbackId === ttsPlaybackId && idx === attemptIdx) {
        tryNextOrFallback();
      }
      return;
    }

    audio.onplaying = () => {
      if (playbackId !== ttsPlaybackId) return;
      hasStartedPlaying = true;
      clearActiveTtsWatchdog();
      // Safety cap so .is-speaking never stays stuck if WebKit drops onended
      activeTtsWatchdog = setTimeout(() => {
        finishPlayback();
      }, 15000);
    };

    audio.onended = () => {
      finishPlayback();
    };

    audio.onerror = () => {
      if (playbackId !== ttsPlaybackId) return;
      if (idx === attemptIdx) {
        tryNextOrFallback();
      }
    };

    // Guard against silent WebKit stalls where neither playing nor error fires
    activeTtsWatchdog = setTimeout(() => {
      if (playbackId !== ttsPlaybackId || hasStartedPlaying) return;
      if (idx === attemptIdx) {
        tryNextOrFallback();
      }
    }, stallTimeoutMs);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (playbackId !== ttsPlaybackId) return;
          if (idx === attemptIdx) {
            tryNextOrFallback();
          }
        });
      }
    } catch (e) {
      if (playbackId === ttsPlaybackId && idx === attemptIdx) {
        tryNextOrFallback();
      }
    }
  };

  startAttempt(0);
}

export function speakKhmer(text, btnEl = null) {
  speakText(text, 'km', btnEl);
}

function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    return JSON.parse(atob(b64));
  } catch (e) {
    return null;
  }
}

export const Auth = {
  getToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  },
  setToken(token) {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  },
  getUser() {
    const raw = localStorage.getItem(USER_KEY);
    try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  },
  setUser(user) {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  },
  getSessionExpiry() {
    const raw = localStorage.getItem('vocab_auth_session_exp');
    return raw ? Number(raw) : 0;
  },
  setSessionExpiry(timestamp = null) {
    const exp = timestamp || (Date.now() + 30 * 24 * 60 * 60 * 1000);
    localStorage.setItem('vocab_auth_session_exp', String(exp));
  },
  isTokenValid() {
    const token = this.getToken();
    if (!token) return false;
    const payload = decodeJwtPayload(token);
    return Boolean(payload && typeof payload.exp === 'number' && (payload.exp * 1000) > Date.now());
  },
  isAuthenticated() {
    const user = this.getUser();
    const token = this.getToken();
    if (!user || !token) return false;
    const exp = this.getSessionExpiry();
    if (!exp) {
      this.setSessionExpiry();
      return true;
    }
    return exp > Date.now();
  },
  signOut() {
    pendingWordMoves.clear();
    pendingWordDeletes.clear();
    pendingDeckAdds.clear();
    duplicateCloudWordIds.clear();
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('vocab_auth_session_exp');
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('vocab-auth-changed'));
    }
  }
};

let isRefreshingToken = false;
export async function attemptSilentGoogleRefresh() {
  if (isRefreshingToken) return false;
  isRefreshingToken = true;

  return new Promise((resolve) => {
    if (typeof google !== 'undefined' && google.accounts && google.accounts.id) {
      google.accounts.id.initialize({
        client_id: CONFIG.GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response && response.credential) {
            Auth.setToken(response.credential);
            const payload = decodeJwtPayload(response.credential);
            if (payload) {
              Auth.setUser({
                sub: payload.sub,
                name: payload.name,
                email: payload.email,
                picture: payload.picture
              });
              Auth.setSessionExpiry();
            }
            syncLocalToCloud().catch(() => {});
            isRefreshingToken = false;
            resolve(true);
            return;
          }
          isRefreshingToken = false;
          resolve(false);
        },
        auto_select: true,
        cancel_on_tap_outside: true
      });
      google.accounts.id.prompt((notification) => {
        if (notification && (notification.isNotDisplayed() || notification.isSkippedMoment())) {
          isRefreshingToken = false;
          resolve(false);
        }
      });
      setTimeout(() => {
        isRefreshingToken = false;
        resolve(false);
      }, 3500);
    } else {
      isRefreshingToken = false;
      resolve(false);
    }
  });
}

function shouldUseCloud() {
  return !!CONFIG.API_ENDPOINTS.languages && !!Auth.getToken();
}

async function fetchWithAuth(url, options = {}) {
  if (!Auth.isTokenValid()) {
    await attemptSilentGoogleRefresh();
  }

  const token = Auth.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = (!options.signal && typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;

  let response;
  try {
    response = await fetch(url, {
      cache: options.cache || 'no-store',
      ...options,
      headers,
      ...(controller ? { signal: controller.signal } : {})
    });
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (response.status === 401) {
    Auth.signOut();
    throw new Error('Authentication expired.');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `HTTP error ${response.status}`);
  }

  // Sliding 30-day session window: adopt refreshed sessionToken if returned
  if (data && data.sessionToken) {
    Auth.setToken(data.sessionToken);
    Auth.setSessionExpiry();
  }

  return data;
}

let isSyncing = false;
let activeSyncPromise = null;

// Robust Continuous Two-Way Sync Engine: Deduplicates, avoids stale-snapshot overwrites,
// syncs all languages concurrently, and notifies mounted views when cloud state changes.
export async function syncLocalToCloud() {
  if (!shouldUseCloud()) return;
  if (activeSyncPromise) return activeSyncPromise;
  isSyncing = true;

  activeSyncPromise = (async () => {
  const beforeRaw = localStorage.getItem(LOCAL_DATA_KEY) || '';
  try {
    // 1. Sync script characters in parallel with fetching cloud languages
    const [, cloudLangsRes] = await Promise.all([
      syncScriptsProgress().catch(() => {}),
      fetchWithAuth(CONFIG.API_ENDPOINTS.languages, { method: 'GET' }).catch(() => null)
    ]);

    if (!cloudLangsRes) {
      return;
    }

    const cloudLangs = (cloudLangsRes.languages || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const cloudLangCodes = new Set(cloudLangs.map(l => l.code));

    // Upload missing local languages to DynamoDB
    const initialLangs = getLocalStore().languages || [];
    for (const l of initialLangs) {
      if (!cloudLangCodes.has(l.code)) {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.languages, {
          method: 'POST',
          body: JSON.stringify({ action: 'add', code: l.code, name: l.name, flag: l.flag })
        }).catch(() => {});
      }
    }

    // Atomically merge languages into the latest local store
    const langStore = getLocalStore();
    const unsyncedLangs = (langStore.languages || []).filter(l => !cloudLangCodes.has(l.code));
    const mergedLanguages = [...cloudLangs, ...unsyncedLangs];
    langStore.languages = mergedLanguages;
    saveLocalStore(langStore);

    // 2. Sync Decks and Words for every language concurrently, each doing atomic per-language writes
    // so language B can NEVER clobber language A's freshly synced words with a stale snapshot.
    await Promise.all(mergedLanguages.map(async (l) => {
      try {
        // 2a. Sync Decks: absorb cloud decks & deleted deck tombstones
        const cloudDecksRes = await fetchWithAuth(`${CONFIG.API_ENDPOINTS.decks}?langCode=${encodeURIComponent(l.code)}`, { method: 'GET' }).catch(() => null);
        if (cloudDecksRes && Array.isArray(cloudDecksRes.decks)) {
          const preDeckStore = getLocalStore();
          if (!preDeckStore.deletedDecks) preDeckStore.deletedDecks = {};
          const mergedDeletedDecks = new Set(preDeckStore.deletedDecks[l.code] || []);
          if (Array.isArray(cloudDecksRes.deletedDeckIds)) {
            for (const dId of cloudDecksRes.deletedDeckIds) mergedDeletedDecks.add(dId);
          }

          const cloudDecks = cloudDecksRes.decks
            .filter(d => !mergedDeletedDecks.has(d.deckId))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          const cloudDeckIds = new Set(cloudDecks.map(d => d.deckId));
          const localDecks = (preDeckStore.decks[l.code] || []).filter(d => !mergedDeletedDecks.has(d.deckId));

          // Upload local custom decks AND newly introduced default decks (e.g. 'adjectives') not yet in DynamoDB
          for (const ld of localDecks) {
            const shouldUpload = ld.deckId.toLowerCase() !== 'all'
              && !cloudDeckIds.has(ld.deckId)
              && !mergedDeletedDecks.has(ld.deckId)
              && (ld.isCustomOffline === true || ld.deckId === 'adjectives');
            if (shouldUpload) {
              try {
                const res = await fetchWithAuth(CONFIG.API_ENDPOINTS.decks, {
                  method: 'POST',
                  body: JSON.stringify({
                    action: 'add',
                    langCode: l.code,
                    name: ld.name || 'Adjectives',
                    icon: ld.icon || (ld.deckId === 'adjectives' ? '🔥' : '📁'),
                    deckId: ld.deckId
                  })
                });
                if (res && res.deck && !res.isDeleted) {
                  cloudDecks.push(res.deck);
                  cloudDeckIds.add(res.deck.deckId);
                } else if (!res?.isDeleted) {
                  cloudDecks.push(ld);
                  cloudDeckIds.add(ld.deckId);
                }
              } catch (err) {
                console.warn('Failed to sync deck to cloud:', ld.name, err);
                cloudDecks.push(ld);
                cloudDeckIds.add(ld.deckId);
              }
            }
          }

          // Re-read latest store right before saving this language's decks
          const deckStore = getLocalStore();
          if (!deckStore.deletedDecks) deckStore.deletedDecks = {};
          const finalDeletedDecks = new Set([...(deckStore.deletedDecks[l.code] || []), ...mergedDeletedDecks]);
          deckStore.deletedDecks[l.code] = Array.from(finalDeletedDecks);
          const pendingAdds = getActivePendingDeckAdds(l.code);
          for (const pd of pendingAdds) {
            if (!finalDeletedDecks.has(pd.deckId) && !cloudDecks.some(d => d.deckId === pd.deckId)) {
              cloudDecks.push(pd);
            }
          }
          deckStore.decks[l.code] = cloudDecks
            .filter(d => !finalDeletedDecks.has(d.deckId))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

          // Ensure any local words in deleted decks are migrated to fallback deck
          const remainingDecks = deckStore.decks[l.code].filter(d => d.deckId.toLowerCase() !== 'all');
          const fallbackDeckId = remainingDecks.length > 0 ? remainingDecks[0].deckId : 'practicing';
          const curWords = deckStore.words[l.code] || [];
          for (const w of curWords) {
            if (finalDeletedDecks.has(w.deckId)) {
              w.deckId = fallbackDeckId;
              w.updatedAt = new Date().toISOString();
            }
          }
          saveLocalStore(deckStore);
        }

        // 2b. Replay any pending offline word deletions before fetching/uploading words
        const pendingDeletesSnapshot = (getLocalStore().deletedWords?.[l.code] || [])
          .filter(dw => dw && dw.pendingSync && dw.wordId);
        const syncedDeleteIds = new Set();
        for (const dw of pendingDeletesSnapshot) {
          // Never skip legacy cloud words whose wordId starts with "w_"
          const isLocalOnlyTombstone = Boolean(dw.isLocalOnly && !dw.wordId?.startsWith('w_'));
          if (!isLocalOnlyTombstone) {
            try {
              await fetchWithAuth(`${CONFIG.API_ENDPOINTS.words}?langCode=${encodeURIComponent(l.code)}&deckId=${encodeURIComponent(dw.deckId || 'all')}&wordId=${encodeURIComponent(dw.wordId)}`, {
                method: 'DELETE'
              });
              syncedDeleteIds.add(dw.wordId);
            } catch (err) {
              console.warn('Failed to sync pending word delete:', dw.wordId, err);
            }
          } else {
            syncedDeleteIds.add(dw.wordId);
          }
        }
        if (syncedDeleteIds.size > 0) {
          const delStore = getLocalStore();
          if (delStore.deletedWords && Array.isArray(delStore.deletedWords[l.code])) {
            for (const dw of delStore.deletedWords[l.code]) {
              if (dw && syncedDeleteIds.has(dw.wordId)) {
                dw.pendingSync = false;
              }
            }
            saveLocalStore(delStore);
          }
        }

        // 2c. Fetch cloud words & cloud deleted word tombstones
        const cloudWordsRes = await fetchWithAuth(`${CONFIG.API_ENDPOINTS.words}?langCode=${encodeURIComponent(l.code)}&deckId=all`, { method: 'GET' }).catch(() => null);
        if (!cloudWordsRes || !Array.isArray(cloudWordsRes.words)) {
          return;
        }

        // Re-read the latest local store so any concurrent add/delete/move during await is preserved!
        const freshStore = getLocalStore();
        if (!freshStore.deletedWords) freshStore.deletedWords = {};
        const cloudDeleted = Array.isArray(cloudWordsRes.deletedWords) ? cloudWordsRes.deletedWords : [];
        const deletedList = mergeDeletedWords(freshStore.deletedWords[l.code] || [], cloudDeleted);

        let cloudWords = applyPendingMoves(cloudWordsRes.words);
        cloudWords = filterOutDeletedWords(cloudWords, deletedList);
        recordCloudDuplicateIds(cloudWords);

        const cloudIds = new Set(cloudWords.map(w => w.wordId));
        const cloudTexts = new Set(cloudWords.map(w => getWordContentKey(w)));

        // Filter local words against tombstones & pending deletes BEFORE deciding what to upload
        const freshLocalWords = filterOutDeletedWords(
          applyPendingMoves(freshStore.words[l.code] || []),
          deletedList
        );

        // Upload ONLY genuinely unsynced local words (created offline or with pending edits),
        // never resurrecting stale already-synced words deleted on another device.
        for (const lw of freshLocalWords) {
          if (!lw || !lw.studyWord) continue;
          if (isWordDeleted(lw, [...deletedList, ...getActivePendingDeletes()])) continue;

          const contentKey = getWordContentKey(lw);
          const isUnsyncedNew = isTempWord(lw);
          if (isUnsyncedNew && !cloudIds.has(lw.wordId) && !cloudTexts.has(contentKey)) {
            try {
              const payload = {
                action: 'add',
                langCode: l.code,
                deckId: lw.deckId || 'inbox',
                baseWord: lw.baseWord,
                studyWord: lw.studyWord,
                pronunciation: lw.pronunciation || '',
                ...(lw.hiragana ? { hiragana: lw.hiragana } : {}),
                ...(lw.romanisation ? { romanisation: lw.romanisation } : {}),
                createdAt: lw.createdAt || new Date().toISOString()
              };
              if (lw.wordId && !lw.wordId.startsWith('w_')) {
                payload.wordId = lw.wordId;
              }
              const res = await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
                method: 'POST',
                body: JSON.stringify(payload)
              });

              if (res && res.word) {
                delete lw._needsSync;
                delete lw._isLocalOnly;
                cloudWords.push(res.word);
                cloudIds.add(res.word.wordId);
                cloudTexts.add(contentKey);
              }
            } catch (err) {
              console.warn('Failed to upload local word:', lw.studyWord, err);
              cloudWords.push(lw);
            }
          } else if (lw._needsSync && lw.wordId && !isTempWord(lw)) {
            try {
              const res = await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
                method: 'POST',
                body: JSON.stringify({
                  action: 'update',
                  wordId: lw.wordId,
                  langCode: l.code,
                  deckId: lw.deckId || 'inbox',
                  baseWord: lw.baseWord,
                  studyWord: lw.studyWord,
                  pronunciation: lw.pronunciation || '',
                  hiragana: lw.hiragana || '',
                  romanisation: lw.romanisation || '',
                  createdAt: lw.createdAt
                })
              });
              if (res && res.word) {
                delete lw._needsSync;
                cloudWords = cloudWords.map(cw => cw.wordId === res.word.wordId ? res.word : cw);
              }
            } catch (err) {
              console.warn('Failed to upload word update:', lw.studyWord, err);
            }
          }
        }

        // Final atomic per-language write: ONLY touch this language's words & deletedWords
        const finalStore = getLocalStore();
        if (!finalStore.deletedWords) finalStore.deletedWords = {};
        const finalDeletedList = mergeDeletedWords(finalStore.deletedWords[l.code] || [], deletedList);
        finalStore.deletedWords[l.code] = finalDeletedList;

        const finalLocalWords = filterOutDeletedWords(
          applyPendingMoves(finalStore.words[l.code] || []),
          finalDeletedList
        );
        // Preserve any new offline words added during the in-flight sync
        const pendingLocal = finalLocalWords.filter(lw =>
          lw && lw.studyWord && (isTempWord(lw) || lw._needsSync) &&
          !cloudIds.has(lw.wordId) && !cloudTexts.has(getWordContentKey(lw))
        );
        const mergedWords = filterOutDeletedWords(
          applyPendingMoves([...cloudWords, ...pendingLocal]),
          finalDeletedList
        );
        finalStore.words[l.code] = deduplicateWords(mergedWords);
        saveLocalStore(finalStore);
      } catch (langErr) {
        console.warn(`Sync failed for language ${l.code}:`, langErr);
      }
    }));
  } catch (err) {
    console.warn('Sync background check:', err);
  } finally {
    isSyncing = false;
    activeSyncPromise = null;
    const afterRaw = localStorage.getItem(LOCAL_DATA_KEY) || '';
    if (afterRaw !== beforeRaw && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('vocab-data-synced'));
    }
  }
  })();

  return activeSyncPromise;
}

export async function syncScriptsProgress() {
  if (!shouldUseCloud() || !CONFIG.API_ENDPOINTS.profile) return false;
  try {
    const profileRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.profile, { method: 'GET' }).catch(() => null);
    if (profileRes && profileRes.profile) {
      const cloudScripts = profileRes.profile.scriptsProgress || {};
      const changed = mergeScriptsProgress(cloudScripts);

      // Upload merged local scripts back to cloud so cloud profile has the complete union
      const localScripts = getLocalScriptsProgress();
      // Only upload appSettings if local has customized settings AND cloud is missing or older
      if (localScripts.appSettings) {
        const cloudUpdated = Date.parse(cloudScripts?.appSettings?.updatedAt || '') || 0;
        const localUpdated = Date.parse(localScripts.appSettings?.updatedAt || '') || 0;
        if (cloudScripts?.appSettings && cloudUpdated >= localUpdated) {
          delete localScripts.appSettings;
        }
      }
      if (Object.keys(localScripts).length > 0) {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.profile, {
          method: 'POST',
          body: JSON.stringify({ scriptsProgress: localScripts })
        }).catch(() => {});
      }
      return changed;
    }
  } catch (scriptErr) {
    console.warn('Sync scripts progress failed:', scriptErr);
  }
  return false;
}

export function getLocalScriptsProgress() {
  const result = {};
  try {
    const len = typeof localStorage.length === 'number' ? localStorage.length : 0;
    for (let i = 0; i < len; i++) {
      const key = localStorage.key(i);
      if (key && (key.endsWith('-learned') || key.endsWith('-progress') || key.endsWith('-updatedAt') || key.endsWith('-deck-moves'))) {
        try {
          result[key] = JSON.parse(localStorage.getItem(key));
        } catch (e) {
          result[key] = localStorage.getItem(key);
        }
      }
    }
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    if (rawSettings) {
      try {
        const parsed = JSON.parse(rawSettings);
        if (parsed && typeof parsed === 'object') {
          const normalized = { ...DEFAULT_SETTINGS, ...parsed };
          if (!normalized.updatedAt) {
            normalized.updatedAt = new Date().toISOString();
            try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized)); } catch (_) {}
          }
          result.appSettings = normalized;
        }
      } catch (e) {}
    }
  } catch (e) {
    console.warn('Error reading local scripts progress:', e);
  }
  return result;
}

export function mergeAppSettingsFromCloud(cloudSettings) {
  if (!cloudSettings || typeof cloudSettings !== 'object') return false;
  let localObj = null;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) localObj = JSON.parse(raw);
  } catch (e) {}

  const localUpdatedAt = Date.parse(localObj?.updatedAt || '') || 0;
  const cloudUpdatedAt = Date.parse(cloudSettings.updatedAt || '') || 0;

  // Last-write-wins: adopt cloud if local has never been timestamped or cloud is newer
  if (localObj && localUpdatedAt > 0 && localUpdatedAt >= cloudUpdatedAt) {
    return false;
  }

  const merged = {
    ...DEFAULT_SETTINGS,
    ...cloudSettings,
    languageAutoRomanisation: { ...(cloudSettings.languageAutoRomanisation || {}) }
  };
  const beforeStr = JSON.stringify({ ...DEFAULT_SETTINGS, ...(localObj || {}) });
  const afterStr = JSON.stringify(merged);
  if (beforeStr === afterStr && localObj && localObj.updatedAt === merged.updatedAt) {
    return false;
  }

  updateAppSettings(merged, { fromCloud: true });
  return true;
}

export function mergeScriptsProgress(cloudProgress) {
  if (!cloudProgress || typeof cloudProgress !== 'object') return false;
  let changed = false;
  try {
    for (const [key, cloudVal] of Object.entries(cloudProgress)) {
      if (!key) continue;
      if (key === 'appSettings') {
        if (mergeAppSettingsFromCloud(cloudVal)) {
          changed = true;
        }
      } else if (key.endsWith('-learned')) {
        const localRaw = localStorage.getItem(key);
        let localMap = {};
        try { if (localRaw) localMap = JSON.parse(localRaw) || {}; } catch (e) {}

        const cloudMap = (typeof cloudVal === 'object' && cloudVal !== null) ? cloudVal : {};

        // Merge: union of cloud-saved characters and any local characters (never lose either side)
        const mergedMap = { ...cloudMap, ...localMap };

        const finalSerialized = JSON.stringify(mergedMap);
        if (finalSerialized !== localRaw) {
          localStorage.setItem(key, finalSerialized);
          changed = true;
        }
      } else if (key.endsWith('-progress')) {
        const localRaw = localStorage.getItem(key);
        const localVal = localRaw !== null ? parseInt(localRaw, 10) : -1;
        const cVal = parseInt(String(cloudVal), 10);
        if (Number.isFinite(cVal) && (localVal === -1 || cVal > localVal)) {
          localStorage.setItem(key, String(cVal));
          changed = true;
        }
      } else if (key.endsWith('-deck-moves')) {
        const localRaw = localStorage.getItem(key);
        let localMoves = {};
        try { if (localRaw) localMoves = JSON.parse(localRaw) || {}; } catch (e) {}
        const cloudMoves = (typeof cloudVal === 'object' && cloudVal !== null) ? cloudVal : {};
        const mergedMoves = { ...cloudMoves };
        for (const [k, lInfo] of Object.entries(localMoves)) {
          const cInfo = mergedMoves[k];
          const lTime = new Date(lInfo?.updatedAt || 0).getTime();
          const cTime = new Date(cInfo?.updatedAt || 0).getTime();
          if (!cInfo || lTime >= cTime) {
            mergedMoves[k] = lInfo;
          }
        }
        const finalSerialized = JSON.stringify(mergedMoves);
        if (finalSerialized !== localRaw) {
          localStorage.setItem(key, finalSerialized);
          changed = true;
        }
      }
    }
  } catch (e) {
    console.warn('Error merging scripts progress:', e);
  }

  if (changed && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('vocab-scripts-synced'));
  }
  return changed;
}

let scriptSaveTimeout = null;
let pendingScriptProgressChanges = {};

export function notifyScriptProgressChange(key, value, updatedAt) {
  if (!key) return;
  pendingScriptProgressChanges[key] = value;
  if (updatedAt) {
    const prefix = key.endsWith('-learned') ? key.slice(0, -('-learned'.length)) : key;
    pendingScriptProgressChanges[`${prefix}-learned-updatedAt`] = updatedAt;
  }

  if (scriptSaveTimeout) {
    clearTimeout(scriptSaveTimeout);
  }

  scriptSaveTimeout = setTimeout(async () => {
    if (!shouldUseCloud() || !CONFIG.API_ENDPOINTS.profile) return;
    const toSend = { ...pendingScriptProgressChanges };
    pendingScriptProgressChanges = {};
    try {
      await fetchWithAuth(CONFIG.API_ENDPOINTS.profile, {
        method: 'POST',
        body: JSON.stringify({ scriptsProgress: toSend })
      });
    } catch (e) {
      console.warn('Failed to sync script progress to cloud:', e);
      pendingScriptProgressChanges = { ...toSend, ...pendingScriptProgressChanges };
    }
  }, 350);
}

export const Api = {
  syncLocalToCloud,
  syncScriptsProgress,
  getLocalScriptsProgress,
  mergeScriptsProgress,
  notifyScriptProgressChange,

  async getProfile() {
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.profile) {
      try {
        return await fetchWithAuth(CONFIG.API_ENDPOINTS.profile, { method: 'GET' });
      } catch (e) {}
    }
    const user = Auth.getUser() || { sub: 'local-user', name: 'Learner', email: 'user@vocab.app' };
    return { profile: user };
  },

  async updateProfile(profileData) {
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.profile) {
      try {
        return await fetchWithAuth(CONFIG.API_ENDPOINTS.profile, {
          method: 'POST',
          body: JSON.stringify(profileData)
        });
      } catch (e) {}
    }
    const current = Auth.getUser() || {};
    const updated = { ...current, ...profileData };
    Auth.setUser(updated);
    return { profile: updated };
  },

  async getLanguages() {
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.languages) {
      try {
        const cloudRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.languages, { method: 'GET' });
        if (cloudRes.languages) {
          const store = getLocalStore();
          const cloudLangs = cloudRes.languages.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          const cloudCodes = new Set(cloudLangs.map(l => l.code));
          const unsyncedLocal = store.languages.filter(l => !cloudCodes.has(l.code));
          store.languages = [...cloudLangs, ...unsyncedLocal];
          saveLocalStore(store);
          
          if (unsyncedLocal.length > 0) {
            syncLocalToCloud();
          }
          return { languages: store.languages };
        }
      } catch (e) {}
    }
    const store = getLocalStore();
    return { languages: store.languages || [] };
  },

  async addLanguage(lang) {
    if (lang?.code) recordLanguageUsage(lang.code);
    const store = getLocalStore();
    if (!store.languages.find(l => l.code === lang.code)) {
      const newLang = {
        code: lang.code,
        name: lang.name,
        flag: lang.flag,
        order: store.languages.length,
        hidden: false,
        createdAt: new Date().toISOString()
      };
      store.languages.push(newLang);
      if (!store.decks[lang.code]) {
        store.decks[lang.code] = [
          { deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: lang.code, order: 0, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'emotions', name: 'Emotions', icon: '❤️', langCode: lang.code, order: 1, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'verbs', name: 'Verbs', icon: '🏃🏽‍♀️', langCode: lang.code, order: 2, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'adjectives', name: 'Adjectives', icon: '🔥', langCode: lang.code, order: 3, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'nouns', name: 'Nouns', icon: '👘', langCode: lang.code, order: 4, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'colors', name: 'Colors', icon: '🌈', langCode: lang.code, order: 5, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'fruits', name: 'Fruits', icon: '🍏', langCode: lang.code, order: 6, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'numbers', name: 'Numbers', icon: '🔢', langCode: lang.code, order: 7, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
          { deckId: 'all', name: 'All', icon: '📚', langCode: lang.code, order: 8, hidden: false, isDefault: true, createdAt: new Date().toISOString() }
        ];
      }
      if (!store.words[lang.code]) store.words[lang.code] = [];
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.languages) {
      try {
        return await fetchWithAuth(CONFIG.API_ENDPOINTS.languages, {
          method: 'POST',
          body: JSON.stringify({ action: 'add', ...lang })
        });
      } catch (e) {}
    }
    return { language: store.languages.find(l => l.code === lang.code) };
  },

  async reorderLanguages(orderList) {
    const store = getLocalStore();
    for (const item of orderList) {
      const target = store.languages.find(l => l.code === item.code);
      if (target) target.order = item.order;
    }
    store.languages.sort((a, b) => a.order - b.order);
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.languages) {
      try {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.languages, {
          method: 'POST',
          body: JSON.stringify({ action: 'reorder', orderList })
        });
      } catch (e) {}
    }
    return { message: 'Reordered' };
  },

  async toggleHideLanguage(code, hide) {
    const store = getLocalStore();
    const target = store.languages.find(l => l.code === code);
    if (target) {
      target.hidden = hide;
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.languages) {
      try {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.languages, {
          method: 'POST',
          body: JSON.stringify({ action: hide ? 'hide' : 'unhide', code })
        });
      } catch (e) {}
    }
    return { language: target };
  },

  async getDecks(langCode) {
    if (langCode) recordLanguageUsage(langCode);
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        const res = await fetchWithAuth(`${CONFIG.API_ENDPOINTS.decks}?langCode=${encodeURIComponent(langCode)}`, { method: 'GET' });
        if (res && Array.isArray(res.decks)) {
          const store = getLocalStore();
          if (!store.deletedDecks) store.deletedDecks = {};
          if (!store.deletedDecks[langCode]) store.deletedDecks[langCode] = [];
          if (Array.isArray(res.deletedDeckIds)) {
            for (const dId of res.deletedDeckIds) {
              if (!store.deletedDecks[langCode].includes(dId)) {
                store.deletedDecks[langCode].push(dId);
              }
            }
          }

          const deletedDeckSet = new Set(store.deletedDecks[langCode]);
          const cloudDecks = res.decks
            .filter(d => !deletedDeckSet.has(d.deckId))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          const cloudDeckIds = new Set(cloudDecks.map(d => d.deckId));
          const localDecks = (store.decks[langCode] || []).filter(d => !deletedDeckSet.has(d.deckId));
          
          // Preserve local custom decks created offline AND newly added default decks (e.g. 'adjectives') that haven't synced to cloud yet and are not deleted
          const unsyncedDecks = localDecks.filter(d =>
            !cloudDeckIds.has(d.deckId) &&
            !deletedDeckSet.has(d.deckId) &&
            (d.isCustomOffline === true || d.deckId === 'adjectives')
          );

          const mergedDecks = [...cloudDecks];
          for (const pd of getActivePendingDeckAdds(langCode)) {
            if (!deletedDeckSet.has(pd.deckId) && !cloudDeckIds.has(pd.deckId)) {
              mergedDecks.push(pd);
              cloudDeckIds.add(pd.deckId);
            }
          }
          for (const ud of unsyncedDecks) {
            if (cloudDeckIds.has(ud.deckId)) continue;
            if (ud.deckId === 'adjectives') {
              // Insert Adjectives right after Verbs (index 3) if not yet ordered in cloud
              const verbsIdx = mergedDecks.findIndex(d => d.deckId === 'verbs');
              const insertPos = verbsIdx !== -1 ? verbsIdx + 1 : Math.min(3, mergedDecks.length);
              mergedDecks.splice(insertPos, 0, ud);
              mergedDecks.forEach((d, idx) => { d.order = idx; });
            } else {
              mergedDecks.push(ud);
            }
          }

          store.decks[langCode] = mergedDecks;

          // Ensure any words belonging to deleted decks are migrated to fallback deck
          const remainingDecks = store.decks[langCode].filter(d => d.deckId.toLowerCase() !== 'all');
          const fallbackDeckId = remainingDecks.length > 0 ? remainingDecks[0].deckId : 'inbox';
          const localWords = store.words[langCode] || [];
          for (const w of localWords) {
            if (deletedDeckSet.has(w.deckId)) {
              w.deckId = fallbackDeckId;
              w.updatedAt = new Date().toISOString();
            }
          }

          saveLocalStore(store);

          if (unsyncedDecks.length > 0) {
            syncLocalToCloud().catch(() => {});
          }

          const words = store.words[langCode] || [];
          const counts = {};
          for (const w of words) {
            counts[w.deckId] = (counts[w.deckId] || 0) + 1;
          }
          const decksWithCount = store.decks[langCode].map(d => ({
            ...d,
            wordCount: d.deckId === 'all' ? words.length : (counts[d.deckId] || 0)
          }));
          return { decks: decksWithCount };
        }
      } catch (e) {}
    }
    const store = getLocalStore();
    if (!store.deletedDecks) store.deletedDecks = {};
    const deletedDeckSet = new Set(store.deletedDecks[langCode] || []);
    let decks = (store.decks[langCode] || []).filter(d => !deletedDeckSet.has(d.deckId));
    if (decks.length === 0) {
      decks = [
        { deckId: 'inbox', name: 'Inbox', icon: '📥', langCode, order: 0, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'emotions', name: 'Emotions', icon: '❤️', langCode, order: 1, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'verbs', name: 'Verbs', icon: '🏃🏽‍♀️', langCode, order: 2, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'adjectives', name: 'Adjectives', icon: '🔥', langCode, order: 3, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'nouns', name: 'Nouns', icon: '👘', langCode, order: 4, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'colors', name: 'Colors', icon: '🌈', langCode, order: 5, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'fruits', name: 'Fruits', icon: '🍏', langCode, order: 6, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'numbers', name: 'Numbers', icon: '🔢', langCode, order: 7, hidden: false, isDefault: true, createdAt: new Date().toISOString() },
        { deckId: 'all', name: 'All', icon: '📚', langCode, order: 8, hidden: false, isDefault: true, createdAt: new Date().toISOString() }
      ].filter(d => !deletedDeckSet.has(d.deckId));
    }
    store.decks[langCode] = decks;
    saveLocalStore(store);

    const words = store.words[langCode] || [];
    const counts = {};
    for (const w of words) {
      counts[w.deckId] = (counts[w.deckId] || 0) + 1;
    }
    const decksWithCount = decks.map(d => ({
      ...d,
      wordCount: d.deckId === 'all' ? words.length : (counts[d.deckId] || 0)
    }));
    return { decks: decksWithCount };
  },

  async addDeck(langCode, name, icon = '📁') {
    const store = getLocalStore();
    if (!store.decks[langCode]) store.decks[langCode] = [];
    const deckId = generateUuidV4();
    const newDeck = {
      deckId,
      name: name.trim(),
      icon: icon || '📁',
      langCode,
      order: store.decks[langCode].length,
      hidden: false,
      isDefault: false,
      isCustomOffline: true,
      createdAt: new Date().toISOString()
    };
    const pendingKey = `${langCode}::${deckId}`;
    pendingDeckAdds.set(pendingKey, {
      langCode,
      deck: newDeck,
      expiresAt: Date.now() + 15000
    });
    store.decks[langCode].push(newDeck);
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        const cloudRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.decks, {
          method: 'POST',
          body: JSON.stringify({ action: 'add', langCode, name, icon: icon || '📁', deckId })
        });
        if (cloudRes && cloudRes.deck) {
          const syncedDeck = { ...newDeck, ...cloudRes.deck };
          delete syncedDeck.isCustomOffline;
          // Keep a short grace window so an earlier in-flight GET /decks cannot erase this new deck
          pendingDeckAdds.set(pendingKey, {
            langCode,
            deck: syncedDeck,
            expiresAt: Date.now() + 5000
          });
          const currentStore = getLocalStore();
          const existingDecks = currentStore.decks[langCode] || [];
          const hasMatch = existingDecks.some(d => d.deckId === deckId);
          currentStore.decks[langCode] = hasMatch
            ? existingDecks.map(d => d.deckId === deckId ? syncedDeck : d)
            : [...existingDecks, syncedDeck].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          saveLocalStore(currentStore);
          return { ...cloudRes, deck: syncedDeck };
        }
      } catch (e) {
        console.warn('Deck created locally, will sync when online:', e);
      }
    }
    return { deck: newDeck };
  },

  async reorderDecks(langCode, orderList) {
    const store = getLocalStore();
    if (!store.deletedDecks) store.deletedDecks = {};
    const deletedDeckSet = new Set(store.deletedDecks[langCode] || []);
    const safeOrderList = orderList.filter(item => !deletedDeckSet.has(item.deckId));

    const decks = store.decks[langCode] || [];
    for (const item of safeOrderList) {
      const target = decks.find(d => d.deckId === item.deckId);
      if (target) target.order = item.order;
    }
    decks.sort((a, b) => a.order - b.order);
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.decks, {
          method: 'POST',
          body: JSON.stringify({ action: 'reorder', langCode, orderList: safeOrderList })
        });
      } catch (e) {}
    }
    return { message: 'Decks reordered' };
  },

  async toggleHideDeck(langCode, deckId, hide) {
    const store = getLocalStore();
    const decks = store.decks[langCode] || [];
    const target = decks.find(d => d.deckId === deckId);
    if (target) {
      target.hidden = hide;
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.decks, {
          method: 'POST',
          body: JSON.stringify({ action: hide ? 'hide' : 'unhide', langCode, deckId })
        });
      } catch (e) {}
    }
    return { deck: target };
  },

  async updateDeck(langCode, deckId, name, icon) {
    if (deckId.toLowerCase() === 'all') {
      throw new Error('The All deck cannot be edited');
    }
    const store = getLocalStore();
    const decks = store.decks[langCode] || [];
    const target = decks.find(d => d.deckId === deckId);
    if (target) {
      if (name !== undefined) target.name = name.trim();
      if (icon !== undefined) target.icon = icon;
      target.updatedAt = new Date().toISOString();
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        const cloudRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.decks, {
          method: 'POST',
          body: JSON.stringify({
            action: 'update',
            langCode,
            deckId,
            name: name ? name.trim() : target?.name,
            icon: icon !== undefined ? icon : target?.icon
          })
        });
        if (cloudRes && cloudRes.deck) {
          const currentStore = getLocalStore();
          currentStore.decks[langCode] = (currentStore.decks[langCode] || []).map(d => d.deckId === deckId ? cloudRes.deck : d);
          saveLocalStore(currentStore);
          return cloudRes;
        }
      } catch (e) {
        console.warn('Deck updated locally, will sync when online:', e);
      }
    }
    return { deck: target };
  },

  async deleteDeck(langCode, deckId) {
    if (deckId.toLowerCase() === 'all') {
      throw new Error('The All deck cannot be deleted');
    }
    pendingDeckAdds.delete(`${langCode}::${deckId}`);
    const store = getLocalStore();
    if (!store.deletedDecks) store.deletedDecks = {};
    if (!store.deletedDecks[langCode]) store.deletedDecks[langCode] = [];
    if (!store.deletedDecks[langCode].includes(deckId)) {
      store.deletedDecks[langCode].push(deckId);
    }

    const currentDecks = store.decks[langCode] || [];
    store.decks[langCode] = currentDecks.filter(d => d.deckId !== deckId);

    // Reassign words from deleted deck to fallback deck
    const remainingDecks = store.decks[langCode].filter(d => d.deckId.toLowerCase() !== 'all');
    const fallbackDeckId = remainingDecks.length > 0 ? remainingDecks[0].deckId : 'inbox';

    const words = store.words[langCode] || [];
    for (const w of words) {
      if (w.deckId === deckId) {
        w.deckId = fallbackDeckId;
        w.updatedAt = new Date().toISOString();
      }
    }
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.decks) {
      try {
        await fetchWithAuth(`${CONFIG.API_ENDPOINTS.decks}?langCode=${encodeURIComponent(langCode)}&deckId=${encodeURIComponent(deckId)}`, {
          method: 'DELETE'
        });
      } catch (e) {
        console.warn('Failed to delete deck in cloud:', e);
      }
    }
    return { message: 'Deleted' };
  },

  async getWords(langCode, deckId, sort = 'newest') {
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      try {
        const res = await fetchWithAuth(`${CONFIG.API_ENDPOINTS.words}?langCode=${encodeURIComponent(langCode)}&deckId=${encodeURIComponent(deckId)}&sort=${encodeURIComponent(sort)}`, {
          method: 'GET'
        });
        if (res.words) {
          const store = getLocalStore();
          if (!store.deletedWords) store.deletedWords = {};
          if (Array.isArray(res.deletedWords)) {
            store.deletedWords[langCode] = mergeDeletedWords(store.deletedWords[langCode] || [], res.deletedWords);
          }
          const deletedList = store.deletedWords[langCode] || [];

          const cloudWords = filterOutDeletedWords(applyPendingMoves(res.words), deletedList);
          recordCloudDuplicateIds(cloudWords);
          const localList = filterOutDeletedWords(applyPendingMoves(store.words[langCode] || []), deletedList);

          const cloudIds = new Set(cloudWords.map(w => w.wordId));
          const cloudTexts = new Set(cloudWords.map(w => getWordContentKey(w)));

          // Reconcile authoritatively: on a full ('all') fetch, cloud is authoritative for synced words
          // so words deleted/replaced on another device never linger and inflate counts; only retain
          // genuinely unsynced local additions/edits. On a single-deck fetch, retain other decks + unsynced local words.
          let retainedLocal;
          if (deckId === 'all') {
            retainedLocal = localList.filter(w =>
              w && w.studyWord && (isTempWord(w) || w._needsSync) &&
              !cloudIds.has(w.wordId) && !cloudTexts.has(getWordContentKey(w))
            );
            // Also keep local pending edits (_needsSync) for matching wordIds so deduplicateWords picks newer timestamp
            const pendingEdits = localList.filter(w => w && w._needsSync && cloudIds.has(w.wordId));
            retainedLocal = [...retainedLocal, ...pendingEdits];
          } else {
            retainedLocal = localList.filter(w =>
              w && w.studyWord && (w.deckId !== deckId || isTempWord(w) || w._needsSync)
            );
          }

          store.words[langCode] = deduplicateWords([...retainedLocal, ...cloudWords]);
          saveLocalStore(store);

          const unsyncedLocal = localList.filter(w => w && w.studyWord && !cloudIds.has(w.wordId) && !cloudTexts.has(getWordContentKey(w)) && isTempWord(w));
          const hasPendingDeletes = deletedList.some(d => d && d.pendingSync);

          if (unsyncedLocal.length > 0 || hasPendingDeletes) {
            syncLocalToCloud().catch(() => {});
          }
          
          let filtered = store.words[langCode].filter(w => deckId === 'all' || w.deckId === deckId);
          if (sort === 'alpha') {
            filtered.sort((a, b) => (a.studyWord || '').localeCompare(b.studyWord || ''));
          } else if (sort === 'custom') {
            filtered.sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
          } else {
            filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          }
          return { words: filtered };
        }
      } catch (e) {}
    }
    const store = getLocalStore();
    let words = (store.words[langCode] || []).filter(w => deckId === 'all' || w.deckId === deckId);
    words = deduplicateWords(words);

    if (sort === 'alpha') {
      words.sort((a, b) => (a.studyWord || '').localeCompare(b.studyWord || ''));
    } else if (sort === 'custom') {
      words.sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
    } else {
      words.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return { words };
  },

  async addWord(langCode, deckId, baseWord, studyWord, pronunciation = '', readingOverrides = {}) {
    if (langCode) recordLanguageUsage(langCode);
    const baseLang = getI18nBaseLang();
    const finalHira = String(readingOverrides?.hiragana || '').trim();
    const finalRom = String(readingOverrides?.romanisation || '').trim();
    
    // Auto-fill if one is empty
    let finalBase = (baseWord || '').trim();
    let finalStudy = (studyWord || '').trim();

    if (!finalStudy && finalBase) {
      finalStudy = await clientAutoTranslate(finalBase, baseLang, langCode);
    } else if (!finalBase && finalStudy) {
      finalBase = await clientAutoTranslate(finalStudy, langCode, baseLang);
    }

    const wordId = generateUuidV4();

    const store = getLocalStore();
    if (!store.words[langCode]) store.words[langCode] = [];
    // If user is intentionally re-adding a previously deleted word, clear matching tombstones
    const addedContentKey = getWordContentKey({ studyWord: finalStudy, baseWord: finalBase });
    if (store.deletedWords && Array.isArray(store.deletedWords[langCode]) && addedContentKey) {
      store.deletedWords[langCode] = store.deletedWords[langCode].filter(d => getWordContentKey(d) !== addedContentKey);
    }
    if (addedContentKey) {
      for (const [k, info] of pendingWordDeletes.entries()) {
        if (getWordContentKey(info) === addedContentKey) {
          pendingWordDeletes.delete(k);
        }
      }
    }

    // Shift orders of existing words so new word takes top position (order: 0)
    for (const w of store.words[langCode]) {
      if (w.deckId === deckId || deckId === 'all') {
        w.order = (w.order !== undefined ? w.order : 0) + 1;
      }
    }

    const newWord = {
      wordId,
      baseWord: finalBase,
      studyWord: finalStudy,
      pronunciation: (pronunciation || '').trim(),
      ...(finalHira ? { hiragana: finalHira } : {}),
      ...(finalRom ? { romanisation: finalRom } : {}),
      langCode,
      deckId,
      order: 0,
      _isLocalOnly: true,
      _needsSync: true,
      createdAt: new Date().toISOString()
    };
    store.words[langCode].unshift(newWord);
    store.words[langCode] = deduplicateWords(store.words[langCode]);
    saveLocalStore(store);

    // Immediate Direct Cloud Write
    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      try {
        const cloudRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
          method: 'POST',
          body: JSON.stringify({
            action: 'add',
            wordId,
            langCode,
            deckId,
            baseWord: finalBase,
            studyWord: finalStudy,
            pronunciation,
            ...(finalHira ? { hiragana: finalHira } : {}),
            ...(finalRom ? { romanisation: finalRom } : {}),
            baseLang,
            order: 0
          })
        });
        if (cloudRes.word) {
          const freshStore = getLocalStore();
          if (!freshStore.words[langCode]) freshStore.words[langCode] = [];
          const syncedWord = { ...newWord, ...cloudRes.word };
          delete syncedWord._isLocalOnly;
          delete syncedWord._needsSync;
          freshStore.words[langCode] = deduplicateWords(
            freshStore.words[langCode].map(w => w.wordId === wordId ? syncedWord : w)
          );
          saveLocalStore(freshStore);
          return cloudRes;
        }
      } catch (e) {
        console.warn('Word saved locally, will sync when online:', e);
      }
    }
    return { word: newWord };
  },

  async updateWord(langCode, deckId, wordId, baseWord, studyWord, pronunciation = '', readingOverrides = null) {
    const baseLang = getI18nBaseLang();
    let finalBase = (baseWord || '').trim();
    let finalStudy = (studyWord || '').trim();
    let finalPron = (pronunciation || '').trim();
    const hasOverridesArg = readingOverrides && typeof readingOverrides === 'object';

    if (!finalStudy && finalBase) {
      finalStudy = await clientAutoTranslate(finalBase, baseLang, langCode);
    } else if (!finalBase && finalStudy) {
      finalBase = await clientAutoTranslate(finalStudy, langCode, baseLang);
    }

    const store = getLocalStore();
    const words = store.words[langCode] || [];
    const target = words.find(w => w.wordId === wordId);
    const originalCreatedAt = target?.createdAt || new Date().toISOString();
    const finalHira = hasOverridesArg
      ? String(readingOverrides.hiragana || '').trim()
      : String(target?.hiragana || '').trim();
    const finalRom = hasOverridesArg
      ? String(readingOverrides.romanisation || '').trim()
      : String(target?.romanisation || '').trim();

    if (target) {
      target.baseWord = finalBase;
      target.studyWord = finalStudy;
      target.pronunciation = finalPron;
      if (finalHira) target.hiragana = finalHira;
      else delete target.hiragana;
      if (finalRom) target.romanisation = finalRom;
      else delete target.romanisation;
      target.createdAt = originalCreatedAt;
      target.updatedAt = new Date().toISOString();
      target._needsSync = true;
      store.words[langCode] = deduplicateWords(words);
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      try {
        const cloudRes = await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
          method: 'POST',
          body: JSON.stringify({
            action: 'update',
            wordId,
            langCode,
            deckId: target ? target.deckId : deckId,
            baseWord: finalBase,
            studyWord: finalStudy,
            pronunciation: finalPron,
            hiragana: finalHira,
            romanisation: finalRom,
            baseLang,
            createdAt: originalCreatedAt
          })
        });
        if (cloudRes.word && target) {
          const freshStore = getLocalStore();
          const freshTarget = (freshStore.words[langCode] || []).find(w => w.wordId === wordId);
          if (freshTarget) {
            delete freshTarget._needsSync;
            freshTarget.createdAt = originalCreatedAt;
            freshTarget.updatedAt = cloudRes.word.updatedAt || freshTarget.updatedAt;
          }
          cloudRes.word.createdAt = originalCreatedAt;
          saveLocalStore(freshStore);
          return cloudRes;
        }
      } catch (e) {
        console.warn('Word updated locally, will sync when online:', e);
      }
    }
    return { word: target };
  },

  async moveWord(langCode, wordId, fromDeckId, toDeckId) {
    const nowIso = new Date().toISOString();
    pendingWordMoves.set(wordId, {
      toDeckId,
      updatedAt: nowIso,
      expiresAt: Date.now() + 15000
    });

    const store = getLocalStore();
    const words = store.words[langCode] || [];
    const target = words.find(w => w.wordId === wordId);
    let realFromDeckId = fromDeckId;
    if (target) {
      if (target.deckId && target.deckId.toLowerCase() !== 'all') {
        realFromDeckId = target.deckId;
      }
      target.deckId = toDeckId;
      target.updatedAt = nowIso;
      store.words[langCode] = deduplicateWords(words);
      saveLocalStore(store);
    }

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      try {
        const res = await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
          method: 'POST',
          body: JSON.stringify({ action: 'move', langCode, wordId, fromDeckId: realFromDeckId, toDeckId })
        });
        if (res && res.word && target) {
          const freshStore = getLocalStore();
          const freshTarget = (freshStore.words[langCode] || []).find(w => w.wordId === wordId);
          if (freshTarget) {
            freshTarget.updatedAt = res.word.updatedAt || freshTarget.updatedAt;
            saveLocalStore(freshStore);
          }
        }
        // Keep a short grace window after POST succeeds in case an earlier GET is still settling
        if (pendingWordMoves.has(wordId)) {
          pendingWordMoves.get(wordId).expiresAt = Date.now() + 3000;
        }
        // If DynamoDB had hidden duplicate copies of this exact word, remove the stale clones
        // so moving the word out of a deck never leaves a ghost duplicate behind.
        const hiddenDupes = consumeDuplicateCloudIds(wordId);
        for (const dup of hiddenDupes) {
          try {
            await fetchWithAuth(`${CONFIG.API_ENDPOINTS.words}?langCode=${encodeURIComponent(langCode)}&deckId=${encodeURIComponent(dup.deckId || realFromDeckId)}&wordId=${encodeURIComponent(dup.wordId)}`, {
              method: 'DELETE'
            });
          } catch (_) {}
        }
      } catch (e) {
        console.warn('Word moved locally, will sync when online:', e);
      }
    }
    return { word: target };
  },

  async reorderWords(langCode, deckId, orderList) {
    const store = getLocalStore();
    const words = store.words[langCode] || [];
    for (const item of orderList) {
      const target = words.find(w => w.wordId === item.wordId);
      if (target) target.order = item.order;
    }
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      try {
        await fetchWithAuth(CONFIG.API_ENDPOINTS.words, {
          method: 'POST',
          body: JSON.stringify({ action: 'reorder', langCode, deckId, orderList })
        });
      } catch (e) {}
    }
    return { message: 'Words reordered' };
  },

  async deleteWord(langCode, deckId, wordId) {
    const store = getLocalStore();
    if (!store.deletedWords) store.deletedWords = {};
    if (!store.deletedWords[langCode]) store.deletedWords[langCode] = [];

    const existingList = store.words[langCode] || [];
    const targetWord = existingList.find(w => w.wordId === wordId);
    const realDeckId = (targetWord && targetWord.deckId) || deckId;
    const studyWord = targetWord?.studyWord || '';
    const baseWord = targetWord?.baseWord || '';
    const isLocalOnlyWord = isTempWord(targetWord);
    const deletedAt = new Date().toISOString();

    // Include any hidden duplicate cloud wordIds that deduplicateWords() collapsed into this row
    const hiddenDupes = consumeDuplicateCloudIds(wordId);
    const allTargets = [
      { wordId, deckId: realDeckId, isLocalOnly: isLocalOnlyWord },
      ...hiddenDupes.map(d => ({ wordId: d.wordId, deckId: d.deckId || realDeckId, isLocalOnly: false }))
    ];
    const allDeleteIdSet = new Set(allTargets.map(t => t.wordId));

    // Record local tombstones + in-memory pending deletes so concurrent sync/GET cannot resurrect any copy
    const tombstones = [];
    for (const t of allTargets) {
      pendingWordDeletes.set(t.wordId, {
        wordId: t.wordId,
        studyWord,
        baseWord,
        deletedAt,
        expiresAt: Date.now() + 20000
      });
      tombstones.push({
        wordId: t.wordId,
        studyWord,
        baseWord,
        deckId: t.deckId,
        deletedAt,
        isLocalOnly: t.isLocalOnly,
        pendingSync: !t.isLocalOnly
      });
    }

    store.deletedWords[langCode] = mergeDeletedWords(store.deletedWords[langCode], tombstones);
    store.words[langCode] = existingList.filter(w => !allDeleteIdSet.has(w.wordId));
    saveLocalStore(store);

    if (shouldUseCloud() && CONFIG.API_ENDPOINTS.words) {
      for (const t of allTargets) {
        if (t.isLocalOnly) continue;
        try {
          await fetchWithAuth(`${CONFIG.API_ENDPOINTS.words}?langCode=${encodeURIComponent(langCode)}&deckId=${encodeURIComponent(t.deckId)}&wordId=${encodeURIComponent(t.wordId)}`, {
            method: 'DELETE'
          });
          const latestStore = getLocalStore();
          if (latestStore.deletedWords && Array.isArray(latestStore.deletedWords[langCode])) {
            const entry = latestStore.deletedWords[langCode].find(d => d.wordId === t.wordId);
            if (entry) entry.pendingSync = false;
            saveLocalStore(latestStore);
          }
          if (pendingWordDeletes.has(t.wordId)) {
            pendingWordDeletes.get(t.wordId).expiresAt = Date.now() + 3000;
          }
        } catch (e) {
          console.warn('Word deleted locally, will sync deletion when online:', e);
        }
      }
    }
    return { message: 'Word deleted' };
  }
};

export async function copyToClipboard(text) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return false;
  try {
    if (navigator.clipboard && window.isSecureContext && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(cleanText);
      return true;
    }
  } catch (err) {}
  try {
    const textArea = document.createElement('textarea');
    textArea.value = cleanText;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    textArea.style.opacity = '0';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (e) {
    return false;
  }
}

export function showCopiedTooltip(x, y, text = 'Copied!') {
  document.querySelectorAll('.copy-toast-tooltip').forEach(el => el.remove());
  const tooltip = document.createElement('div');
  tooltip.className = 'copy-toast-tooltip';
  tooltip.innerHTML = `<span class="copy-toast-icon">✓</span><span>${text}</span>`;

  const posX = Math.max(50, Math.min(window.innerWidth - 50, x || window.innerWidth / 2));
  const posY = Math.max(40, y || window.innerHeight / 2);

  tooltip.style.left = `${posX}px`;
  tooltip.style.top = `${posY}px`;
  document.body.appendChild(tooltip);

  requestAnimationFrame(() => {
    tooltip.classList.add('is-visible');
  });

  setTimeout(() => {
    tooltip.classList.remove('is-visible');
    setTimeout(() => tooltip.remove(), 250);
  }, 1400);
}
