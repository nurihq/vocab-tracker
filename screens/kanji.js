import { autoTranslateUi, getI18nBaseLang, fetchLiveTranslation } from '../i18n.js?v=20261228_kanji_origin_visual';
import { trackEvent } from '../analytics.js?v=20261228_kanji_origin_visual';
import { navigate, navigateBack } from '../app.js?v=20261228_kanji_origin_visual';
import { escapeHtml } from '../languages.js?v=20261228_kanji_origin_visual';
import { notifyScriptProgressChange, syncScriptsProgress, speakText, shouldExpandKanjiChineseByDefault } from '../api.js?v=20261228_kanji_origin_visual';
import { KANJI_DECKS, KANJI_LIST } from '../scripts/data/kanji-data.js?v=20261228_kanji_origin_visual';
import { KANJI_COLLECTIONS, ALL_KANJI_DECKS, getCollectionForDeckId } from '../scripts/data/kanji-collections.js?v=20261228_kanji_origin_visual';
import { isKokujiChar } from '../components/japanese-word-modal.js?v=20261228_kanji_origin_visual';

const KANJI_LEARNED_KEY = 'kanji-learned';
const KANJI_MOVES_KEY = 'kanji-deck-moves';

const KANJI_BY_CHAR = new Map(KANJI_LIST.map(item => [item.k, item]));
const ALL_KANJI_BY_CHAR = new Map(KANJI_LIST.map(item => [item.k, item]));
const LOADED_COLLECTIONS = { joyo: KANJI_LIST };
const COLLECTION_LOAD_PROMISES = {};

async function loadCollectionKanji(collectionId) {
  if (collectionId === 'joyo') return KANJI_LIST;
  if (collectionId === 'all') {
    const [jin, hyo] = await Promise.all([
      loadCollectionKanji('jinmeiyo'),
      loadCollectionKanji('hyogai')
    ]);
    return [...KANJI_LIST, ...jin, ...hyo];
  }
  if (LOADED_COLLECTIONS[collectionId]) return LOADED_COLLECTIONS[collectionId];
  if (!COLLECTION_LOAD_PROMISES[collectionId]) {
    const loader = collectionId === 'jinmeiyo'
      ? import('../scripts/data/kanji-jinmeiyo-data.js?v=20261228_kanji_origin_visual').then(m => m.JINMEIYO_LIST || [])
      : collectionId === 'hyogai'
        ? import('../scripts/data/kanji-hyogai-data.js?v=20261228_kanji_origin_visual').then(m => m.HYOGAI_LIST || [])
        : Promise.resolve([]);
    COLLECTION_LOAD_PROMISES[collectionId] = loader.then((list) => {
      LOADED_COLLECTIONS[collectionId] = list;
      for (const item of list) {
        if (!ALL_KANJI_BY_CHAR.has(item.k)) {
          ALL_KANJI_BY_CHAR.set(item.k, item);
        }
      }
      return list;
    }).catch((err) => {
      delete COLLECTION_LOAD_PROMISES[collectionId];
      console.error(`Failed to load ${collectionId} kanji collection:`, err);
      return [];
    });
  }
  return COLLECTION_LOAD_PROMISES[collectionId];
}

function getDeckMeta(deckId) {
  if (deckId === 'all' || deckId === 'joyo-all') {
    return { id: 'all', name: 'All 2,136 Jōyō Kanji', icon: '📚', desc: 'Complete Jōyō Kanji collection', collection: 'joyo' };
  }
  if (deckId === 'jinmeiyo-all') {
    return { id: 'jinmeiyo-all', name: 'All 863 Jinmeiyō Kanji', icon: '🌸', desc: 'Complete Jinmeiyō Kanji collection', collection: 'jinmeiyo' };
  }
  if (deckId === 'hyogai-all') {
    return { id: 'hyogai-all', name: 'All 3,974 Hyōgai Kanji', icon: '📜', desc: 'Complete Hyōgai Kanji collection', collection: 'hyogai' };
  }
  return ALL_KANJI_DECKS.find(d => d.id === deckId) || ALL_KANJI_DECKS[0];
}

function isAllCollectionDeck(deckId) {
  return deckId === 'all' || deckId === 'joyo-all' || deckId === 'jinmeiyo-all' || deckId === 'hyogai-all';
}

function buildGroupedDeckOptionsHtml(selectedDeckId, excludeDeckId = null) {
  return KANJI_COLLECTIONS.map(col => {
    const decks = ALL_KANJI_DECKS.filter(d => d.collection === col.id && d.id !== excludeDeckId);
    if (!decks.length) return '';
    return `
      <optgroup label="${escapeHtml(col.name)}">
        ${decks.map(d => `
          <option value="${d.id}" ${d.id === selectedDeckId ? 'selected' : ''}>${d.icon} ${escapeHtml(d.name)}</option>
        `).join('')}
      </optgroup>
    `;
  }).join('');
}

async function ensureKanjiForDeckLoaded(deckId) {
  const colId = getCollectionForDeckId(deckId);
  await loadCollectionKanji(colId);
  // If any character was manually moved into this deck from another unloaded collection, load all collections
  const moves = loadKanjiMoves();
  const hasUnloadedMovedIn = Object.entries(moves).some(([ch, info]) => info?.deckId === deckId && !ALL_KANJI_BY_CHAR.has(ch));
  if (hasUnloadedMovedIn) {
    await loadCollectionKanji('all');
  }
}

// Hiragana -> Romaji converter for Japanese Kanji readings
const HIRA_DIGRAPHS = {
  'きゃ': 'kya', 'きゅ': 'kyu', 'きょ': 'kyo',
  'しゃ': 'sha', 'しゅ': 'shu', 'しょ': 'sho',
  'ちゃ': 'cha', 'ちゅ': 'chu', 'ちょ': 'cho',
  'にゃ': 'nya', 'にゅ': 'nyu', 'にょ': 'nyo',
  'ひゃ': 'hya', 'ひゅ': 'hyu', 'ひょ': 'hyo',
  'みゃ': 'mya', 'みゅ': 'myu', 'みょ': 'myo',
  'りゃ': 'rya', 'りゅ': 'ryu', 'りょ': 'ryo',
  'ぎゃ': 'gya', 'ぎゅ': 'gyu', 'ぎょ': 'gyo',
  'じゃ': 'ja',  'じゅ': 'ju',  'じょ': 'jo',
  'びゃ': 'bya', 'びゅ': 'byu', 'びょ': 'byo',
  'ぴゃ': 'pya', 'ぴゅ': 'pyu', 'ぴょ': 'pyo',
  'ふぁ': 'fa',  'ふぃ': 'fi',  'ふぇ': 'fe', 'ふぉ': 'fo'
};

const HIRA_SINGLE = {
  'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
  'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
  'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
  'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
  'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
  'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
  'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
  'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
  'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
  'わ': 'wa', 'を': 'o', 'ん': 'n',
  'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
  'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
  'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
  'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
  'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
  'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o',
  'ゃ': 'ya', 'ゅ': 'yu', 'ょ': 'yo', 'ー': '-'
};

export function hiraganaToRomaji(str) {
  const clean = String(str || '').replace(/\./g, '').replace(/-/g, '');
  let out = '';
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (ch === 'っ' && i + 1 < clean.length) {
      const next = HIRA_DIGRAPHS[clean.slice(i + 1, i + 3)] || HIRA_SINGLE[clean[i + 1]] || '';
      if (next) out += next[0];
      i++;
      continue;
    }
    const two = clean.slice(i, i + 2);
    if (HIRA_DIGRAPHS[two]) {
      out += HIRA_DIGRAPHS[two];
      i += 2;
      continue;
    }
    out += HIRA_SINGLE[ch] || ch;
    i++;
  }
  return out;
}

function stripKanaVoicing(str) {
  return String(str || '').normalize('NFD').replace(/[\u3099\u309A]/g, '').normalize('NFC');
}

function formatKanaWithRomaji(kana) {
  const clean = String(kana || '').replace(/[.-]/g, '').trim();
  if (!clean) return '';
  const rom = hiraganaToRomaji(clean);
  return rom ? `<strong>${escapeHtml(clean)}</strong> (${escapeHtml(rom)})` : `<strong>${escapeHtml(clean)}</strong>`;
}

const ORIGIN_MEANING_STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'or', 'and',
  'be', 'as', 'from', 'into', 'up', 'out', 'off', 'one', 'ones', 'becoming', 'make',
  'get', 'do', 'go', 'radical', 'kanji', 'character', 'small', 'big', 'large', 'old',
  'new', 'good', 'bad', 'level', 'play', 'thing', 'things', 'person', 'place', 'state'
]);

function findSharedOriginMeaning(itemMeanings, phoneticMeanings) {
  const toWords = (arr) => {
    const out = new Map();
    for (const raw of (arr || [])) {
      const words = String(raw || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/);
      for (const w of words) {
        if (w.length >= 4 && !ORIGIN_MEANING_STOPWORDS.has(w) && !out.has(w)) {
          out.set(w, w);
        }
      }
    }
    return out;
  };
  const a = toWords(itemMeanings);
  const b = toWords(phoneticMeanings);
  for (const word of a.keys()) {
    if (b.has(word)) return word;
  }
  return '';
}

export function buildKanjiOriginContext(item, kanjiMap = ALL_KANJI_BY_CHAR) {
  const rawOrigin = String(item?.o || '').trim();

  // 1. Two-part Category + Sound compound (3,724 kanji across Joyo/Jinmeiyo/Hyogai)
  const phonoMatch = rawOrigin.match(/^Phono-semantic compound:\s*([^\s(]+)\s*\(([^)]+)\)\s*gives the meaning,\s*while\s+([^\s,.;()]+)\s+gives the historical sound\.?$/i);
  if (phonoMatch) {
    const [, meaningChar, meaningGloss, phoneticChar] = phonoMatch;
    const pItem = (phoneticChar !== item?.k) ? (kanjiMap?.get(phoneticChar) || null) : null;
    const pMeaning = pItem?.m?.[0] ? pItem.m[0].toLowerCase() : '';
    const sharedMeaning = pItem ? findSharedOriginMeaning(item?.m, pItem.m) : '';
    const isDualRole = Boolean(sharedMeaning);

    const myOns = (item?.on || []).map(x => String(x || '').replace(/[.-]/g, '').trim()).filter(Boolean);
    const pOns = (pItem?.on || []).map(x => String(x || '').replace(/[.-]/g, '').trim()).filter(Boolean);
    const primaryKun = (item?.kun?.[0] || '').replace(/[.-]/g, '').trim();

    let soundChipLine = '';
    let soundRelation = '';
    const exactOn = myOns.find(o => pOns.includes(o));
    if (exactOn) {
      soundChipLine = formatKanaWithRomaji(exactOn);
      soundRelation = `the On'yomi sound ${formatKanaWithRomaji(exactOn)}`;
    } else {
      let voicedMyOn = '';
      let voicedPOn = '';
      for (const o of myOns) {
        const stripped = stripKanaVoicing(o);
        const hit = pOns.find(po => stripKanaVoicing(po) === stripped);
        if (hit) {
          voicedMyOn = o;
          voicedPOn = hit;
          break;
        }
      }
      if (voicedMyOn && voicedPOn) {
        soundChipLine = `${escapeHtml(voicedPOn)} → ${formatKanaWithRomaji(voicedMyOn)}`;
        soundRelation = `its Chinese-origin sound (${formatKanaWithRomaji(voicedPOn)} → ${formatKanaWithRomaji(voicedMyOn)}, differing only in voicing)`;
      } else if (pOns.length > 0 && myOns.length > 0) {
        soundChipLine = `${escapeHtml(pOns[0])} → ${escapeHtml(myOns[0])}`;
        soundRelation = `its Old Chinese sound (which shifted over time from ${formatKanaWithRomaji(pOns[0])} to ${formatKanaWithRomaji(myOns[0])})`;
      } else if (myOns.length > 0) {
        soundChipLine = `→ ${formatKanaWithRomaji(myOns[0])}`;
        soundRelation = `its Old Chinese sound (now On'yomi ${formatKanaWithRomaji(myOns[0])})`;
      } else {
        soundRelation = 'its Old Chinese pronunciation';
      }
    }

    const catPartText = `<strong>${escapeHtml(meaningChar)}</strong> (${escapeHtml(meaningGloss)})`;
    const soundPartText = pMeaning
      ? `<strong>${escapeHtml(phoneticChar)}</strong> (${escapeHtml(pMeaning)})`
      : `<strong>${escapeHtml(phoneticChar)}</strong>`;

    const takeaway1 = isDualRole
      ? `<strong>How it works:</strong> ${catPartText} sets the category, while ${soundPartText} gives both the "${escapeHtml(sharedMeaning)}" meaning and ${soundRelation}.`
      : `<strong>How it works:</strong> ${catPartText} sets the category; ${soundPartText} is there for ${soundRelation}, not its meaning.`;

    const takeaway2 = primaryKun
      ? `<strong>Why it doesn't sound like ${escapeHtml(primaryKun)}:</strong> Native Japanese ${formatKanaWithRomaji(primaryKun)} is a separate spoken word — the sound part only explains the Chinese-origin On'yomi.`
      : '';

    const rightRoleLabel = isDualRole ? 'Meaning & Sound' : 'Sound Only';

    const breakdownHtml = `
      <div class="kanji-origin-equation" aria-label="Kanji component breakdown">
        <div class="kanji-origin-part is-meaning">
          <span class="kanji-origin-part-role">Category</span>
          <div class="kanji-origin-part-main">
            <span class="kanji-origin-part-glyph">${escapeHtml(meaningChar)}</span>
            <div class="kanji-origin-part-meta">
              <span class="kanji-origin-part-gloss">${escapeHtml(meaningGloss)}</span>
              <span class="kanji-origin-part-reading">radical clue</span>
            </div>
          </div>
        </div>
        <span class="kanji-origin-plus" aria-hidden="true">+</span>
        <div class="kanji-origin-part is-sound">
          <span class="kanji-origin-part-role">${rightRoleLabel}</span>
          <div class="kanji-origin-part-main">
            <span class="kanji-origin-part-glyph">${escapeHtml(phoneticChar)}</span>
            <div class="kanji-origin-part-meta">
              <span class="kanji-origin-part-gloss">${escapeHtml(pMeaning || 'phonetic part')}</span>
              ${soundChipLine ? `<span class="kanji-origin-part-reading">${soundChipLine}</span>` : ''}
            </div>
          </div>
        </div>
      </div>
      <ul class="kanji-origin-takeaways">
        <li>${takeaway1}</li>
        ${takeaway2 ? `<li>${takeaway2}</li>` : ''}
      </ul>
    `;

    return {
      badge: isDualRole ? 'Category + Meaning & Sound' : 'Category + Sound',
      badgeTitle: isDualRole
        ? 'The radical sets the category, while the other part supplies both meaning and Chinese-origin sound'
        : 'The radical sets the category, while the other part hints at the Chinese-origin On\'yomi sound',
      bodyHtml: breakdownHtml
    };
  }

  // 2. Picture Origin (Pictograph: ... or Pictograph of ...)
  const pictoMatch = rawOrigin.match(/^Pictograph(?::\s*|\s+of\s+)(.+)$/i);
  if (pictoMatch) {
    const cleaned = pictoMatch[1].trim();
    const sentence = cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : cleaned;
    return {
      badge: 'Picture Origin',
      badgeTitle: 'Evolved from a drawing of a physical object',
      bodyHtml: `<p class="kanji-origin-text">${escapeHtml(sentence)}</p>`
    };
  }

  // 3. Combined Idea (Ideograph: ... or Compound ideograph: ...)
  const ideoMatch = rawOrigin.match(/^(?:Compound\s+)?Ideograph(?:\s*\/\s*phono-semantic compound)?(?::\s*|\s+of\s+)(.+)$/i);
  if (ideoMatch) {
    const cleaned = ideoMatch[1].trim();
    const sentence = cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : cleaned;
    return {
      badge: 'Combined Idea',
      badgeTitle: 'Built by combining simpler shapes or meanings',
      bodyHtml: `<p class="kanji-origin-text">${escapeHtml(sentence)}</p>`
    };
  }

  // 4. Japan-coined Kokuji
  if (/^Japan-coined kanji/i.test(rawOrigin)) {
    return {
      badge: 'Japan-Coined',
      badgeTitle: 'Created in Japan (kokuji) rather than borrowed from China',
      bodyHtml: `<p class="kanji-origin-text">${escapeHtml(rawOrigin)}</p>`
    };
  }

  // 5. Fallback
  return {
    badge: '',
    badgeTitle: '',
    bodyHtml: `<p class="kanji-origin-text">${escapeHtml(rawOrigin)}</p>`
  };
}

