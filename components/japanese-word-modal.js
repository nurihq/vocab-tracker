import { escapeHtml } from '../languages.js?v=20261227_ja_number_kun_color';
import { speakText, shouldColorJapanese, japaneseKanjiNumberToHiragana } from '../api.js?v=20261227_ja_number_kun_color';
import { trackEvent } from '../analytics.js?v=20261227_ja_number_kun_color';
import { navigate } from '../app.js?v=20261227_ja_number_kun_color';
import { ALL_KANJI_DECKS } from '../scripts/data/kanji-collections.js?v=20261227_ja_number_kun_color';

// Complete Hiragana -> Romaji table (basic, dakuten, handakuten, small kana)
const HIRAGANA_ROMAJI = {
  'あ': 'a',  'い': 'i',  'う': 'u',  'え': 'e',  'お': 'o',
  'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
  'さ': 'sa', 'し': 'shi','す': 'su', 'せ': 'se', 'そ': 'so',
  'た': 'ta', 'ち': 'chi','つ': 'tsu','て': 'te', 'と': 'to',
  'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
  'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
  'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
  'や': 'ya',             'ゆ': 'yu',             'よ': 'yo',
  'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
  'わ': 'wa', 'を': 'wo', 'ん': 'n',
  'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
  'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
  'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
  'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
  'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
  'ぁ': 'a',  'ぃ': 'i',  'ぅ': 'u',  'ぇ': 'e',  'ぉ': 'o',
  'っ': 'tsu','ゃ': 'ya', 'ゅ': 'yu', 'ょ': 'yo', 'ゎ': 'wa',
  'ゔ': 'vu'
};

const HIRAGANA_SMALL_TO_BASE = {
  'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お',
  'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ',
  'ゔ': 'う'
};

// Complete Katakana -> Romaji table (basic, dakuten, handakuten, small kana, prolonged mark)
const KATAKANA_ROMAJI = {
  'ア': 'a',  'イ': 'i',  'ウ': 'u',  'エ': 'e',  'オ': 'o',
  'カ': 'ka', 'キ': 'ki', 'ク': 'ku', 'ケ': 'ke', 'コ': 'ko',
  'サ': 'sa', 'シ': 'shi','ス': 'su', 'セ': 'se', 'ソ': 'so',
  'タ': 'ta', 'チ': 'chi','ツ': 'tsu','テ': 'te', 'ト': 'to',
  'ナ': 'na', 'ニ': 'ni', 'ヌ': 'nu', 'ネ': 'ne', 'ノ': 'no',
  'ハ': 'ha', 'ヒ': 'hi', 'フ': 'fu', 'ヘ': 'he', 'ホ': 'ho',
  'マ': 'ma', 'ミ': 'mi', 'ム': 'mu', 'メ': 'me', 'モ': 'mo',
  'ヤ': 'ya',             'ユ': 'yu',             'ヨ': 'yo',
  'ラ': 'ra', 'リ': 'ri', 'ル': 'ru', 'レ': 're', 'ロ': 'ro',
  'ワ': 'wa', 'ヲ': 'wo', 'ン': 'n',
  'ガ': 'ga', 'ギ': 'gi', 'グ': 'gu', 'ゲ': 'ge', 'ゴ': 'go',
  'ザ': 'za', 'ジ': 'ji', 'ズ': 'zu', 'ゼ': 'ze', 'ゾ': 'zo',
  'ダ': 'da', 'ヂ': 'ji', 'ヅ': 'zu', 'デ': 'de', 'ド': 'do',
  'バ': 'ba', 'ビ': 'bi', 'ブ': 'bu', 'ベ': 'be', 'ボ': 'bo',
  'パ': 'pa', 'ピ': 'pi', 'プ': 'pu', 'ペ': 'pe', 'ポ': 'po',
  'ァ': 'a',  'ィ': 'i',  'ゥ': 'u',  'ェ': 'e',  'ォ': 'o',
  'ッ': 'tsu','ャ': 'ya', 'ュ': 'yu', 'ョ': 'yo', 'ヮ': 'wa',
  'ヴ': 'vu', 'ー': 'long'
};