function loadKanjiLearned() {
  try {
    const raw = localStorage.getItem(KANJI_LEARNED_KEY);
    return raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) {
    return {};
  }
}

function saveKanjiLearned(map) {
  const now = new Date().toISOString();
  try {
    localStorage.setItem(KANJI_LEARNED_KEY, JSON.stringify(map));
    localStorage.setItem(`${KANJI_LEARNED_KEY}-updatedAt`, now);
  } catch (e) {}
  notifyScriptProgressChange(KANJI_LEARNED_KEY, map, now);
}

function loadKanjiMoves() {
  try {
    const raw = localStorage.getItem(KANJI_MOVES_KEY);
    return raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) {
    return {};
  }
}

function saveKanjiMove(kanjiChar, toDeckId) {
  const moves = loadKanjiMoves();
  moves[kanjiChar] = { deckId: toDeckId, updatedAt: new Date().toISOString() };
  try {
    localStorage.setItem(KANJI_MOVES_KEY, JSON.stringify(moves));
  } catch (e) {}
  notifyScriptProgressChange(KANJI_MOVES_KEY, moves);
}

function getEffectiveDeckId(item, movesMap) {
  const moved = movesMap[item.k]?.deckId;
  return moved || item.d;
}

function getKanjiForDeck(deckId) {
  const moves = loadKanjiMoves();
  if (deckId === 'all' || deckId === 'joyo-all') return [...KANJI_LIST];
  if (deckId === 'jinmeiyo-all') return [...(LOADED_COLLECTIONS.jinmeiyo || [])];
  if (deckId === 'hyogai-all') return [...(LOADED_COLLECTIONS.hyogai || [])];
  const pool = Array.from(ALL_KANJI_BY_CHAR.values());
  return pool.filter(item => getEffectiveDeckId(item, moves) === deckId);
}

const SMALL_SPEAKER_SVG = `
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none; flex-shrink: 0;">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
  </svg>
`;

const TIER_LABELS = {
  3: 'Most common reading',
  2: 'Common reading',
  1: 'Less common / literary reading'
};

function getReadingTier(tierStr, index) {
  if (tierStr && index < tierStr.length) {
    const val = Number(tierStr[index]);
    if (val === 3 || val === 2 || val === 1) return val;
  }
  return index === 0 ? 2 : 1;
}

function getPreferredReadingInfo(item) {
  if (!item) return { raw: '', display: '', clean: '', romaji: '', type: 'on' };
  const kuns = item.kun || [];
  const ons = item.on || [];
  const preferOn = item.pt === 'o' || (item.pt !== 'k' && kuns.length === 0);

  const pickBest = (list, tierStr) => {
    if (!list.length) return '';
    // Avoid leading/trailing hyphen affix as top spoken form if a non-affix tier 2/3 reading exists
    const first = list[0];
    if (!first.startsWith('-') && !first.endsWith('-')) return first;
    const better = list.find((r, idx) => !r.startsWith('-') && !r.endsWith('-') && getReadingTier(tierStr, idx) >= 2);
    return better || first;
  };

  let raw = '';
  let type = preferOn ? 'on' : 'kun';
  if (preferOn) {
    raw = pickBest(ons, item.or) || pickBest(kuns, item.kr);
    if (!ons.length && kuns.length) type = 'kun';
  } else {
    raw = pickBest(kuns, item.kr) || pickBest(ons, item.or);
    if (!kuns.length && ons.length) type = 'on';
  }

  const display = raw ? raw.replace(/\./g, '·') : item.k;
  const clean = raw ? raw.replace(/\./g, '').replace(/-/g, '') : item.k;
  const romaji = raw ? hiraganaToRomaji(raw) : '';
  return { raw, display, clean, romaji, type };
}

function dedupeReadingEntries(readings = [], tierStr = '') {
  const bySpeak = new Map();
  readings.forEach((r, idx) => {
    const speak = r.replace(/\./g, '').replace(/-/g, '');
    if (!speak) return;
    const tier = getReadingTier(tierStr, idx);
    const isAffix = r.startsWith('-') || r.endsWith('-');
    const existing = bySpeak.get(speak);
    if (!existing) {
      bySpeak.set(speak, {
        raw: r,
        display: r.replace(/\./g, '·'),
        speak,
        rom: hiraganaToRomaji(r),
        tier,
        isAffix
      });
    } else {
      if (tier > existing.tier) existing.tier = tier;
      // Prefer a non-affix display form if the earlier entry was hyphenated
      if (existing.isAffix && !isAffix) {
        existing.raw = r;
        existing.display = r.replace(/\./g, '·');
        existing.isAffix = false;
      }
    }
  });
  return Array.from(bySpeak.values());
}

const READING_GLOSS_I18N_KEY = 'kanji_reading_gloss_i18n_v1';
let readingGlossesCache = null;
let chineseMeaningsCache = null;
let readingGlossesPromise = null;
let extendedGlossesCache = null;
let extendedChineseCache = null;
let extendedGlossesPromise = null;
let readingGlossI18nCache = null;
const ancientShardCache = new Map();
const ancientGlyphCache = new Map();

function getCachedChineseMeaning(ch) {
  if (!ch) return null;
  if (chineseMeaningsCache && chineseMeaningsCache[ch]) return chineseMeaningsCache[ch];
  if (extendedChineseCache && extendedChineseCache[ch]) return extendedChineseCache[ch];
  return null;
}

async function fetchAncientGlyphStages(hlChar) {
  if (!hlChar) return null;
  if (ancientGlyphCache.has(hlChar)) return ancientGlyphCache.get(hlChar);
  const bucket = hlChar.codePointAt(0) % 512;
  let shardPromise = ancientShardCache.get(bucket);
  if (!shardPromise) {
    const url = `https://cdn.jsdelivr.net/gh/luoke-ai/hanzi-life@main/data/g/${bucket}.json`;
    shardPromise = fetch(url)
      .then(r => (r.ok ? r.json() : {}))
      .catch(() => ({}));
    ancientShardCache.set(bucket, shardPromise);
  }
  const shard = await shardPromise;
  const rec = shard && shard[hlChar] ? shard[hlChar] : null;
  const stages = rec ? {
    o: rec.o || null,
    b: rec.b || null,
    s: rec.s || null,
    l: rec.l || null
  } : null;
  ancientGlyphCache.set(hlChar, stages);
  return stages;
}

function renderAncientSvg(pathD, label) {
  return `
    <svg class="kanji-ancient-svg" viewBox="0 0 1000 1000" role="img" aria-label="${escapeHtml(label)}">
      <path d="${pathD}" fill="currentColor" />
    </svg>
  `;
}

function buildEvolutionStripHtml(stages, itemChar, tradChar) {
  if (!stages) return '';
  const steps = [];
  if (stages.o) steps.push({ key: 'o', label: 'Oracle', era: '~1200 BCE', d: stages.o });
  if (stages.b) steps.push({ key: 'b', label: 'Bronze', era: '~1000 BCE', d: stages.b });
  if (stages.s) steps.push({ key: 's', label: 'Seal', era: '~220 BCE', d: stages.s });
  if (steps.length === 0) return '';

  const ancientHtml = steps.map((st) => `
    <div class="kanji-evo-step" title="${st.label} Script (${st.era})">
      <div class="kanji-evo-glyph">${renderAncientSvg(st.d, `${itemChar} in ${st.label} script`)}</div>
      <span class="kanji-evo-label">${st.label}</span>
    </div>
  `).join('<span class="kanji-evo-arrow" aria-hidden="true">→</span>');

  const tradStep = (tradChar && tradChar !== itemChar) ? `
    <span class="kanji-evo-arrow" aria-hidden="true">→</span>
    <div class="kanji-evo-step" title="Traditional Chinese (${tradChar})">
      <div class="kanji-evo-glyph kanji-evo-glyph-text" lang="zh-Hant">${escapeHtml(tradChar)}</div>
      <span class="kanji-evo-label">Trad.</span>
    </div>
  ` : '';

  return `
    <div class="kanji-evolution-strip" aria-label="Historical script evolution">
      ${ancientHtml}
      ${tradStep}
      <span class="kanji-evo-arrow" aria-hidden="true">→</span>
      <div class="kanji-evo-step is-current" title="Modern Japanese (${itemChar})">
        <div class="kanji-evo-glyph kanji-evo-glyph-text">${escapeHtml(itemChar)}</div>
        <span class="kanji-evo-label">Modern</span>
      </div>
    </div>
  `;
}

async function loadKanjiReadingGlosses(forChar = '') {
  const needsExtended = Boolean(forChar && !KANJI_BY_CHAR.has(forChar));
  if (needsExtended) {
    if (extendedGlossesCache && extendedChineseCache) {
      return { glosses: extendedGlossesCache, chinese: extendedChineseCache };
    }
    if (!extendedGlossesPromise) {
      extendedGlossesPromise = import('../scripts/data/kanji-extended-glosses.js?v=20261228_kanji_origin_visual')
        .then((mod) => {
          extendedGlossesCache = mod.EXTENDED_KANJI_READING_GLOSSES || {};
          extendedChineseCache = mod.EXTENDED_KANJI_CHINESE_MEANINGS || {};
          return { glosses: extendedGlossesCache, chinese: extendedChineseCache };
        })
        .catch(() => {
          extendedGlossesPromise = null;
          return { glosses: {}, chinese: {} };
        });
    }
    return extendedGlossesPromise;
  }

  if (readingGlossesCache && chineseMeaningsCache) {
    return { glosses: readingGlossesCache, chinese: chineseMeaningsCache };
  }
  if (!readingGlossesPromise) {
    readingGlossesPromise = import('../scripts/data/kanji-reading-glosses.js?v=20261228_kanji_origin_visual')
      .then((mod) => {
        readingGlossesCache = mod.KANJI_READING_GLOSSES || {};
        chineseMeaningsCache = mod.KANJI_CHINESE_MEANINGS || {};
        return { glosses: readingGlossesCache, chinese: chineseMeaningsCache };
      })
      .catch(() => {
        readingGlossesPromise = null;
        return { glosses: {}, chinese: {} };
      });
  }
  return readingGlossesPromise;
}

function getReadingGlossI18nCache() {
  if (readingGlossI18nCache) return readingGlossI18nCache;
  try {
    readingGlossI18nCache = JSON.parse(localStorage.getItem(READING_GLOSS_I18N_KEY) || '{}');
  } catch (e) {
    readingGlossI18nCache = {};
  }
  return readingGlossI18nCache;
}

function saveReadingGlossI18nCache() {
  try {
    const cache = getReadingGlossI18nCache();
    const keys = Object.keys(cache);
    if (keys.length > 600) {
      keys.slice(0, keys.length - 500).forEach(k => delete cache[k]);
    }
    localStorage.setItem(READING_GLOSS_I18N_KEY, JSON.stringify(cache));
  } catch (e) {}
}

function getReadingRawGlossEn(kanjiItem, speak, kind, glossMapOverride = null) {
  if (kind !== 'kun') return '';
  const ch = kanjiItem ? kanjiItem.k : '';
  const entry = (glossMapOverride && ch ? glossMapOverride[ch] : null)
    || (readingGlossesCache && ch ? readingGlossesCache[ch] : null)
    || (extendedGlossesCache && ch ? extendedGlossesCache[ch] : null);
  const bucket = entry ? (entry.k || entry) : null;
  if (bucket && typeof bucket[speak] === 'string') return bucket[speak];
  if (kanjiItem && Array.isArray(kanjiItem.m) && kanjiItem.m.length > 0) {
    return kanjiItem.m.join(', ');
  }
  return '';
}

function getLocalizedReadingTooltip(enGloss) {
  if (!enGloss) return '';
  const baseLang = (getI18nBaseLang() || 'en').toLowerCase().split('-')[0];
  if (baseLang === 'en') return enGloss;
  const cache = getReadingGlossI18nCache();
  return cache[`${baseLang}:${enGloss}`] || enGloss;
}

function formatReadingsHtml(readings = [], tierStr = '', options = {}) {
  const { showAll = false, kind = 'kun', item = null } = options;
  if (!readings || readings.length === 0) return '<span class="kanji-reading-empty">—</span>';

  const entries = dedupeReadingEntries(readings, tierStr);

  let visible = entries;
  let hiddenCount = 0;
  if (!showAll && entries.length > 5) {
    // Always show all Tier 3 and Tier 2 readings (up to 6), plus up to 1 Tier 1 if room
    const prominent = entries.filter(e => e.tier >= 2);
    const limit = Math.max(4, Math.min(6, prominent.length + 1));
    visible = entries.slice(0, limit);
    hiddenCount = entries.length - visible.length;
  }

  const chipsHtml = visible.map(entry => {
    const enGloss = getReadingRawGlossEn(item, entry.speak, kind);
    const tooltip = getLocalizedReadingTooltip(enGloss);
    return `
      <div role="button"
           tabindex="0"
           class="kanji-reading-chip is-tier-${entry.tier}"
           data-speak-reading="${escapeHtml(entry.speak)}"
           data-reading-kind="${kind}"
           ${tooltip ? `title="${escapeHtml(tooltip)}"` : ''}
           aria-label="Listen to ${escapeHtml(entry.display)}, ${escapeHtml(entry.rom)}${tooltip ? ` — ${escapeHtml(tooltip)}` : ''}">
        ${SMALL_SPEAKER_SVG}
        <span class="kanji-reading-kana">${escapeHtml(entry.display)}</span>
        <span class="kanji-reading-rom">(${escapeHtml(entry.rom)})</span>
      </div>
    `;
  }).join('');

  const moreBtn = hiddenCount > 0
    ? `<button type="button" class="kanji-reading-more-btn" data-expand-readings="${kind}">+${hiddenCount} more</button>`
    : '';

  return chipsHtml + moreBtn;
}

function formatReadingsInline(readings = []) {
  if (!readings || readings.length === 0) return '';
  return dedupeReadingEntries(readings).slice(0, 3).map(e => `${e.display} (${e.rom})`).join(' · ');
}

function getPreferredSpeechText(item) {
  return getPreferredReadingInfo(item).clean || item.k;
}