const KATAKANA_SMALL_TO_BASE = {
  'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ',
  'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ',
  'ヴ': 'ウ'
};

const KANJI_MOVES_KEY = 'kanji-deck-moves';

let kanjiLookupPromise = null;
let kanjiExtendedLookupPromise = null;
let kanjiLookupCache = null;
let readingTypesPromise = null;
let readingTypesCache = null;

export async function ensureJapaneseReadingTypesLoaded() {
  if (readingTypesCache) return readingTypesCache;
  if (!readingTypesPromise) {
    readingTypesPromise = import('../scripts/data/japanese-reading-types.js?v=20261227_ja_number_kun_color').then((mod) => {
      readingTypesCache = {
        onOnly: mod.ON_ONLY_KANJI || new Set(),
        kunOnly: mod.KUN_ONLY_KANJI || new Set(),
        standaloneOn: mod.STANDALONE_ON_KANJI || new Set(),
        exceptions: mod.JAPANESE_READING_EXCEPTIONS || {}
      };
      return readingTypesCache;
    }).catch((err) => {
      readingTypesPromise = null;
      console.error('Failed to load Japanese reading types:', err);
      return null;
    });
  }
  return readingTypesPromise;
}

// Authoritative Kokuji (国字 — kanji invented in Japan) set from en/ja Wiktionary
// Includes all 9 Jōyō kokuji (働匂塀峠枠栃畑腺込) plus Jinmeiyō and common hyōgai kokuji
const KOKUJI_KANJI = new Set(Array.from(
  '㐂㐧㛺㭷䓔䗳䤠䰳䲈乄俣俤俥俧働凧凩凪匁匂叺呎呏哘喰噸噺囎圦圷圸垉垰垳埖塀塰墹嬶屶岼岾峅峠嵡彅怺扨挘掵杁杢杣杤枠枡枹柾栂栃桛桝梺梻椙椚椛椡椣椥椨楾楿榀榁榊槗槝樫樮樰橲橳櫤欟毟溂澚濹炻燵狆瓧瓩瓰瓱瓲瓸甅畑畠畩癪硲硴竍竏竓竕竡竰笂笹簓簗籏籡籵籾粁粂粍粏粨粭糀糎糘綛縅縨繧纃纐聢腺膣膤膵艝艠苆萙萢蒅蓙蓜蘒蘰蚫蛯螧蟎蟐蟵袰裃裄褄褜襅襷誮諚躮躵躾軅軈軕轌辷辻込迚逧遖酛酿釺鈨銪銯鋲錵錺錻鎹鎺鑓閊閖雫靍靏鞆鞐颪饂駲魞魸魹鮖鮗鮢鮱鮲鮴鯎鯐鯑鯒鯥鯰鯱鯲鯳鰘鰚鰣鰯鰰鰹鱇鱈鱚鱛鱜鱩鱪鱫鱰鳰鴫鵆鵇鵈鵤鵥鶍鶎鶫麿鿂鿱'
));

export function isKokujiChar(ch) {
  return KOKUJI_KANJI.has(ch);
}

function isKanjiCodePoint(ch) {
  return /[\u4E00-\u9FFF\u3400-\u4DBF]/.test(ch);
}

function isHiraganaChar(ch) {
  return /[\u3040-\u309F]/.test(ch);
}