// Shared Big Kanji Modal
function openKanjiDetailModal(item, options = {}) {
  if (!item) return;
  document.querySelectorAll('.kanji-detail-overlay').forEach(el => el.remove());

  const {
    currentDeckId = item.d,
    originRoute = (window.location.pathname || '/scripts/japanese/kanji').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/scripts/japanese/kanji',
    originSearchQuery = '',
    onStateChange = () => {}
  } = options;

  let learnedMap = loadKanjiLearned();
  let movesMap = loadKanjiMoves();
  let isLearned = Boolean(learnedMap[item.k]);
  let activeDeckId = getEffectiveDeckId(item, movesMap);
  let modalStrokePaths = kanjiStrokeCache.get(item.k) || [];
  const initialZhPair = getCachedChineseMeaning(item.k);
  const initialHlKey = initialZhPair ? initialZhPair[4] : null;
  let ancientStages = initialHlKey && ancientGlyphCache.has(initialHlKey) ? ancientGlyphCache.get(initialHlKey) : null;
  let isClosed = false;
  let openKunHelp = false;
  let openOnHelp = false;
  let openChineseMeaning = shouldExpandKanjiChineseByDefault();
  let expandKun = false;
  let expandOn = false;

  const speakerSvg = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
    </svg>
  `;

  function renderGlyphInner(paths) {
    if (paths && paths.length > 0) {
      return `
        <svg class="kanji-modal-glyph-svg" viewBox="0 0 109 109" aria-hidden="true">
          ${paths.map(d => `
            <path d="${d}" fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" />
          `).join('')}
        </svg>
        <span class="kanji-modal-glyph-copy-text" aria-label="${escapeHtml(item.k)}">${item.k}</span>
      `;
    }
    return `<span class="kanji-modal-glyph">${item.k}</span>`;
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay kanji-detail-overlay is-active';

  function renderModalContent() {
    const deckMeta = getDeckMeta(activeDeckId);
    const preferred = getPreferredReadingInfo(item);
    const speechText = preferred.clean || item.k;
    const preferredTypeLabel = preferred.type === 'kun' ? "Kun'yomi" : "On'yomi";

    const renderHelpExample = (exArr, labelText, colorClass) => {
      if (!exArr || !exArr[0]) return '';
      const [exWord, exReading, exGloss] = exArr;
      const exRom = hiraganaToRomaji(exReading || '');
      const coloredWord = Array.from(exWord).map(ch =>
        ch === item.k ? `<span class="${colorClass}">${escapeHtml(ch)}</span>` : escapeHtml(ch)
      ).join('');
      return `
        <div class="kanji-help-example-row">
          <span class="kanji-help-example-label">${labelText}:</span>
          <div role="button"
               tabindex="0"
               class="kanji-help-example-btn"
               data-speak-reading="${escapeHtml(exReading || exWord)}"
               data-reading-kind="example"
               title="Listen to ${escapeHtml(exWord)} (${escapeHtml(exRom)})">
            ${SMALL_SPEAKER_SVG}
            <strong class="kanji-help-example-word">${coloredWord}</strong>
            <span class="kanji-help-example-meta">${escapeHtml(exReading)}${exRom ? ` (${escapeHtml(exRom)})` : ''}</span>
          </div>
          ${exGloss ? `<span class="kanji-help-example-gloss">— ${escapeHtml(exGloss)}</span>` : ''}
        </div>
      `;
    };

    const kunExHtml = item.ke
      ? renderHelpExample(item.ke, `Example with ${item.k}`, 'jp-kanji-kun')
      : (item.kun && item.kun.length > 0
          ? `<div class="kanji-help-example-row"><span class="kanji-help-example-gloss"><strong>${escapeHtml(item.k)}</strong> rarely uses its Kun'yomi in everyday vocabulary — its On'yomi is much more common.</span></div>`
          : `<div class="kanji-help-example-row"><span class="kanji-help-example-gloss"><strong>${escapeHtml(item.k)}</strong> has no Kun'yomi — it is only read with its Chinese-origin On'yomi.</span></div>`);

    const onExHtml = item.oe
      ? renderHelpExample(item.oe, `Example with ${item.k}`, 'jp-kanji-on')
      : (item.on && item.on.length > 0
          ? `<div class="kanji-help-example-row"><span class="kanji-help-example-gloss"><strong>${escapeHtml(item.k)}</strong> rarely uses its On'yomi in everyday vocabulary — its Kun'yomi is much more common.</span></div>`
          : `<div class="kanji-help-example-row"><span class="kanji-help-example-gloss"><strong>${escapeHtml(item.k)}</strong> has no On'yomi — it is only read with its native Japanese Kun'yomi.</span></div>`);

    const jukuExHtml = item.je
      ? renderHelpExample(item.je, 'Special compound (jukujikun)', 'jp-kanji-kun')
      : '';

    const isKokuji = isKokujiChar(item.k);
    const kunDescHtml = isKokuji
      ? `The existing Japanese pronunciation and meaning for this Japan-coined kanji (kokuji).<br>Usually used when it stands alone or has hiragana endings.`
      : `The existing Japanese pronunciation and meaning, mapped to a kanji with the same meaning.<br>Usually used when it stands alone or has hiragana endings.`;

    const onDescHtml = isKokuji
      ? `This kanji is a kokuji (coined in Japan rather than borrowed from China).<br>Any On'yomi listed was assigned later in Japan by analogy with similar characters for use in multi-kanji compound words.`
      : `The historical Middle Chinese pronunciation and meaning.<br>Most often used in multi-kanji compound words.`;

    const chevronSvg = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"/>
      </svg>
    `;

    overlay.innerHTML = `
      <div class="modal-box kanji-detail-box" role="dialog" aria-modal="true">
        <button type="button" class="khmer-zoom-close-btn" id="kanji-modal-close-btn" aria-label="Close">✕</button>

        <div class="kanji-modal-hero">
          <div class="kanji-modal-glyph-wrap ${isLearned ? 'is-learned' : ''}" id="kanji-modal-glyph-wrap" title="${isLearned ? 'Learned' : 'Needs Practice'}">
            ${renderGlyphInner(modalStrokePaths)}
          </div>

          <div class="kanji-modal-hero-info">
            <div class="kanji-modal-meaning-group">
              <span class="kanji-modal-meaning-caption">Japanese Meaning</span>
              <h2 class="kanji-modal-meaning">${escapeHtml(item.m.join(', '))}</h2>
            </div>
            <div class="kanji-modal-hero-bottom">
              <div class="kanji-modal-meta-row">
                <span class="badge">${item.s} ${item.s === 1 ? 'stroke' : 'strokes'}</span>
                <button type="button"
                        class="tile-action-btn kanji-modal-sound-btn"
                        id="kanji-modal-sound-btn"
                        title="Most common reading (${preferredTypeLabel}): ${escapeHtml(preferred.display)}${preferred.romaji ? ` (${escapeHtml(preferred.romaji)})` : ''}"
                        aria-label="Play most common reading">
                  ${speakerSvg}
                </button>
              </div>
              <label class="kanji-learned-toggle ${isLearned ? 'is-learned' : ''}" for="kanji-modal-toggle-learned" title="${isLearned ? 'Unmark as learned' : 'Mark as learned'}">
                <input type="checkbox" id="kanji-modal-toggle-learned" class="kanji-learned-checkbox" ${isLearned ? 'checked' : ''} />
                <span class="kanji-learned-box" aria-hidden="true">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </span>
                <span class="kanji-learned-label">Learned</span>
              </label>
            </div>
          </div>
        </div>

        <div class="kanji-modal-readings">
          <div class="kanji-readings-legend" aria-label="Reading prevalence color key">
            <span class="kanji-legend-item"><span class="kanji-legend-dot is-tier-3"></span>Most common</span>
            <span class="kanji-legend-item"><span class="kanji-legend-dot is-tier-2"></span>Common</span>
            <span class="kanji-legend-item"><span class="kanji-legend-dot is-tier-1"></span>Rare</span>
          </div>
          <div class="kanji-reading-tile ${openKunHelp ? 'is-expanded' : ''}">
            <div class="kanji-reading-row kanji-reading-tile-header"
                 role="button"
                 tabindex="0"
                 data-reading-help="kun"
                 aria-expanded="${openKunHelp ? 'true' : 'false'}"
                 aria-label="Toggle Kun'yomi explanation">
              <div class="kanji-reading-label-wrap">
                <span class="kanji-reading-label jp-kanji-kun">Kun'yomi</span>
              </div>
              <div class="kanji-reading-list">${formatReadingsHtml(item.kun, item.kr, { showAll: expandKun, kind: 'kun', item })}</div>
              <span class="kanji-reading-chevron" aria-hidden="true">${chevronSvg}</span>
            </div>
            ${openKunHelp ? `
              <div class="kanji-reading-tile-body" role="note">
                <div class="kanji-reading-help-header">
                  <strong><span class="jp-kanji-kun">●</span> Kun'yomi (訓読み) — ${isKokuji ? 'Native Japanese word (Kokuji)' : 'Native Japanese word'}</strong>
                </div>
                <p>${kunDescHtml}</p>
                ${kunExHtml}
                ${jukuExHtml}
              </div>
            ` : ''}
          </div>

          <div class="kanji-reading-tile ${openOnHelp ? 'is-expanded' : ''}">
            <div class="kanji-reading-row kanji-reading-tile-header"
                 role="button"
                 tabindex="0"
                 data-reading-help="on"
                 aria-expanded="${openOnHelp ? 'true' : 'false'}"
                 aria-label="Toggle On'yomi explanation">
              <div class="kanji-reading-label-wrap">
                <span class="kanji-reading-label jp-kanji-on">On'yomi</span>
              </div>
              <div class="kanji-reading-list">${formatReadingsHtml(item.on, item.or, { showAll: expandOn, kind: 'on', item })}</div>
              <span class="kanji-reading-chevron" aria-hidden="true">${chevronSvg}</span>
            </div>
            ${openOnHelp ? `
              <div class="kanji-reading-tile-body" role="note">
                <div class="kanji-reading-help-header">
                  <strong><span class="jp-kanji-on">●</span> On'yomi (音読み) — Chinese-origin</strong>
                </div>
                <p>${onDescHtml}</p>
                ${onExHtml}
                ${jukuExHtml}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="kanji-reading-tile kanji-modal-chinese ${openChineseMeaning ? 'is-expanded' : ''}">
          <div class="kanji-chinese-tile-header"
               role="button"
               tabindex="0"
               id="kanji-chinese-toggle"
               aria-expanded="${openChineseMeaning ? 'true' : 'false'}"
               aria-label="Toggle Chinese Meaning">
            <span class="kanji-origin-title kanji-chinese-tile-title">🇨🇳 Chinese Meaning</span>
            <span class="kanji-reading-chevron" aria-hidden="true">${chevronSvg}</span>
          </div>
          ${openChineseMeaning ? `
            <div class="kanji-reading-tile-body kanji-chinese-tile-body">
              ${isKokuji ? `
                <p class="kanji-origin-text kanji-chinese-kokuji-note">None — coined in Japan (<span class="jp-kanji-kokuji">kokuji</span>).</p>
              ` : (() => {
                const pair = getCachedChineseMeaning(item.k);
                const oldText = pair && pair[0] ? getLocalizedReadingTooltip(pair[0]) : '…';
                const modText = pair && pair[1] ? getLocalizedReadingTooltip(pair[1]) : '…';
                const oldChar = (pair && pair[2]) || item.k;
                const modChar = (pair && pair[3]) || item.k;
                const oldestStage = ancientStages
                  ? (ancientStages.o ? { d: ancientStages.o, title: 'Oracle Bone Script (~1200 BCE)' }
                    : ancientStages.b ? { d: ancientStages.b, title: 'Bronze Script (~1000 BCE)' }
                    : ancientStages.s ? { d: ancientStages.s, title: 'Small Seal Script (~220 BCE)' }
                    : null)
                  : null;
                return `
                  <div class="kanji-chinese-rows">
                    <div class="kanji-chinese-row">
                      <span class="kanji-chinese-label">Old Chinese</span>
                      <span class="kanji-chinese-glyph ${oldestStage ? 'is-ancient-svg' : ''}"
                            lang="zh-Hant"
                            data-zh-char="old"
                            title="${escapeHtml(oldestStage ? `${oldestStage.title} (${oldChar})` : `Traditional Chinese (${oldChar})`)}">
                        ${oldestStage ? renderAncientSvg(oldestStage.d, `${oldChar} in ${oldestStage.title}`) : escapeHtml(oldChar)}
                      </span>
                      <span class="kanji-chinese-val" data-zh-slot="old">${escapeHtml(oldText)}</span>
                    </div>
                    <div class="kanji-chinese-row">
                      <span class="kanji-chinese-label">Modern Chinese</span>
                      <span class="kanji-chinese-glyph" lang="zh-Hans" data-zh-char="modern" title="Modern Chinese (${escapeHtml(modChar)})">${escapeHtml(modChar)}</span>
                      <span class="kanji-chinese-val" data-zh-slot="modern">${escapeHtml(modText)}</span>
                    </div>
                  </div>
                `;
              })()}
            </div>
          ` : ''}
        </div>

        <div class="kanji-modal-origin">
          ${(() => {
            const originCtx = buildKanjiOriginContext(item, ALL_KANJI_BY_CHAR);
            return `
              <div class="kanji-origin-header">
                <div class="kanji-origin-title">📜 Origin & Structure</div>
                ${originCtx.badge ? `<span class="kanji-origin-type-badge" title="${escapeHtml(originCtx.badgeTitle)}">${escapeHtml(originCtx.badge)}</span>` : ''}
              </div>
              ${originCtx.bodyHtml}
            `;
          })()}
          <div id="kanji-evolution-slot">${buildEvolutionStripHtml(ancientStages, item.k, getCachedChineseMeaning(item.k)?.[2])}</div>
          ${item.rad && item.rad.length > 0 ? `
            <div class="kanji-radicals-row">
              <span class="kanji-radicals-label">Radicals</span>
              ${item.rad.map(r => `<span class="kanji-radical-chip">${escapeHtml(r)}</span>`).join('')}
            </div>
          ` : ''}
        </div>

        <div class="kanji-modal-footer">
          <button type="button" class="btn btn-secondary kanji-practice-cta" id="kanji-modal-practice-btn">
            ✍️ Practice Strokes
          </button>

          <div class="kanji-modal-deck-control">
            <label for="kanji-modal-deck-select" class="kanji-move-label">Change Deck</label>
            <select id="kanji-modal-deck-select" class="move-select kanji-deck-select">
              ${buildGroupedDeckOptionsHtml(activeDeckId)}
            </select>
          </div>
        </div>
      </div>
    `;

    const closeModal = () => {
      isClosed = true;
      window.removeEventListener('keydown', onEsc);
      overlay.remove();
    };

    overlay.querySelector('#kanji-modal-close-btn')?.addEventListener('click', closeModal);

    const playAudio = (btn) => {
      trackEvent('speak_kanji', { kanji: item.k });
      speakText(speechText, 'ja', btn);
    };
    overlay.querySelector('#kanji-modal-sound-btn')?.addEventListener('click', (e) => playAudio(e.currentTarget));

    overlay.querySelectorAll('[data-speak-reading]').forEach(btn => {
      const triggerSpeak = () => {
        const readingText = btn.getAttribute('data-speak-reading');
        const kind = btn.getAttribute('data-reading-kind') || '';
        if (readingText) {
          trackEvent('speak_kanji_reading', { kanji: item.k, kind, reading: readingText });
          speakText(readingText, 'ja', btn);
        }
      };
      btn.addEventListener('click', (e) => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        e.stopPropagation();
        triggerSpeak();
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerSpeak();
        }
      });
    });

    overlay.querySelectorAll('[data-reading-help]').forEach(row => {
      const toggleHelp = () => {
        const kind = row.getAttribute('data-reading-help');
        if (kind === 'kun') openKunHelp = !openKunHelp;
        if (kind === 'on') openOnHelp = !openOnHelp;
        renderModalContent();
        refreshReadingTooltips();
      };
      row.addEventListener('click', (e) => {
        if (e.target.closest('.kanji-reading-chip, .kanji-reading-more-btn')) return;
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        e.stopPropagation();
        toggleHelp();
      });
      row.addEventListener('keydown', (e) => {
        if (e.target !== row) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleHelp();
        }
      });
    });

    const chineseToggle = overlay.querySelector('#kanji-chinese-toggle');
    if (chineseToggle) {
      const toggleChinese = () => {
        openChineseMeaning = !openChineseMeaning;
        renderModalContent();
        refreshReadingTooltips();
      };
      chineseToggle.addEventListener('click', (e) => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        e.stopPropagation();
        toggleChinese();
      });
      chineseToggle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleChinese();
        }
      });
    }

    overlay.querySelectorAll('[data-expand-readings]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const kind = btn.getAttribute('data-expand-readings');
        if (kind === 'kun') expandKun = true;
        if (kind === 'on') expandOn = true;
        renderModalContent();
        refreshReadingTooltips();
      });
    });

    overlay.querySelector('#kanji-modal-toggle-learned')?.addEventListener('change', (e) => {
      learnedMap = loadKanjiLearned();
      isLearned = Boolean(e.target.checked);
      if (isLearned) {
        learnedMap[item.k] = true;
      } else {
        delete learnedMap[item.k];
      }
      saveKanjiLearned(learnedMap);
      trackEvent('toggle_kanji_learned', { kanji: item.k, learned: isLearned });
      onStateChange();
      renderModalContent();
    });

    overlay.querySelector('#kanji-modal-deck-select')?.addEventListener('change', (e) => {
      const nextDeckId = e.target.value;
      if (!nextDeckId || nextDeckId === activeDeckId) return;
      saveKanjiMove(item.k, nextDeckId);
      activeDeckId = nextDeckId;
      trackEvent('move_kanji_deck', { kanji: item.k, toDeckId: nextDeckId });
      onStateChange();
    });

    overlay.querySelector('#kanji-modal-practice-btn')?.addEventListener('click', () => {
      const targetDeck = currentDeckId || activeDeckId;
      try {
        sessionStorage.setItem('kanji_modal_return_state', JSON.stringify({
          route: originRoute,
          kanji: item.k,
          deckId: targetDeck,
          searchQuery: originSearchQuery || '',
          timestamp: Date.now()
        }));
        sessionStorage.setItem('kanji_sub_return_route', originRoute);
      } catch (e) {}
      closeModal();
      navigate(`/scripts/japanese/kanji/${targetDeck}/practice?char=${encodeURIComponent(item.k)}`);
    });
  }

  const onEsc = (e) => {
    if (e.key === 'Escape') {
      isClosed = true;
      window.removeEventListener('keydown', onEsc);
      overlay.remove();
    }
  };
  window.addEventListener('keydown', onEsc);

  let pointerDownOnOverlay = false;
  overlay.addEventListener('pointerdown', (e) => { pointerDownOnOverlay = (e.target === overlay); });
  overlay.addEventListener('click', (e) => {
    if (pointerDownOnOverlay && e.target === overlay) {
      isClosed = true;
      window.removeEventListener('keydown', onEsc);
      overlay.remove();
    }
    pointerDownOnOverlay = false;
  });

  async function refreshReadingTooltips() {
    const { glosses, chinese } = await loadKanjiReadingGlosses(item.k);
    if (isClosed) return;

    const chips = Array.from(overlay.querySelectorAll('.kanji-reading-chip[data-reading-kind="kun"]'));
    const zhOldEl = overlay.querySelector('[data-zh-slot="old"]');
    const zhModEl = overlay.querySelector('[data-zh-slot="modern"]');
    const zhPair = !isKokujiChar(item.k) && chinese ? chinese[item.k] : null;

    const baseLang = (getI18nBaseLang() || 'en').toLowerCase().split('-')[0];
    const cache = getReadingGlossI18nCache();
    const pendingTexts = new Set();

    chips.forEach((chip) => {
      const speak = chip.getAttribute('data-speak-reading') || '';
      const kind = chip.getAttribute('data-reading-kind') || 'kun';
      const enGloss = getReadingRawGlossEn(item, speak, kind, glosses);
      if (!enGloss) return;
      const localized = getLocalizedReadingTooltip(enGloss);
      chip.setAttribute('title', localized);
      if (baseLang !== 'en' && !cache[`${baseLang}:${enGloss}`]) {
        pendingTexts.add(enGloss);
      }
    });

    if (zhPair) {
      const zhOldCharEl = overlay.querySelector('[data-zh-char="old"]');
      const zhModCharEl = overlay.querySelector('[data-zh-char="modern"]');
      if (zhOldCharEl && zhPair[2] && !ancientStages) zhOldCharEl.textContent = zhPair[2];
      if (zhModCharEl && zhPair[3]) {
        zhModCharEl.textContent = zhPair[3];
        zhModCharEl.setAttribute('title', `Modern Chinese (${zhPair[3]})`);
      }
      if (zhOldEl && zhPair[0]) {
        zhOldEl.textContent = getLocalizedReadingTooltip(zhPair[0]);
        if (baseLang !== 'en' && !cache[`${baseLang}:${zhPair[0]}`]) pendingTexts.add(zhPair[0]);
      }
      if (zhModEl && zhPair[1]) {
        zhModEl.textContent = getLocalizedReadingTooltip(zhPair[1]);
        if (baseLang !== 'en' && !cache[`${baseLang}:${zhPair[1]}`]) pendingTexts.add(zhPair[1]);
      }

      // Lazy-load ancient Oracle Bone / Bronze / Seal SVG paths from hanzi-life CDN
      const hlKey = zhPair[4];
      if (hlKey && !ancientStages) {
        fetchAncientGlyphStages(hlKey).then((stages) => {
          if (isClosed || !stages) return;
          ancientStages = stages;
          const oldest = stages.o ? { d: stages.o, title: 'Oracle Bone Script (~1200 BCE)' }
            : stages.b ? { d: stages.b, title: 'Bronze Script (~1000 BCE)' }
            : stages.s ? { d: stages.s, title: 'Small Seal Script (~220 BCE)' }
            : null;
          const curOldCharEl = overlay.querySelector('[data-zh-char="old"]');
          if (curOldCharEl && oldest) {
            curOldCharEl.classList.add('is-ancient-svg');
            curOldCharEl.setAttribute('title', `${oldest.title} (${zhPair[2] || item.k})`);
            curOldCharEl.innerHTML = renderAncientSvg(oldest.d, `${zhPair[2] || item.k} in ${oldest.title}`);
          }
          const evoSlot = overlay.querySelector('#kanji-evolution-slot');
          if (evoSlot) {
            evoSlot.innerHTML = buildEvolutionStripHtml(stages, item.k, zhPair[2]);
          }
        }).catch(() => {});
      }
    }

    if (baseLang !== 'en' && pendingTexts.size > 0) {
      const list = Array.from(pendingTexts);
      try {
        const joined = list.join('\n');
        const translated = await fetchLiveTranslation(joined, baseLang);
        if (isClosed || !translated) return;
        const lines = translated.split('\n').map(s => s.trim());
        if (lines.length === list.length) {
          list.forEach((enText, idx) => {
            if (lines[idx]) cache[`${baseLang}:${enText}`] = lines[idx];
          });
        } else {
          // Fallback: translate individually if line count changed
          await Promise.all(list.map(async (enText) => {
            const tr = await fetchLiveTranslation(enText, baseLang);
            if (tr) cache[`${baseLang}:${enText}`] = tr.trim();
          }));
        }
        saveReadingGlossI18nCache();
        if (isClosed) return;
        overlay.querySelectorAll('.kanji-reading-chip[data-reading-kind="kun"]').forEach((chip) => {
          const speak = chip.getAttribute('data-speak-reading') || '';
          const kind = chip.getAttribute('data-reading-kind') || 'kun';
          const enGloss = getReadingRawGlossEn(item, speak, kind, glosses);
          if (enGloss) chip.setAttribute('title', getLocalizedReadingTooltip(enGloss));
        });
        if (zhPair) {
          const curOldEl = overlay.querySelector('[data-zh-slot="old"]');
          const curModEl = overlay.querySelector('[data-zh-slot="modern"]');
          if (curOldEl && zhPair[0]) curOldEl.textContent = getLocalizedReadingTooltip(zhPair[0]);
          if (curModEl && zhPair[1]) curModEl.textContent = getLocalizedReadingTooltip(zhPair[1]);
        }
      } catch (e) {}
    }
  }

  renderModalContent();
  document.body.appendChild(overlay);
  refreshReadingTooltips();

  if (modalStrokePaths.length === 0) {
    fetchKanjiVgStrokes(item.k).then((paths) => {
      if (isClosed || !paths || paths.length === 0) return;
      modalStrokePaths = paths;
      const wrap = overlay.querySelector('#kanji-modal-glyph-wrap');
      if (wrap) wrap.innerHTML = renderGlyphInner(paths);
    }).catch(() => {});
  }
}

// ============================================================================
// 1. `/scripts/japanese/kanji` — Kanji Collections Hub (Jōyō, Jinmeiyō, Hyōgai)
// ============================================================================

const COLLECTION_CARDS_META = {
  joyo: {
    glyph: '常',
    tag: 'Official Everyday Kanji',
    longDesc: 'The 2,136 kanji taught across Japanese elementary and secondary school — required for newspapers, books, and daily literacy.'
  },
  jinmeiyo: {
    glyph: '名',
    tag: 'Names, Nature & Literature',
    longDesc: '863 additional official kanji used in given names, traditional foods, plants, animals, and everyday vocabulary like 苺 (strawberry) and 葡萄 (grape).'
  },
  hyogai: {
    glyph: '外',
    tag: 'Extended Dictionary & JIS',
    longDesc: '3,974 extended kanji outside the official lists — covering common foods, idioms, and classic vocabulary like 鮭 (salmon), 鮪 (tuna), 嘘 (lie), and 薔薇 (rose).'
  }
};

export function renderKanjiHubScreen(container) {
  const mountToken = Symbol('kanji-hub');
  container.__mountToken = mountToken;
  let searchQuery = '';
  let isSearchingExtended = false;
  let unknownNoticeChar = null;
  let hubReturnRoute = null;
  let hubSourceWord = null;

  try {
    let parsed = window.__activeKanjiHighlight || null;
    if (!parsed) {
      const raw = sessionStorage.getItem('kanji_deck_highlight');
      if (raw) parsed = JSON.parse(raw);
    }
    if (parsed && !parsed.deckId && parsed.char && (Date.now() - (parsed.timestamp || 0) < 15000)) {
      unknownNoticeChar = parsed.char;
      hubReturnRoute = parsed.returnRoute || null;
      hubSourceWord = parsed.sourceWord || null;
      window.__activeKanjiHighlight = null;
      sessionStorage.removeItem('kanji_deck_highlight');
    }
  } catch (e) {}

  const totalKanjiCount = KANJI_COLLECTIONS.reduce((sum, c) => sum + c.count, 0);
  const totalDeckCount = ALL_KANJI_DECKS.length;

  function ensureExtendedForSearch() {
    if (LOADED_COLLECTIONS.jinmeiyo && LOADED_COLLECTIONS.hyogai) return;
    if (isSearchingExtended) return;
    isSearchingExtended = true;
    loadCollectionKanji('all').then(() => {
      isSearchingExtended = false;
      if (container.__mountToken === mountToken) render();
    });
  }

  function render() {
    if (container.__mountToken !== mountToken) return;
    const learnedMap = loadKanjiLearned();
    const totalLearnedAll = Object.values(learnedMap).filter(Boolean).length;

    const colLearnedCounts = {};
    for (const col of KANJI_COLLECTIONS) {
      const list = LOADED_COLLECTIONS[col.id];
      if (list) {
        let cnt = 0;
        for (const item of list) {
          if (learnedMap[item.k]) cnt++;
        }
        colLearnedCounts[col.id] = cnt;
      } else {
        colLearnedCounts[col.id] = null;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    let searchMatches = [];
    if (q) {
      ensureExtendedForSearch();
      const orderedPool = [
        ...KANJI_LIST,
        ...(LOADED_COLLECTIONS.jinmeiyo || []),
        ...(LOADED_COLLECTIONS.hyogai || [])
      ];
      searchMatches = orderedPool.filter(item => {
        if (item.k.includes(q)) return true;
        if (item.m.some(m => m.toLowerCase().includes(q))) return true;
        const allReadings = [...item.kun, ...item.on];
        return allReadings.some(r => r.includes(q) || hiraganaToRomaji(r).includes(q));
      }).slice(0, 60);
    }

    container.innerHTML = `
      <div class="scripts-hub-container">
        <div class="screen-header">
          <div class="screen-title-group">
            <div class="screen-lang-tag">🇯🇵 Japanese · 漢字</div>
            <h1 class="screen-title">Japanese Kanji</h1>
            <p class="screen-subtitle">${totalLearnedAll} / ${totalKanjiCount.toLocaleString()} learned · ${KANJI_COLLECTIONS.length} collections · ${totalDeckCount} decks</p>
          </div>
        </div>

        ${unknownNoticeChar ? `
          <div class="khmer-locator-banner jp-locator-banner" id="kanji-hub-locator-banner" style="margin-bottom: 1rem;">
            <span class="khmer-locator-pulse-dot" aria-hidden="true"></span>
            <span class="khmer-locator-text">
              <strong>${escapeHtml(unknownNoticeChar)}</strong> was not found in the ${totalKanjiCount.toLocaleString()} Kanji decks.
            </span>
            ${hubReturnRoute ? `
              <button type="button" class="khmer-locator-sub-btn" id="kanji-hub-locator-back-btn">
                ← Back${hubSourceWord ? ` to ${escapeHtml(hubSourceWord)}` : ''}
              </button>
            ` : ''}
            <button type="button" class="khmer-locator-dismiss-btn" id="kanji-hub-locator-dismiss-btn" aria-label="Dismiss">✕</button>
          </div>
        ` : ''}

        <div class="word-list-toolbar" style="margin-bottom: 1.25rem;">
          <div class="word-search-wrapper" style="width: 100%; max-width: 520px;">
            <input type="text" id="kanji-global-search" class="word-search-input"
                   placeholder="Search all ${totalKanjiCount.toLocaleString()} kanji (e.g. 鳥, 苺, 鮭, bird, salmon)..."
                   value="${escapeHtml(searchQuery)}" autocomplete="off" />
          </div>
        </div>

        ${q ? `
          <div style="margin-bottom: 1.75rem;">
            <h3 style="font-size: 0.95rem; margin-bottom: 0.75rem; color: var(--text-secondary);">
              Search Results (${searchMatches.length}${searchMatches.length === 60 ? '+' : ''})${isSearchingExtended ? ' · loading extended kanji…' : ''}
            </h3>
            <div class="kanji-grid">
              ${searchMatches.map(item => `
                <div role="button" tabindex="0" class="kanji-card ${learnedMap[item.k] ? 'is-learned' : ''}" data-kanji="${item.k}">
                  <span class="kanji-card-glyph">${item.k}</span>
                  <span class="kanji-card-meaning">${escapeHtml(item.m[0] || '')}</span>
                  <span class="kanji-card-reading">${escapeHtml(getPreferredReadingInfo(item).display)}</span>
                </div>
              `).join('')}
            </div>
            ${searchMatches.length === 0 && !isSearchingExtended ? `<p style="color: var(--text-muted);">No matching kanji found.</p>` : ''}
          </div>
        ` : ''}

        <div class="scripts-cards-grid" id="kanji-collections-grid">
          ${KANJI_COLLECTIONS.map(col => {
            const ui = COLLECTION_CARDS_META[col.id] || { glyph: col.icon, tag: col.name, longDesc: col.desc };
            const learned = colLearnedCounts[col.id];
            const progressText = learned !== null
              ? `${learned} / ${col.count.toLocaleString()} learned · ${col.deckIds.length} decks`
              : `${col.count.toLocaleString()} characters · ${col.deckIds.length} decks`;
            return `
              <a href="/scripts/japanese/kanji/${col.id}" class="script-hub-card" data-kanji-collection="${col.id}">
                <div class="script-hub-card-top">
                  <div class="script-hub-glyph" aria-hidden="true">${ui.glyph}</div>
                  <div class="script-hub-meta">
                    <div class="script-hub-lang-tag">
                      <span>${escapeHtml(ui.tag)}</span>
                    </div>
                    <h2 class="script-hub-title">${escapeHtml(col.name)}</h2>
                    <div class="script-hub-native">${escapeHtml(col.jpName)} · ${col.count.toLocaleString()} characters</div>
                  </div>
                </div>

                <p class="script-hub-desc">${escapeHtml(ui.longDesc)}</p>

                <div class="script-hub-footer">
                  <div class="script-hub-progress-info">
                    <span>${progressText}</span>
                  </div>
                  <span class="script-hub-cta">Explore →</span>
                </div>
              </a>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const searchInput = container.querySelector('#kanji-global-search');
    container.querySelector('#kanji-hub-locator-back-btn')?.addEventListener('click', () => {
      const target = hubReturnRoute;
      unknownNoticeChar = null;
      hubReturnRoute = null;
      if (target) navigateBack(target);
    });
    container.querySelector('#kanji-hub-locator-dismiss-btn')?.addEventListener('click', () => {
      unknownNoticeChar = null;
      hubReturnRoute = null;
      container.querySelector('#kanji-hub-locator-banner')?.remove();
    });
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextInput = container.querySelector('#kanji-global-search');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    container.querySelectorAll('.kanji-card[data-kanji]').forEach(btn => {
      const openCard = () => {
        const ch = btn.getAttribute('data-kanji');
        const item = ALL_KANJI_BY_CHAR.get(ch);
        if (item) {
          openKanjiDetailModal(item, {
            currentDeckId: getEffectiveDeckId(item, loadKanjiMoves()),
            originRoute: '/scripts/japanese/kanji',
            originSearchQuery: searchQuery,
            onStateChange: render
          });
        }
      };
      btn.addEventListener('click', () => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        openCard();
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCard();
        }
      });
    });

    autoTranslateUi(container);
  }

  const onSync = () => render();
  window.addEventListener('vocab-scripts-synced', onSync);
  syncScriptsProgress().then(changed => { if (changed) render(); }).catch(() => {});

  let modalToReopen = null;
  try {
    const rawModalReturn = sessionStorage.getItem('kanji_modal_return_state');
    if (rawModalReturn) {
      const parsed = JSON.parse(rawModalReturn);
      if (parsed && parsed.route === '/scripts/japanese/kanji' && parsed.kanji) {
        sessionStorage.removeItem('kanji_modal_return_state');
        if (parsed.searchQuery) searchQuery = parsed.searchQuery;
        modalToReopen = parsed;
      }
    }
  } catch (e) {}

  render();

  if (modalToReopen) {
    const openReopenModal = () => {
      if (container.__mountToken !== mountToken) return;
      const reopenItem = ALL_KANJI_BY_CHAR.get(modalToReopen.kanji);
      if (reopenItem) {
        openKanjiDetailModal(reopenItem, {
          currentDeckId: modalToReopen.deckId || getEffectiveDeckId(reopenItem, loadKanjiMoves()),
          originRoute: '/scripts/japanese/kanji',
          originSearchQuery: searchQuery,
          onStateChange: render
        });
      }
    };
    if (ALL_KANJI_BY_CHAR.has(modalToReopen.kanji)) {
      openReopenModal();
    } else {
      loadCollectionKanji('all').then(() => {
        render();
        openReopenModal();
      });
    }
  }
}

// ============================================================================
// 1B. `/scripts/japanese/kanji/:collectionId` — Kanji Collection Decks Hub
// ============================================================================