export function getJapaneseKanjiReadingTypes(text, dictOverride = null) {
  const chars = Array.from(String(text || ''));
  const trimmed = String(text || '').trim();
  // Pure standalone cardinal kanji numbers use standard modern counting readings:
  // 四 (よん) and 七 (なな) are Kun'yomi (green); all other numeral kanji use On'yomi (red).
  if (trimmed && japaneseKanjiNumberToHiragana(trimmed)) {
    return chars.map(ch => {
      if (!isKanjiCodePoint(ch)) return null;
      return (ch === '四' || ch === '七') ? 'k' : 'o';
    });
  }

  const result = new Array(chars.length).fill(null);
  const dict = dictOverride || readingTypesCache;
  const exceptions = dict?.exceptions || null;
  const onOnly = dict?.onOnly || null;
  const kunOnly = dict?.kunOnly || null;
  const standaloneOn = dict?.standaloneOn || null;

  let i = 0;
  while (i < chars.length) {
    if (exceptions) {
      let matchedLen = 0;
      let matchedPat = null;
      const maxLen = Math.min(8, chars.length - i);
      for (let len = maxLen; len >= 1; len--) {
        const sub = chars.slice(i, i + len).join('');
        if (Object.prototype.hasOwnProperty.call(exceptions, sub)) {
          matchedLen = len;
          matchedPat = exceptions[sub];
          break;
        }
      }
      if (matchedPat) {
        let pIdx = 0;
        for (let j = i; j < i + matchedLen; j++) {
          if (isKanjiCodePoint(chars[j])) {
            result[j] = KOKUJI_KANJI.has(chars[j]) ? 'j' : (matchedPat[pIdx] || 'o');
            pIdx++;
          }
        }
        i += matchedLen;
        continue;
      }
    }

    const ch = chars[i];
    if (isKanjiCodePoint(ch)) {
      if (KOKUJI_KANJI.has(ch)) {
        result[i] = 'j';
      } else if (onOnly?.has(ch)) {
        result[i] = 'o';
      } else if (kunOnly?.has(ch)) {
        result[i] = 'k';
      } else {
        const prevK = i > 0 && isKanjiCodePoint(chars[i - 1]);
        const nextK = i + 1 < chars.length && isKanjiCodePoint(chars[i + 1]);
        const nextH = i + 1 < chars.length && isHiraganaChar(chars[i + 1]);
        if (prevK || nextK) {
          result[i] = 'o';
        } else if (nextH) {
          result[i] = 'k';
        } else {
          result[i] = standaloneOn?.has(ch) ? 'o' : 'k';
        }
      }
    }
    i++;
  }

  return result;
}

export function formatJapaneseStudyTextHtml(text, colorEnabled = null, dictOverride = null) {
  const str = String(text || '');
  const useColor = colorEnabled === null ? shouldColorJapanese() : Boolean(colorEnabled);
  if (!useColor || !/[\u4E00-\u9FFF\u3400-\u4DBF]/.test(str)) {
    return escapeHtml(str);
  }
  const chars = Array.from(str);
  const types = getJapaneseKanjiReadingTypes(str, dictOverride);
  return chars.map((ch, idx) => {
    const t = types[idx];
    if (t === 'j') {
      return `<span class="jp-kanji-kokuji">${escapeHtml(ch)}</span>`;
    }
    if (t === 'o') {
      return `<span class="jp-kanji-on">${escapeHtml(ch)}</span>`;
    }
    if (t === 'k') {
      return `<span class="jp-kanji-kun">${escapeHtml(ch)}</span>`;
    }
    return escapeHtml(ch);
  }).join('');
}

async function loadKanjiLookup() {
  if (kanjiLookupCache) return kanjiLookupCache;
  if (!kanjiLookupPromise) {
    kanjiLookupPromise = import('../scripts/data/kanji-data.js?v=20261227_ja_number_kun_color').then((mod) => {
      const byChar = new Map();
      for (const item of (mod.KANJI_LIST || [])) {
        byChar.set(item.k, item);
      }
      const decksById = new Map();
      for (const deck of (ALL_KANJI_DECKS || mod.KANJI_DECKS || [])) {
        decksById.set(deck.id, deck);
      }
      kanjiLookupCache = { byChar, decksById, extendedLoaded: false };
      return kanjiLookupCache;
    }).catch((err) => {
      kanjiLookupPromise = null;
      console.error('Failed to load kanji data for word modal:', err);
      return { byChar: new Map(), decksById: new Map(), extendedLoaded: false };
    });
  }
  return kanjiLookupPromise;
}

export async function loadExtendedKanjiLookup() {
  const base = await loadKanjiLookup();
  if (base.extendedLoaded) return base;
  if (!kanjiExtendedLookupPromise) {
    kanjiExtendedLookupPromise = Promise.all([
      import('../scripts/data/kanji-jinmeiyo-data.js?v=20261227_ja_number_kun_color'),
      import('../scripts/data/kanji-hyogai-data.js?v=20261227_ja_number_kun_color')
    ]).then(([jinMod, hyoMod]) => {
      for (const item of (jinMod.JINMEIYO_LIST || [])) {
        if (!base.byChar.has(item.k)) base.byChar.set(item.k, item);
      }
      for (const item of (hyoMod.HYOGAI_LIST || [])) {
        if (!base.byChar.has(item.k)) base.byChar.set(item.k, item);
      }
      base.extendedLoaded = true;
      return base;
    }).catch((err) => {
      kanjiExtendedLookupPromise = null;
      console.error('Failed to load extended kanji data for word modal:', err);
      return base;
    });
  }
  return kanjiExtendedLookupPromise;
}

function hasUnmatchedKanji(text, lookup) {
  if (!lookup || !lookup.byChar) return true;
  for (const ch of Array.from(String(text || ''))) {
    if (ch !== '々' && isKanjiCodePoint(ch) && !lookup.byChar.has(ch)) {
      return true;
    }
  }
  return false;
}

function loadKanjiMoves() {
  try {
    const raw = localStorage.getItem(KANJI_MOVES_KEY);
    return raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) {
    return {};
  }
}

function getKanjiPreferredSpeakText(item, fallbackChar) {
  if (!item) return fallbackChar;
  const kuns = item.kun || [];
  const ons = item.on || [];
  const preferOn = item.pt === 'o' || (item.pt !== 'k' && kuns.length === 0);
  const pick = preferOn ? (ons[0] || kuns[0]) : (kuns[0] || ons[0]);
  if (pick) return pick.replace(/\./g, '').replace(/-/g, '');
  return item.k || fallbackChar;
}

export function hasJapaneseScript(text) {
  return /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(String(text || ''));
}