export function renderKanjiCollectionScreen(container, collectionId = 'joyo') {
  const mountToken = Symbol(`kanji-collection-${collectionId}`);
  container.__mountToken = mountToken;
  const colMeta = KANJI_COLLECTIONS.find(c => c.id === collectionId) || KANJI_COLLECTIONS[0];
  const colDecks = ALL_KANJI_DECKS.filter(d => d.collection === colMeta.id);
  const collectionRoute = `/scripts/japanese/kanji/${colMeta.id}`;
  let searchQuery = '';

  function render() {
    if (container.__mountToken !== mountToken) return;
    const colList = LOADED_COLLECTIONS[colMeta.id];
    if (!colList) {
      container.innerHTML = `
        <div class="screen-header">
          <div class="screen-title-group">
            <div class="screen-lang-tag">🇯🇵 Japanese · ${escapeHtml(colMeta.jpName)}</div>
            <h1 class="screen-title">${escapeHtml(colMeta.name)}</h1>
            <p class="screen-subtitle">Loading ${colMeta.count.toLocaleString()} kanji…</p>
          </div>
        </div>
      `;
      return;
    }

    const learnedMap = loadKanjiLearned();
    const movesMap = loadKanjiMoves();

    const deckCounts = {};
    const deckLearned = {};
    for (const d of colDecks) {
      deckCounts[d.id] = 0;
      deckLearned[d.id] = 0;
    }

    let totalLearned = 0;
    for (const item of colList) {
      const dId = getEffectiveDeckId(item, movesMap);
      if (deckCounts[dId] !== undefined) deckCounts[dId]++;
      if (learnedMap[item.k]) {
        totalLearned++;
        if (deckLearned[dId] !== undefined) deckLearned[dId]++;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    const searchMatches = q
      ? colList.filter(item => {
          if (item.k.includes(q)) return true;
          if (item.m.some(m => m.toLowerCase().includes(q))) return true;
          const allReadings = [...item.kun, ...item.on];
          return allReadings.some(r => r.includes(q) || hiraganaToRomaji(r).includes(q));
        }).slice(0, 60)
      : [];

    container.innerHTML = `
      <div class="screen-header">
        <div class="screen-title-group">
          <div class="screen-lang-tag">🇯🇵 Japanese · ${escapeHtml(colMeta.jpName)}</div>
          <h1 class="screen-title">${colMeta.count.toLocaleString()} ${escapeHtml(colMeta.name)}</h1>
          <p class="screen-subtitle">${totalLearned} / ${colList.length.toLocaleString()} learned · ${colDecks.length} study decks</p>
        </div>
        <div class="screen-actions">
          <a href="/scripts/japanese/kanji/${colMeta.allDeckId}/study" class="btn btn-primary">🃏 Study All (Flippy)</a>
        </div>
      </div>

      <div class="word-list-toolbar" style="margin-bottom: 1.25rem;">
        <div class="word-search-wrapper" style="width: 100%; max-width: 480px;">
          <input type="text" id="kanji-collection-search" class="word-search-input"
                 placeholder="Search ${colList.length.toLocaleString()} ${escapeHtml(colMeta.name)}..."
                 value="${escapeHtml(searchQuery)}" autocomplete="off" />
        </div>
      </div>

      ${q ? `
        <div style="margin-bottom: 1.5rem;">
          <h3 style="font-size: 0.95rem; margin-bottom: 0.75rem; color: var(--text-secondary);">
            Search Results (${searchMatches.length}${searchMatches.length === 60 ? '+' : ''})
          </h3>
          <div class="kanji-grid">
            ${searchMatches.map(item => `
              <div role="button" tabindex="0" class="kanji-card ${learnedMap[item.k] ? 'is-learned' : ''}" data-kanji="${item.k}">
                <span class="kanji-card-glyph">${item.k}</span>
                <span class="kanji-card-meaning">${escapeHtml(item.m[0] || '')}</span>
                <span class="kanji-card-reading">${escapeHtml(getPreferredReadingInfo(item).display)}</span>
              </div>
            `).join('')}
          </div>
          ${searchMatches.length === 0 ? `<p style="color: var(--text-muted);">No matching kanji found.</p>` : ''}
        </div>
      ` : ''}

      <div class="tiles-grid" id="kanji-decks-grid">
        ${colDecks.map(d => {
          const count = deckCounts[d.id] || 0;
          const learned = deckLearned[d.id] || 0;
          return `
            <a href="/scripts/japanese/kanji/${d.id}" class="tile" data-kanji-deck="${d.id}">
              <div class="tile-top">
                <span class="tile-flag">${d.icon}</span>
                <span class="tile-badge">${learned}/${count} learned</span>
              </div>
              <div class="tile-bottom">
                <div class="tile-title">${escapeHtml(d.name)}</div>
                <div class="tile-subtitle">${escapeHtml(d.desc)}</div>
              </div>
            </a>
          `;
        }).join('')}
        <a href="/scripts/japanese/kanji/${colMeta.allDeckId}" class="tile" data-kanji-deck="${colMeta.allDeckId}">
          <div class="tile-top">
            <span class="tile-flag">📚</span>
            <span class="tile-badge">${totalLearned}/${colList.length.toLocaleString()} learned</span>
          </div>
          <div class="tile-bottom">
            <div class="tile-title">All ${escapeHtml(colMeta.name)}</div>
            <div class="tile-subtitle">Browse all ${colList.length.toLocaleString()} ${escapeHtml(colMeta.name.toLowerCase())}</div>
          </div>
        </a>
      </div>
    `;

    const searchInput = container.querySelector('#kanji-collection-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextInput = container.querySelector('#kanji-collection-search');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    container.querySelectorAll('.kanji-card[data-kanji]').forEach(btn => {
      const openCard = () => {
        const ch = btn.getAttribute('data-kanji');
        const item = ALL_KANJI_BY_CHAR.get(ch);
        if (item) {
          openKanjiDetailModal(item, {
            currentDeckId: getEffectiveDeckId(item, loadKanjiMoves()),
            originRoute: collectionRoute,
            originSearchQuery: searchQuery,
            onStateChange: render
          });
        }
      };
      btn.addEventListener('click', () => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        openCard();
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCard();
        }
      });
    });

    autoTranslateUi(container);
  }

  const onSync = () => render();
  window.addEventListener('vocab-scripts-synced', onSync);
  syncScriptsProgress().then(changed => { if (changed) render(); }).catch(() => {});

  let modalToReopen = null;
  try {
    const rawModalReturn = sessionStorage.getItem('kanji_modal_return_state');
    if (rawModalReturn) {
      const parsed = JSON.parse(rawModalReturn);
      if (parsed && parsed.route === collectionRoute && parsed.kanji) {
        sessionStorage.removeItem('kanji_modal_return_state');
        if (parsed.searchQuery) searchQuery = parsed.searchQuery;
        modalToReopen = parsed;
      }
    }
  } catch (e) {}

  const finishMount = () => {
    if (container.__mountToken !== mountToken) return;
    render();
    if (modalToReopen) {
      const reopenItem = ALL_KANJI_BY_CHAR.get(modalToReopen.kanji);
      if (reopenItem) {
        openKanjiDetailModal(reopenItem, {
          currentDeckId: modalToReopen.deckId || getEffectiveDeckId(reopenItem, loadKanjiMoves()),
          originRoute: collectionRoute,
          originSearchQuery: searchQuery,
          onStateChange: render
        });
      }
    }
  };

  if (LOADED_COLLECTIONS[colMeta.id]) {
    finishMount();
  } else {
    render();
    loadCollectionKanji(colMeta.id).then(finishMount);
  }
}

// ============================================================================
// 2. `/scripts/japanese/kanji/:deckId` — Kanji Deck Grid + Modal
// ============================================================================

export function renderKanjiDeckScreen(container, deckId = 'grade1') {
  const mountToken = Symbol('kanji-deck');
  container.__mountToken = mountToken;
  const deckMeta = getDeckMeta(deckId);
  const colMeta = KANJI_COLLECTIONS.find(c => c.id === getCollectionForDeckId(deckMeta.id)) || KANJI_COLLECTIONS[0];
  let isDeckLoaded = Boolean(LOADED_COLLECTIONS[colMeta.id]);

  let filterText = '';
  let highlightedKanji = null;
  let locatedKanjiOutline = null;
  let locatorReturnRoute = null;
  let locatorSourceWord = null;
  let highlightTimer = null;
  let isHighlightFlashActive = false;

  try {
    let parsed = window.__activeKanjiHighlight || null;
    if (!parsed) {
      const raw = sessionStorage.getItem('kanji_deck_highlight');
      if (raw) parsed = JSON.parse(raw);
    }
    if (parsed && parsed.char && (Date.now() - (parsed.timestamp || 0) < 15000)) {
      highlightedKanji = parsed.char;
      locatedKanjiOutline = parsed.char;
      locatorReturnRoute = parsed.returnRoute || null;
      locatorSourceWord = parsed.sourceWord || null;
      window.__activeKanjiHighlight = null;
      sessionStorage.removeItem('kanji_deck_highlight');
    } else if (parsed && (Date.now() - (parsed.timestamp || 0) >= 15000)) {
      window.__activeKanjiHighlight = null;
      sessionStorage.removeItem('kanji_deck_highlight');
    }
  } catch (e) {}

  function clearKanjiHighlight(removeBanner = false) {
    if (highlightTimer) {
      clearTimeout(highlightTimer);
      highlightTimer = null;
    }
    highlightedKanji = null;
    isHighlightFlashActive = false;
    window.__activeKanjiHighlight = null;
    try { sessionStorage.removeItem('kanji_deck_highlight'); } catch (e) {}
    container.querySelector('.kanji-grid')?.classList.remove('has-active-kanji-locator');
    container.querySelectorAll('.is-kanji-locator-highlight').forEach(el => {
      el.classList.remove('is-kanji-locator-highlight');
    });
    if (removeBanner) {
      locatedKanjiOutline = null;
      locatorReturnRoute = null;
      locatorSourceWord = null;
      container.querySelectorAll('.is-kanji-located-outline').forEach(el => {
        el.classList.remove('is-kanji-located-outline');
      });
      const banner = container.querySelector('#kanji-locator-banner');
      if (banner) {
        banner.classList.add('is-fading-out');
        setTimeout(() => banner.remove(), 300);
      }
    }
  }

  function startKanjiHighlightTimer() {
    if (highlightTimer) clearTimeout(highlightTimer);
    if (!highlightedKanji) return;
    isHighlightFlashActive = false;

    const activateFlash = () => {
      if (!highlightedKanji || container.__mountToken !== mountToken) return;
      isHighlightFlashActive = true;
      container.querySelector('.kanji-grid')?.classList.add('has-active-kanji-locator');
      const cardEl = container.querySelector('.kanji-card[data-locator-target="true"]');
      if (cardEl) cardEl.classList.add('is-kanji-locator-highlight');

      if (highlightTimer) clearTimeout(highlightTimer);
      highlightTimer = setTimeout(() => {
        clearKanjiHighlight(!locatorReturnRoute);
      }, 2600);
    };

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (container.__mountToken !== mountToken) return;
        const cardEl = container.querySelector('.kanji-card[data-locator-target="true"]');
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
        requestAnimationFrame(activateFlash);
      });
    });
  }

  function render() {
    if (container.__mountToken !== mountToken) return;
    if (!isDeckLoaded) {
      container.innerHTML = `
        <div class="screen-header">
          <div class="screen-title-group">
            <div class="screen-lang-tag">${deckMeta.icon} ${escapeHtml(colMeta.name)} Deck</div>
            <h1 class="screen-title">${escapeHtml(deckMeta.name)}</h1>
            <p class="screen-subtitle">Loading kanji deck…</p>
          </div>
        </div>
      `;
      return;
    }

    const learnedMap = loadKanjiLearned();
    const deckKanji = getKanjiForDeck(deckMeta.id);
    const learnedCount = deckKanji.filter(item => learnedMap[item.k]).length;

    const q = filterText.trim().toLowerCase();
    const visible = q
      ? deckKanji.filter(item => {
          if (item.k.includes(q)) return true;
          if (item.m.some(m => m.toLowerCase().includes(q))) return true;
          return [...item.kun, ...item.on].some(r => r.includes(q) || hiraganaToRomaji(r).includes(q));
        })
      : deckKanji;

    const locatedItem = locatedKanjiOutline ? ALL_KANJI_BY_CHAR.get(locatedKanjiOutline) : null;
    const showLocatorBanner = Boolean(locatedKanjiOutline || locatorReturnRoute);

    container.innerHTML = `
      <div class="screen-header">
        <div class="screen-title-group">
          <div class="screen-lang-tag">${deckMeta.icon} ${escapeHtml(colMeta.name)} Deck</div>
          <h1 class="screen-title">${escapeHtml(deckMeta.name)}</h1>
          <p class="screen-subtitle">${learnedCount} / ${deckKanji.length} learned</p>
        </div>
        <div class="screen-actions">
          ${deckKanji.length > 0 ? `
            <a href="/scripts/japanese/kanji/${deckMeta.id}/study" class="btn btn-primary">🃏 Flippy Cards</a>
            <a href="/scripts/japanese/kanji/${deckMeta.id}/practice" class="btn btn-secondary">✍️ Practice Strokes</a>
          ` : ''}
        </div>
      </div>

      ${showLocatorBanner ? `
        <div class="khmer-locator-banner jp-locator-banner" id="kanji-locator-banner" style="margin-bottom: 1rem;">
          <span class="khmer-locator-pulse-dot" aria-hidden="true"></span>
          <span class="khmer-locator-text">
            Locating <strong>${escapeHtml(locatedKanjiOutline || '')}</strong>${locatedItem?.m?.[0] ? ` (${escapeHtml(locatedItem.m[0])})` : ''} in ${escapeHtml(deckMeta.name)}
          </span>
          ${locatedItem ? `
            <button type="button" class="khmer-locator-sub-btn" id="kanji-locator-open-details-btn">
              Open Details
            </button>
          ` : ''}
          ${locatorReturnRoute ? `
            <button type="button" class="khmer-locator-sub-btn" id="kanji-locator-back-btn">
              ← Back${locatorSourceWord ? ` to ${escapeHtml(locatorSourceWord)}` : ''}
            </button>
          ` : ''}
          <button type="button" class="khmer-locator-dismiss-btn" id="kanji-locator-dismiss-btn" aria-label="Dismiss">✕</button>
        </div>
      ` : ''}

      <div class="word-list-toolbar" style="margin-bottom: 1rem;">
        <div class="word-search-wrapper" style="width: 100%; max-width: 420px;">
          <input type="text" id="kanji-deck-filter" class="word-search-input"
                 placeholder="Filter in ${deckMeta.name}..."
                 value="${escapeHtml(filterText)}" autocomplete="off" />
        </div>
      </div>

      ${visible.length === 0 ? `
        <div class="empty-state">
          <div class="empty-state-icon">🈳</div>
          <p>No kanji in this deck yet.</p>
        </div>
      ` : `
        <div class="kanji-grid ${isHighlightFlashActive ? 'has-active-kanji-locator' : ''}">
          ${visible.map(item => {
            const isTarget = Boolean(highlightedKanji && item.k === highlightedKanji);
            const isOutlined = Boolean(locatedKanjiOutline && item.k === locatedKanjiOutline);
            return `
            <div role="button"
                 tabindex="0"
                 class="kanji-card ${learnedMap[item.k] ? 'is-learned' : ''} ${isOutlined ? 'is-kanji-located-outline' : ''} ${isTarget && isHighlightFlashActive ? 'is-kanji-locator-highlight' : ''}"
                 data-kanji="${item.k}"
                 ${isTarget ? 'data-locator-target="true"' : ''}>
              <span class="kanji-card-glyph">${item.k}</span>
              <span class="kanji-card-meaning">${escapeHtml(item.m[0] || '')}</span>
              <span class="kanji-card-reading">${escapeHtml(getPreferredReadingInfo(item).display)}</span>
            </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    container.querySelector('#kanji-locator-open-details-btn')?.addEventListener('click', () => {
      clearKanjiHighlight(false);
      if (locatedItem) {
        openKanjiDetailModal(locatedItem, {
          currentDeckId: deckMeta.id,
          originRoute: `/scripts/japanese/kanji/${deckMeta.id}`,
          originSearchQuery: filterText,
          onStateChange: render
        });
      }
    });

    container.querySelector('#kanji-locator-back-btn')?.addEventListener('click', () => {
      const target = locatorReturnRoute;
      clearKanjiHighlight(true);
      if (target) navigateBack(target);
    });

    container.querySelector('#kanji-locator-dismiss-btn')?.addEventListener('click', () => {
      clearKanjiHighlight(true);
    });

    const filterInput = container.querySelector('#kanji-deck-filter');
    if (filterInput) {
      filterInput.addEventListener('input', (e) => {
        clearKanjiHighlight(false);
        filterText = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextInput = container.querySelector('#kanji-deck-filter');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    container.querySelectorAll('.kanji-card[data-kanji]').forEach(btn => {
      const openCard = () => {
        clearKanjiHighlight(false);
        const ch = btn.getAttribute('data-kanji');
        const item = ALL_KANJI_BY_CHAR.get(ch);
        if (item) {
          openKanjiDetailModal(item, {
            currentDeckId: deckMeta.id,
            originRoute: `/scripts/japanese/kanji/${deckMeta.id}`,
            originSearchQuery: filterText,
            onStateChange: render
          });
        }
      };
      btn.addEventListener('click', () => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        openCard();
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCard();
        }
      });
    });

    autoTranslateUi(container);
  }

  const onSync = () => render();
  window.addEventListener('vocab-scripts-synced', onSync);
  syncScriptsProgress().then(changed => { if (changed) render(); }).catch(() => {});

  const deckRoutePath = `/scripts/japanese/kanji/${deckMeta.id}`;
  let modalToReopen = null;
  try {
    const rawModalReturn = sessionStorage.getItem('kanji_modal_return_state');
    if (rawModalReturn) {
      const parsed = JSON.parse(rawModalReturn);
      if (parsed && parsed.route === deckRoutePath && parsed.kanji) {
        sessionStorage.removeItem('kanji_modal_return_state');
        if (parsed.searchQuery) filterText = parsed.searchQuery;
        modalToReopen = parsed;
      }
    }
  } catch (e) {}

  const finishDeckMount = () => {
    if (container.__mountToken !== mountToken) return;
    isDeckLoaded = true;
    render();
    if (modalToReopen) {
      const reopenItem = ALL_KANJI_BY_CHAR.get(modalToReopen.kanji);
      if (reopenItem) {
        const cardEl = container.querySelector(`.kanji-card[data-kanji="${modalToReopen.kanji}"]`);
        if (cardEl) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => cardEl.scrollIntoView({ behavior: 'auto', block: 'center' }));
          });
        }
        openKanjiDetailModal(reopenItem, {
          currentDeckId: deckMeta.id,
          originRoute: deckRoutePath,
          originSearchQuery: filterText,
          onStateChange: render
        });
      }
    } else if (highlightedKanji) {
      startKanjiHighlightTimer();
      const targetItem = ALL_KANJI_BY_CHAR.get(highlightedKanji);
      if (targetItem) {
        openKanjiDetailModal(targetItem, {
          currentDeckId: deckMeta.id,
          originRoute: deckRoutePath,
          originSearchQuery: filterText,
          onStateChange: render
        });
      }
    }
  };

  if (isDeckLoaded) {
    ensureKanjiForDeckLoaded(deckMeta.id).then(finishDeckMount);
  } else {
    render();
    ensureKanjiForDeckLoaded(deckMeta.id).then(finishDeckMount);
  }
}

// ============================================================================
// 3. `/scripts/japanese/kanji/:deckId/study` — Flippy Cards for Kanji Deck
// ============================================================================

export function renderKanjiFlashcardsScreen(container, deckId = 'grade1') {
  const mountToken = Symbol('kanji-study');
  container.__mountToken = mountToken;
  const deckMeta = getDeckMeta(deckId);

  let cards = [];
  let currentIndex = 0;
  let isFlipped = false;

  function render() {
    if (container.__mountToken !== mountToken) return;
    if (cards.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🈳</div>
          <h3>No kanji in ${deckMeta.name}</h3>
          <a href="/scripts/japanese/kanji/${deckMeta.id}" class="btn btn-primary" style="margin-top: 1rem;">Back to Deck</a>
        </div>
      `;
      return;
    }

    if (currentIndex >= cards.length) currentIndex = cards.length - 1;
    const item = cards[currentIndex];
    const learnedMap = loadKanjiLearned();
    const isLearned = Boolean(learnedMap[item.k]);
    const activeDeckId = getEffectiveDeckId(item, loadKanjiMoves());
    const speechText = getPreferredSpeechText(item);
    const progressPct = ((currentIndex + 1) / cards.length) * 100;

    container.innerHTML = `
      <div class="flashcards-container">
        <div class="flashcards-controls-top">
          <span style="font-weight: 600;">${deckMeta.icon} ${deckMeta.name}</span>
          <button class="icon-btn" id="kanji-shuffle-btn" title="Shuffle" style="font-size: 0.85rem; width: auto; padding: 0 0.75rem;">
            🔀 Shuffle
          </button>
        </div>

        <div class="card-stage" id="kanji-card-stage">
          <div class="flashcard ${isFlipped ? 'flipped' : ''}" id="active-kanji-flashcard">
            <div class="card-face">
              <div class="card-lang-indicator">🇯🇵 Kanji · ${item.s} strokes</div>
              <div class="card-deck-badge">${currentIndex + 1} / ${cards.length}</div>
              <div class="card-text-main" style="font-size: clamp(3.5rem, 12vw, 5rem);">${item.k}</div>
              <button type="button" class="tile-action-btn flashcard-speak-btn" id="kanji-fc-speak-front" title="Listen">🔊</button>
              <div class="card-hint">Tap to flip</div>
            </div>

            <div class="card-face card-face-back">
              <div class="card-lang-indicator">${isLearned ? '✓ Learned' : 'Meaning & Readings'}</div>
              <div class="card-deck-badge">${currentIndex + 1} / ${cards.length}</div>
              <div class="card-text-main" style="font-size: clamp(1.3rem, 4vw, 1.8rem);">${escapeHtml(item.m.join(', '))}</div>
              <div class="card-pronunciation-sub" style="margin-top: 0.35rem;">
                ${item.kun.length ? `<div><strong>Kun:</strong> ${escapeHtml(formatReadingsInline(item.kun))}</div>` : ''}
                ${item.on.length ? `<div><strong>On:</strong> ${escapeHtml(formatReadingsInline(item.on))}</div>` : ''}
              </div>
              <p style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.5rem; max-width: 90%; line-height: 1.35;">
                ${escapeHtml(item.o)}
              </p>
              <button type="button" class="tile-action-btn flashcard-speak-btn" id="kanji-fc-speak-back" title="Listen">🔊</button>
            </div>
          </div>
        </div>

        <div class="flashcards-utility-bar">
          <div class="flashcards-utility-left">
            <select class="move-select flashcard-move-select" id="kanji-fc-move-select">
              <option value="" disabled selected>Move...</option>
              ${buildGroupedDeckOptionsHtml('', activeDeckId)}
            </select>
            <button type="button" class="btn btn-sm ${isLearned ? 'btn-secondary' : 'btn-primary'}" id="kanji-fc-learned-btn">
              ${isLearned ? '✓ Learned' : 'Mark Learned'}
            </button>
          </div>
          <a href="/scripts/japanese/kanji/${deckMeta.id}/practice?char=${encodeURIComponent(item.k)}" class="btn btn-sm btn-secondary">
            ✍️ Strokes
          </a>
        </div>

        <div class="flashcards-nav-actions">
          <button class="btn btn-secondary" id="kanji-prev-btn" ${currentIndex === 0 ? 'disabled' : ''} style="flex: 1;">← Prev</button>
          <button class="btn btn-primary" id="kanji-flip-btn" style="flex: 1.4;">🔄 Flip</button>
          <button class="btn btn-secondary" id="kanji-next-btn" ${currentIndex >= cards.length - 1 ? 'disabled' : ''} style="flex: 1;">Next →</button>
        </div>

        <div class="progress-bar-wrapper" style="margin-top: 1rem;">
          <div class="progress-bar-fill" style="width: ${progressPct}%;"></div>
        </div>
      </div>
    `;

    const flipCard = () => {
      isFlipped = !isFlipped;
      container.querySelector('#active-kanji-flashcard')?.classList.toggle('flipped', isFlipped);
    };

    container.querySelector('#kanji-card-stage')?.addEventListener('click', (e) => {
      if (e.target.closest('button, select, a')) return;
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;
      flipCard();
    });
    container.querySelector('#kanji-flip-btn')?.addEventListener('click', flipCard);

    container.querySelectorAll('.flashcard-speak-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        speakText(speechText, 'ja', btn);
      });
    });

    container.querySelector('#kanji-prev-btn')?.addEventListener('click', () => {
      if (currentIndex > 0) { currentIndex--; isFlipped = false; render(); }
    });
    container.querySelector('#kanji-next-btn')?.addEventListener('click', () => {
      if (currentIndex < cards.length - 1) { currentIndex++; isFlipped = false; render(); }
    });
    container.querySelector('#kanji-shuffle-btn')?.addEventListener('click', () => {
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      currentIndex = 0;
      isFlipped = false;
      render();
    });

    container.querySelector('#kanji-fc-learned-btn')?.addEventListener('click', () => {
      const map = loadKanjiLearned();
      if (map[item.k]) delete map[item.k];
      else map[item.k] = true;
      saveKanjiLearned(map);
      render();
    });

    container.querySelector('#kanji-fc-move-select')?.addEventListener('change', (e) => {
      const toDeck = e.target.value;
      if (!toDeck) return;
      saveKanjiMove(item.k, toDeck);
      if (!isAllCollectionDeck(deckMeta.id)) {
        cards.splice(currentIndex, 1);
        if (currentIndex >= cards.length) currentIndex = Math.max(0, cards.length - 1);
      }
      isFlipped = false;
      render();
    });
  }

  container.innerHTML = `<div class="empty-state"><p>Loading ${escapeHtml(deckMeta.name)} flashcards…</p></div>`;
  ensureKanjiForDeckLoaded(deckMeta.id).then(() => {
    if (container.__mountToken !== mountToken) return;
    cards = getKanjiForDeck(deckMeta.id);
    render();
  });
}

// ============================================================================
// 4. `/scripts/japanese/kanji/:deckId/practice` — KanjiVG Stroke Order Practice
// ============================================================================

const kanjiStrokeCache = new Map();

async function fetchKanjiVgStrokes(kanjiChar) {
  if (kanjiStrokeCache.has(kanjiChar)) return kanjiStrokeCache.get(kanjiChar);
  const hex5 = kanjiChar.codePointAt(0).toString(16).padStart(5, '0');
  const urls = [
    `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${hex5}.svg`,
    `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex5}.svg`
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const svgText = await res.text();
      const paths = [];
      const regex = /<path[^>]*\sd="([^"]+)"[^>]*>/g;
      let match;
      while ((match = regex.exec(svgText)) !== null) {
        paths.push(match[1]);
      }
      if (paths.length > 0) {
        kanjiStrokeCache.set(kanjiChar, paths);
        return paths;
      }
    } catch (e) {}
  }
  return [];
}