export function parseJapaneseWordTokens(text, kanjiLookup = null) {
  const chars = Array.from(String(text || ''));
  const kanjiTypes = getJapaneseKanjiReadingTypes(text);
  const moves = kanjiLookup ? loadKanjiMoves() : {};
  const tokens = [];

  for (let idx = 0; idx < chars.length; idx++) {
    const ch = chars[idx];
    // Hiragana (U+3040..U+309F)
    if (/[\u3040-\u309F]/.test(ch)) {
      const keyboardChar = HIRAGANA_SMALL_TO_BASE[ch] || ch;
      const romaji = HIRAGANA_ROMAJI[ch] || '';
      const isSmall = Boolean(HIRAGANA_SMALL_TO_BASE[ch] && ch !== 'ゔ');
      tokens.push({
        char: ch,
        display: ch,
        kind: 'hiragana',
        subLabel: isSmall ? `(${romaji})` : romaji,
        scriptLabel: 'Hiragana',
        keyboardChar,
        speakText: keyboardChar,
        route: '/scripts/japanese/hiragana'
      });
      continue;
    }

    // Katakana (U+30A0..U+30FF, including prolonged sound mark ー U+30FC)
    if (/[\u30A0-\u30FF]/.test(ch)) {
      const isLongMark = ch === 'ー';
      const keyboardChar = isLongMark ? null : (KATAKANA_SMALL_TO_BASE[ch] || ch);
      const romaji = KATAKANA_ROMAJI[ch] || '';
      const isSmall = Boolean(KATAKANA_SMALL_TO_BASE[ch] && ch !== 'ヴ');
      tokens.push({
        char: ch,
        display: ch,
        kind: 'katakana',
        subLabel: isSmall ? `(${romaji})` : romaji,
        scriptLabel: 'Katakana',
        keyboardChar,
        speakText: isLongMark ? '' : (keyboardChar || ch),
        route: '/scripts/japanese/katakana'
      });
      continue;
    }

    // Kanji (CJK Unified Ideographs + Extension A + 々 iteration mark)
    if (/[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(ch)) {
      const item = kanjiLookup?.byChar?.get(ch) || null;
      const deckId = item ? (moves[ch]?.deckId || item.d) : null;
      const deckMeta = deckId ? kanjiLookup?.decksById?.get(deckId) : null;
      const primaryMeaning = item?.m?.[0] || (ch === '々' ? 'repeat' : '');
      tokens.push({
        char: ch,
        display: ch,
        kind: 'kanji',
        readingType: kanjiTypes[idx] || null, // 'o' (Chinese/On) | 'k' (Japanese/Kun) | 'j' (Kokuji)
        subLabel: primaryMeaning || 'Kanji',
        scriptLabel: deckMeta ? deckMeta.name : 'Kanji',
        deckId,
        deckName: deckMeta?.name || null,
        kanjiItem: item,
        speakText: getKanjiPreferredSpeakText(item, ch),
        route: deckId ? `/scripts/japanese/kanji/${deckId}` : '/scripts/japanese/kanji'
      });
    }
  }

  return tokens;
}

function getCurrentRoutePath() {
  const rawHash = window.location.hash || '';
  if (rawHash && rawHash !== '#' && rawHash !== '#/') {
    const hashPath = rawHash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '') || '/';
    return hashPath.startsWith('/') ? hashPath : '/' + hashPath;
  }
  return (window.location.pathname || '/').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/';
}