export function renderKanjiPracticeScreen(container, deckId = 'grade1') {
  const mountToken = Symbol('kanji-practice');
  container.__mountToken = mountToken;
  const deckMeta = getDeckMeta(deckId);

  let cards = [];
  const urlParams = new URLSearchParams(window.location.search);
  const requestedChar = urlParams.get('char');
  let currentIndex = 0;
  let completedStrokes = 0;
  let strokePaths = [];
  let showStrokeOrder = true;
  let autoAdvance = true;
  try {
    const savedAuto = localStorage.getItem('kanji_practice_auto_advance');
    if (savedAuto !== null) autoAdvance = savedAuto === 'true';
  } catch (e) {}
  let isDrawing = false;
  let userPoints = [];
  let completedUserStrokes = [];
  let autoAdvanceTimer = null;
  let activeMouseUpHandler = null;

  function isDarkMode() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function getUserStrokeColor() {
    return isDarkMode() ? '#a599c4' : '#685e7d';
  }

  async function loadAndRender() {
    if (container.__mountToken !== mountToken) return;
    if (activeMouseUpHandler) {
      window.removeEventListener('mouseup', activeMouseUpHandler);
      activeMouseUpHandler = null;
    }
    if (autoAdvanceTimer) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
    if (cards.length === 0) {
      container.innerHTML = `<div class="empty-state"><p>No kanji in this deck.</p></div>`;
      return;
    }
    const item = cards[currentIndex];
    const learnedMap = loadKanjiLearned();
    const isLearned = Boolean(learnedMap[item.k]);
    const learnedCount = cards.filter(c => learnedMap[c.k]).length;
    const deckProgressPct = Math.round(((currentIndex + 1) / cards.length) * 100);
    const speechText = getPreferredSpeechText(item);

    completedStrokes = 0;
    completedUserStrokes = [];
    userPoints = [];
    strokePaths = await fetchKanjiVgStrokes(item.k);
    if (container.__mountToken !== mountToken) return;

    container.innerHTML = `
      <div class="practice-container" style="max-width: 580px; margin: 0 auto;">
        <div class="screen-header" style="margin-bottom: 0.75rem;">
          <div class="screen-title-group">
            <div class="screen-lang-tag">${deckMeta.icon} ${deckMeta.name} · Stroke Practice</div>
            <h1 class="screen-title">${item.k} — ${escapeHtml(item.m[0] || '')}</h1>
            <p class="screen-subtitle">${escapeHtml(formatReadingsInline(item.kun.length ? item.kun : item.on))}</p>
          </div>
          <div class="screen-actions">
            <button type="button" class="tile-action-btn" id="kanji-prac-speak" title="Listen">🔊</button>
            <button type="button" class="btn btn-sm ${isLearned ? 'btn-secondary' : 'btn-primary'}" id="kanji-prac-learned">
              ${isLearned ? '✓ Learned' : 'Mark Learned'}
            </button>
          </div>
        </div>

        <!-- Deck Progress Bar -->
        <div class="script-progress-bars-row" style="margin-bottom: 1rem;">
          <div class="script-progress-segment" style="flex: 1;">
            <div class="script-progress-label" style="display:flex; justify-content:space-between;">
              <span>Card ${currentIndex + 1} of ${cards.length} (${deckProgressPct}%)</span>
              <span>${learnedCount}/${cards.length} learned</span>
            </div>
            <div class="script-progress-track">
              <div class="script-progress-fill" id="kanji-prac-progress-fill" style="width: ${deckProgressPct}%"></div>
            </div>
          </div>
        </div>

        <div class="kanji-practice-stage">
          <div class="kanji-practice-board" id="kanji-practice-board">
            <svg class="kanji-guide-svg" id="kanji-guide-svg" viewBox="0 0 109 109" aria-hidden="true">
              <line x1="54.5" y1="0" x2="54.5" y2="109" stroke="var(--border-color)" stroke-dasharray="3,3" stroke-width="0.6" />
              <line x1="0" y1="54.5" x2="109" y2="54.5" stroke="var(--border-color)" stroke-dasharray="3,3" stroke-width="0.6" />
              ${strokePaths.map((d, idx) => `
                <path class="kanji-ref-path" data-stroke-idx="${idx}" d="${d}"
                      fill="none"
                      stroke="${idx < completedStrokes ? 'var(--primary)' : 'rgba(148,163,184,0.28)'}"
                      stroke-width="4.2"
                      stroke-linecap="round"
                      stroke-linejoin="round" />
              `).join('')}
            </svg>
            <svg class="kanji-guide-svg" id="kanji-stroke-order-svg" viewBox="0 0 109 109" aria-hidden="true"></svg>
            <canvas id="kanji-draw-canvas" width="280" height="280" class="kanji-draw-canvas"></canvas>
            <div id="kanji-prac-toast" class="script-error-toast hidden"></div>
          </div>

          <div class="kanji-practice-status" id="kanji-practice-status">
            ${strokePaths.length > 0
              ? `Stroke 1 of ${strokePaths.length}`
              : 'Freehand practice'}
          </div>

          <div style="display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; align-items: center;">
            <button type="button" class="btn btn-secondary btn-sm" id="kanji-prac-prev" ${currentIndex === 0 ? 'disabled' : ''}>← Prev</button>
            <button type="button" class="btn btn-outline-danger btn-sm" id="kanji-prac-clear">Clear</button>
            <button type="button" class="btn btn-primary btn-sm" id="kanji-prac-next" ${currentIndex >= cards.length - 1 ? 'disabled' : ''}>Next →</button>
            <label class="script-stroke-toggle" style="margin-left: 0.4rem;">
              <input type="checkbox" id="kanji-prac-show-order" ${showStrokeOrder ? 'checked' : ''} />
              <span>Stroke Order</span>
            </label>
            <label class="script-stroke-toggle" style="margin-left: 0.4rem;">
              <input type="checkbox" id="kanji-prac-auto-advance" ${autoAdvance ? 'checked' : ''} />
              <span>Auto-advance</span>
            </label>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#kanji-draw-canvas');
    const ctx = canvas?.getContext('2d');
    const statusEl = container.querySelector('#kanji-practice-status');
    const guideSvg = container.querySelector('#kanji-guide-svg');
    const orderSvg = container.querySelector('#kanji-stroke-order-svg');
    const toastEl = container.querySelector('#kanji-prac-toast');

    const showToast = (msg) => {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.classList.remove('hidden');
      setTimeout(() => toastEl.classList.add('hidden'), 1400);
    };

    const redrawUserStrokes = () => {
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = getUserStrokeColor();
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const pts of completedUserStrokes) {
        if (!pts.length) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
      }
    };

    const updateStrokeGuides = () => {
      if (guideSvg) {
        guideSvg.querySelectorAll('.kanji-ref-path').forEach((p, idx) => {
          const isDone = idx < completedStrokes;
          const isCurr = idx === completedStrokes;
          p.setAttribute('stroke', isDone ? 'rgba(16, 185, 129, 0.45)' : isCurr ? 'rgba(59, 130, 246, 0.36)' : 'rgba(148, 163, 184, 0.22)');
          p.setAttribute('stroke-width', isCurr ? '4.8' : '4');
        });
      }

      if (orderSvg) {
        orderSvg.innerHTML = '';
        if (showStrokeOrder && guideSvg) {
          const refPaths = Array.from(guideSvg.querySelectorAll('.kanji-ref-path'));
          const accent = isDarkMode() ? '#b4a5d9' : '#685e7d';

          refPaths.forEach((pathEl, index) => {
            const isCurrent = index === completedStrokes;
            const isDone = index < completedStrokes;
            let len = 0;
            try { len = pathEl.getTotalLength(); } catch (e) { len = 0; }
            if (!len) return;

            const startPt = pathEl.getPointAtLength(0);
            const dirPt = pathEl.getPointAtLength(Math.min(5, Math.max(1.2, len * 0.14)));
            const angle = Math.atan2(dirPt.y - startPt.y, dirPt.x - startPt.x);

            const perp = angle + Math.PI / 2;
            const indX = Math.max(7, Math.min(102, startPt.x + Math.cos(perp) * 5.5));
            const indY = Math.max(7, Math.min(102, startPt.y + Math.sin(perp) * 5.5));
            const arrowLen = 8.5;
            const endX = indX + Math.cos(angle) * arrowLen;
            const endY = indY + Math.sin(angle) * arrowLen;

            const opacity = isDone ? '0.28' : isCurrent ? '1' : '0.45';
            const color = isDone ? '#10b981' : isCurrent ? '#3b82f6' : accent;

            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', indX);
            line.setAttribute('y1', indY);
            line.setAttribute('x2', endX);
            line.setAttribute('y2', endY);
            line.setAttribute('stroke', color);
            line.setAttribute('stroke-width', '1.6');
            line.setAttribute('stroke-dasharray', '3, 2.5');
            line.setAttribute('stroke-linecap', 'round');
            line.setAttribute('opacity', opacity);
            orderSvg.appendChild(line);

            const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            circle.setAttribute('cx', indX);
            circle.setAttribute('cy', indY);
            circle.setAttribute('r', isCurrent ? '5.2' : '4.2');
            circle.setAttribute('fill', color);
            circle.setAttribute('opacity', opacity);
            orderSvg.appendChild(circle);

            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('x', indX);
            text.setAttribute('y', indY);
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dominant-baseline', 'central');
            text.setAttribute('fill', '#ffffff');
            text.setAttribute('font-size', '5.2');
            text.setAttribute('font-weight', 'bold');
            text.setAttribute('opacity', opacity);
            text.textContent = String(index + 1);
            orderSvg.appendChild(text);

            const arrowSize = 2.8;
            const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
            const x2 = endX - arrowSize * Math.cos(angle - Math.PI / 6);
            const y2 = endY - arrowSize * Math.sin(angle - Math.PI / 6);
            const x3 = endX - arrowSize * Math.cos(angle + Math.PI / 6);
            const y3 = endY - arrowSize * Math.sin(angle + Math.PI / 6);
            arrow.setAttribute('points', `${endX},${endY} ${x2},${y2} ${x3},${y3}`);
            arrow.setAttribute('fill', color);
            arrow.setAttribute('opacity', opacity);
            orderSvg.appendChild(arrow);
          });
        }
      }

      if (statusEl && strokePaths.length > 0) {
        statusEl.textContent = completedStrokes >= strokePaths.length
          ? '✓ Great job! All strokes complete!'
          : `Stroke ${completedStrokes + 1} of ${strokePaths.length}`;
      }
    };

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return {
        x: ((t.clientX - rect.left) / rect.width) * canvas.width,
        y: ((t.clientY - rect.top) / rect.height) * canvas.height
      };
    };

    const isNearExpectedStart = (pt) => {
      if (!guideSvg || completedStrokes >= strokePaths.length) return true;
      const activePath = guideSvg.querySelectorAll('.kanji-ref-path')[completedStrokes];
      if (!activePath) return true;
      try {
        const startPt = activePath.getPointAtLength(0);
        const scale = canvas.width / 109;
        const dx = pt.x - startPt.x * scale;
        const dy = pt.y - startPt.y * scale;
        return Math.hypot(dx, dy) <= 52;
      } catch (e) {
        return true;
      }
    };

    updateStrokeGuides();

    if (canvas && ctx) {
      const startDraw = (e) => {
        e.preventDefault();
        if (strokePaths.length > 0 && completedStrokes >= strokePaths.length) return;
        const p = getPos(e);
        if (!isNearExpectedStart(p)) {
          showToast(`Start near stroke ${completedStrokes + 1}!`);
          return;
        }
        isDrawing = true;
        userPoints = [p];
        ctx.strokeStyle = getUserStrokeColor();
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      };
      const moveDraw = (e) => {
        if (!isDrawing) return;
        e.preventDefault();
        const p = getPos(e);
        userPoints.push(p);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      };
      const endDraw = () => {
        if (!isDrawing) return;
        isDrawing = false;
        if (userPoints.length >= 3) {
          completedUserStrokes.push(userPoints);
          if (strokePaths.length > 0 && completedStrokes < strokePaths.length) {
            completedStrokes++;
          }
          redrawUserStrokes();
          updateStrokeGuides();
          if (autoAdvance && strokePaths.length > 0 && completedStrokes >= strokePaths.length && currentIndex < cards.length - 1) {
            autoAdvanceTimer = setTimeout(() => {
              currentIndex++;
              loadAndRender();
            }, 1100);
          }
        } else {
          redrawUserStrokes();
        }
        userPoints = [];
      };

      activeMouseUpHandler = endDraw;
      canvas.addEventListener('mousedown', startDraw);
      canvas.addEventListener('mousemove', moveDraw);
      window.addEventListener('mouseup', activeMouseUpHandler);
      canvas.addEventListener('touchstart', startDraw, { passive: false });
      canvas.addEventListener('touchmove', moveDraw, { passive: false });
      canvas.addEventListener('touchend', endDraw);
    }

    container.querySelector('#kanji-prac-clear')?.addEventListener('click', () => {
      if (autoAdvanceTimer) {
        clearTimeout(autoAdvanceTimer);
        autoAdvanceTimer = null;
      }
      completedStrokes = 0;
      completedUserStrokes = [];
      redrawUserStrokes();
      updateStrokeGuides();
    });
    container.querySelector('#kanji-prac-show-order')?.addEventListener('change', (e) => {
      showStrokeOrder = Boolean(e.target.checked);
      updateStrokeGuides();
    });
    container.querySelector('#kanji-prac-auto-advance')?.addEventListener('change', (e) => {
      autoAdvance = Boolean(e.target.checked);
      try { localStorage.setItem('kanji_practice_auto_advance', String(autoAdvance)); } catch (_) {}
      if (!autoAdvance && autoAdvanceTimer) {
        clearTimeout(autoAdvanceTimer);
        autoAdvanceTimer = null;
      }
    });
    container.querySelector('#kanji-prac-speak')?.addEventListener('click', (e) => speakText(speechText, 'ja', e.currentTarget));
    container.querySelector('#kanji-prac-learned')?.addEventListener('click', () => {
      const map = loadKanjiLearned();
      if (map[item.k]) delete map[item.k];
      else map[item.k] = true;
      saveKanjiLearned(map);
      loadAndRender();
    });
    container.querySelector('#kanji-prac-prev')?.addEventListener('click', () => {
      if (currentIndex > 0) { currentIndex--; loadAndRender(); }
    });
    container.querySelector('#kanji-prac-next')?.addEventListener('click', () => {
      if (currentIndex < cards.length - 1) { currentIndex++; loadAndRender(); }
    });
  }

  container.innerHTML = `<div class="empty-state"><p>Loading ${escapeHtml(deckMeta.name)} stroke practice…</p></div>`;
  ensureKanjiForDeckLoaded(deckMeta.id).then(() => {
    if (container.__mountToken !== mountToken) return;
    cards = getKanjiForDeck(deckMeta.id);
    currentIndex = requestedChar ? Math.max(0, cards.findIndex(c => c.k === requestedChar)) : 0;
    loadAndRender();
  });
}