export function openJapaneseWordZoomModal(word, options = {}) {
  const langCode = options.langCode || 'ja';
  if (!word || !word.studyWord) return;
  document.querySelectorAll('.khmer-word-zoom-overlay, .japanese-word-zoom-overlay').forEach(el => el.remove());

  const speakerSvg = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
    </svg>
  `;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay khmer-word-zoom-overlay japanese-word-zoom-overlay is-active';
  overlay.setAttribute('data-word-id', word.wordId || '');

  let isClosed = false;
  let activeLookup = kanjiLookupCache;

  const closeZoom = () => {
    isClosed = true;
    window.removeEventListener('keydown', onEsc);
    overlay.remove();
    if (typeof options.onClose === 'function') {
      options.onClose();
    }
  };

  const onEsc = (e) => {
    if (e.key === 'Escape') closeZoom();
  };
  window.addEventListener('keydown', onEsc);

  async function locateToken(tok) {
    // If kanji data wasn't hydrated yet (or kanji is Jinmeiyō/Hyōgai), load it now so we drill to the exact deck
    let resolvedTok = tok;
    if (tok.kind === 'kanji' && tok.char !== '々') {
      let needsRefresh = false;
      if (!activeLookup) {
        activeLookup = await loadKanjiLookup();
        needsRefresh = true;
      }
      if (!activeLookup.byChar.has(tok.char) && !activeLookup.extendedLoaded) {
        activeLookup = await loadExtendedKanjiLookup();
        needsRefresh = true;
      }
      if (needsRefresh || !tok.deckId) {
        const refreshed = parseJapaneseWordTokens(word.studyWord, activeLookup);
        resolvedTok = refreshed.find(t => t.char === tok.char && t.kind === 'kanji') || tok;
      }
    }

    const curPath = getCurrentRoutePath();
    const returnToken = curPath === '/' ? '#/' : (curPath.startsWith('/scripts') ? curPath : `#${curPath}`);

    // Save return state so returning to the deck/flashcard reopens this word modal
    if (word.wordId && curPath && !curPath.startsWith('/scripts')) {
      try {
        sessionStorage.setItem('japanese_zoom_return_state', JSON.stringify({
          route: curPath,
          wordId: word.wordId,
          ...(options.modalMode === 'hiragana' ? {
            modalMode: 'hiragana',
            overrideStudyWord: word.studyWord,
            overridePronunciation: word.pronunciation || ''
          } : {}),
          timestamp: Date.now()
        }));
        sessionStorage.setItem('japanese_scripts_return_route', returnToken);
      } catch (e) {}
    }

    const backMeta = (curPath && !curPath.startsWith('/scripts'))
      ? { returnRoute: returnToken, sourceWord: word.studyWord }
      : {};

    if (resolvedTok.kind === 'hiragana' || resolvedTok.kind === 'katakana') {
      const payload = {
        script: resolvedTok.kind,
        char: resolvedTok.keyboardChar,
        sourceChar: resolvedTok.char,
        romaji: resolvedTok.subLabel,
        timestamp: Date.now(),
        ...backMeta
      };
      window.__activeJapaneseHighlight = payload;
      try { sessionStorage.setItem('japanese_kb_highlight', JSON.stringify(payload)); } catch (e) {}
      trackEvent('japanese_char_locate', { script: resolvedTok.kind, char: resolvedTok.char });
      closeZoom();
      navigate(resolvedTok.route);
      return;
    }

    if (resolvedTok.kind === 'kanji') {
      const payload = {
        char: resolvedTok.char,
        deckId: resolvedTok.deckId || null,
        deckName: resolvedTok.deckName || null,
        meaning: resolvedTok.kanjiItem?.m?.[0] || null,
        timestamp: Date.now(),
        ...backMeta
      };
      window.__activeKanjiHighlight = payload;
      try { sessionStorage.setItem('kanji_deck_highlight', JSON.stringify(payload)); } catch (e) {}
      trackEvent('japanese_kanji_locate', { char: resolvedTok.char, deckId: resolvedTok.deckId || 'hub' });
      closeZoom();
      navigate(resolvedTok.route);
    }
  }

  function renderTokensSection(tokens) {
    if (tokens.length === 0) return '';
    return `
      <div class="khmer-zoom-tokens jp-zoom-tokens" aria-label="Tap any character to locate it in Hiragana, Katakana, or Kanji">
        ${tokens.map((tok, idx) => {
          const rTypeClass = tok.kind === 'kanji' && tok.readingType ? ` is-jp-kanji-${tok.readingType}` : '';
          const rTypeText = tok.readingType === 'j' ? 'Kokuji' : tok.readingType === 'o' ? "On'yomi" : tok.readingType === 'k' ? "Kun'yomi" : '';
          const titleText = tok.kind === 'kanji'
            ? (tok.deckName ? `Locate ${tok.display}${rTypeText ? ` (${rTypeText})` : ''} in ${tok.deckName} Kanji deck` : `Explore ${tok.display} in Kanji`)
            : `Locate ${tok.display} on ${tok.scriptLabel} keyboard`;
          return `
            <div class="khmer-zoom-token-item">
              <div role="button"
                   tabindex="0"
                   class="khmer-zoom-token-pill jp-zoom-token-pill is-jp-${tok.kind}${rTypeClass}"
                   data-jp-token-index="${idx}"
                   title="${escapeHtml(titleText)}">
                <span class="jp-zoom-token-kind">${escapeHtml(tok.scriptLabel)}</span>
                <span class="khmer-zoom-token-glyph jp-zoom-token-glyph">${escapeHtml(tok.display)}</span>
                ${tok.subLabel ? `<span class="khmer-zoom-token-romaji jp-zoom-token-sub">${escapeHtml(tok.subLabel)}</span>` : ''}
              </div>
              ${tok.speakText ? `
                <button type="button"
                        class="tile-action-btn khmer-zoom-token-speak-btn"
                        data-speak-text="${escapeHtml(tok.speakText)}"
                        title="Listen to ${escapeHtml(tok.subLabel || tok.display)}"
                        aria-label="Listen to ${escapeHtml(tok.subLabel || tok.display)}">
                  ${speakerSvg}
                </button>
              ` : `<div class="jp-zoom-token-speak-spacer" aria-hidden="true"></div>`}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderContent() {
    if (isClosed) return;
    const tokens = parseJapaneseWordTokens(word.studyWord, activeLookup);

    overlay.innerHTML = `
      <div class="modal-box khmer-word-zoom-box jp-word-zoom-box" role="dialog" aria-modal="true">
        <button type="button" class="khmer-zoom-close-btn" id="jp-zoom-close-btn" aria-label="Close">✕</button>
        <div class="khmer-zoom-word-row">
          <div class="khmer-zoom-word jp-zoom-word" data-study-text="${escapeHtml(word.studyWord)}">
            ${formatJapaneseStudyTextHtml(word.studyWord)}
          </div>
          <div style="display: flex; gap: 0.4rem; align-items: center; flex-shrink: 0;">
            <button type="button"
                    class="tile-action-btn khmer-zoom-word-speak-btn"
                    id="jp-zoom-word-speak-btn"
                    title="Listen to whole word in Japanese"
                    aria-label="Listen to whole word in Japanese">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
              </svg>
            </button>
          </div>
        </div>
        ${word.pronunciation ? `<div class="jp-zoom-pronunciation">${escapeHtml(word.pronunciation)}</div>` : ''}
        ${renderTokensSection(tokens)}
        <div class="khmer-zoom-hint">Tap any character to locate it in its script or Kanji deck, or tap 🔊 to listen</div>
      </div>
    `;

    overlay.querySelector('#jp-zoom-close-btn')?.addEventListener('click', closeZoom);

    overlay.querySelector('#jp-zoom-word-speak-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const btn = e.currentTarget;
      trackEvent('speak_japanese_word_modal', { langCode, wordId: word.wordId });
      speakText(word.studyWord, 'ja', btn);
    });

    overlay.querySelectorAll('.jp-zoom-token-pill[data-jp-token-index]').forEach(btn => {
      const activateToken = () => {
        const idx = Number(btn.getAttribute('data-jp-token-index'));
        const tok = tokens[idx];
        if (tok) locateToken(tok);
      };
      btn.addEventListener('click', (e) => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length > 0) return;
        e.preventDefault();
        e.stopPropagation();
        activateToken();
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activateToken();
        }
      });
    });

    overlay.querySelectorAll('.khmer-zoom-token-speak-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = btn.getAttribute('data-speak-text');
        if (text) {
          trackEvent('speak_japanese_token_modal', { langCode, text });
          speakText(text, 'ja', btn);
        }
      });
    });
  }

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
    closeZoom();
  });

  renderContent();
  document.body.appendChild(overlay);

  // Lazy-hydrate Kanji deck names, meanings, and exact On/Kun reading types if the word contains Kanji
  if (/[\u4E00-\u9FFF\u3400-\u4DBF\u3005]/.test(word.studyWord)) {
    const hydrate = async () => {
      const tasks = [];
      if (!activeLookup) {
        tasks.push(loadKanjiLookup().then((lookup) => { activeLookup = lookup; }));
      }
      if (!readingTypesCache) {
        tasks.push(ensureJapaneseReadingTypesLoaded());
      }
      if (tasks.length > 0) {
        await Promise.all(tasks);
        renderContent();
      }
      // If any kanji in this word is outside Jōyō (Jinmeiyō or Hyōgai), lazy-load extended datasets
      if (activeLookup && !activeLookup.extendedLoaded && hasUnmatchedKanji(word.studyWord, activeLookup)) {
        activeLookup = await loadExtendedKanjiLookup();
        renderContent();
      }
    };
    hydrate();
  }
}
