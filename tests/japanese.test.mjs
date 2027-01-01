import test from 'node:test';
import assert from 'node:assert/strict';

const ls = new Map();
const ss = new Map();
globalThis.localStorage = {
  getItem: (k) => ls.get(k) ?? null,
  setItem: (k, v) => ls.set(k, String(v)),
  removeItem: (k) => ls.delete(k)
};
globalThis.sessionStorage = {
  getItem: (k) => ss.get(k) ?? null,
  setItem: (k, v) => ss.set(k, String(v)),
  removeItem: (k) => ss.delete(k)
};
globalThis.window = {
  matchMedia: () => ({ matches: false }),
  location: { hash: '', pathname: '/', hostname: 'localhost' },
  addEventListener: () => {}
};
globalThis.document = {
  documentElement: { setAttribute: () => {} },
  head: { appendChild: () => {} },
  createElement: () => ({}),
  querySelector: () => null,
  addEventListener: () => {}
};

const { hasJapaneseScript, parseJapaneseWordTokens, getJapaneseKanjiReadingTypes, formatJapaneseStudyTextHtml, ensureJapaneseReadingTypesLoaded, loadExtendedKanjiLookup } = await import('../components/japanese-word-modal.js?v=20270101_ignore_parens_translate');
const { Navbar } = await import('../components/navbar.js?v=20270101_ignore_parens_translate');
const { getLearnedKanjiCount, getLanguageTotalWordCount } = await import('../api.js?v=20270101_ignore_parens_translate');
const { KANJI_LIST, KANJI_DECKS } = await import('../scripts/data/kanji-data.js?v=20270101_ignore_parens_translate');
const { KANJI_COLLECTIONS, ALL_KANJI_DECKS, getCollectionForDeckId } = await import('../scripts/data/kanji-collections.js?v=20270101_ignore_parens_translate');

const kanjiLookup = {
  byChar: new Map(KANJI_LIST.map(item => [item.k, item])),
  decksById: new Map(KANJI_DECKS.map(deck => [deck.id, deck]))
};

test('1. hasJapaneseScript detects Hiragana, Katakana, and Kanji accurately', () => {
  assert.equal(hasJapaneseScript('食べる'), true);
  assert.equal(hasJapaneseScript('ありがとう'), true);
  assert.equal(hasJapaneseScript('コーヒー'), true);
  assert.equal(hasJapaneseScript('日本'), true);
  assert.equal(hasJapaneseScript('apple'), false);
  assert.equal(hasJapaneseScript('សួស្តី'), false);
});

test('2. parseJapaneseWordTokens resolves mixed Kanji + Hiragana to exact decks and keyboards', () => {
  ls.clear();
  const tokens = parseJapaneseWordTokens('食べる', kanjiLookup);
  assert.equal(tokens.length, 3);

  assert.equal(tokens[0].char, '食');
  assert.equal(tokens[0].kind, 'kanji');
  assert.equal(tokens[0].deckId, 'grade2');
  assert.equal(tokens[0].route, '/scripts/japanese/kanji/grade2');
  assert.ok(tokens[0].speakText.length > 0);

  assert.equal(tokens[1].char, 'べ');
  assert.equal(tokens[1].kind, 'hiragana');
  assert.equal(tokens[1].subLabel, 'be');
  assert.equal(tokens[1].keyboardChar, 'べ');
  assert.equal(tokens[1].route, '/scripts/japanese/hiragana');

  assert.equal(tokens[2].char, 'る');
  assert.equal(tokens[2].kind, 'hiragana');
  assert.equal(tokens[2].subLabel, 'ru');
  assert.equal(tokens[2].route, '/scripts/japanese/hiragana');
});

test('3. parseJapaneseWordTokens handles Katakana prolonged sound mark and small kana', () => {
  const coffee = parseJapaneseWordTokens('コーヒー', kanjiLookup);
  assert.equal(coffee.length, 4);
  assert.equal(coffee[0].kind, 'katakana');
  assert.equal(coffee[0].subLabel, 'ko');
  assert.equal(coffee[1].char, 'ー');
  assert.equal(coffee[1].keyboardChar, null);
  assert.equal(coffee[1].speakText, '');
  assert.equal(coffee[1].route, '/scripts/japanese/katakana');

  const chotto = parseJapaneseWordTokens('ちょっと', kanjiLookup);
  assert.equal(chotto[1].char, 'ょ');
  assert.equal(chotto[1].keyboardChar, 'よ');
  assert.equal(chotto[1].speakText, 'よ');
  assert.equal(chotto[2].char, 'っ');
  assert.equal(chotto[2].keyboardChar, 'つ');
  assert.equal(chotto[2].speakText, 'つ');
});

test('4. parseJapaneseWordTokens respects user-moved Kanji decks and falls back cleanly for non-Joyo kanji', () => {
  ls.set('kanji-deck-moves', JSON.stringify({ '食': { deckId: 'grade1' } }));
  const moved = parseJapaneseWordTokens('食々', kanjiLookup);
  assert.equal(moved[0].deckId, 'grade1');
  assert.equal(moved[0].route, '/scripts/japanese/kanji/grade1');

  assert.equal(moved[1].char, '々');
  assert.equal(moved[1].kind, 'kanji');
  assert.equal(moved[1].deckId, null);
  assert.equal(moved[1].route, '/scripts/japanese/kanji');
  ls.clear();
});

test('5. Navbar shows generic Back button on left and Japanese shortcut on right for Japanese script subpages', () => {
  const nav = new Navbar();
  ss.clear();

  assert.equal(nav.getNavBackInfo('#/'), null);
  assert.equal(nav.getNavRightShortcut('#/'), null);

  // Default fallback when opened directly
  assert.deepEqual(nav.getNavBackInfo('#/scripts/japanese/kanji/grade2/practice?char=食'), {
    label: 'Back',
    target: '/scripts/japanese/kanji/grade2'
  });

  // Entered from Kanji Hub search
  ss.set('kanji_sub_return_route', '/scripts/japanese/kanji');
  assert.deepEqual(nav.getNavBackInfo('#/scripts/japanese/kanji/grade2/practice'), {
    label: 'Back',
    target: '/scripts/japanese/kanji'
  });

  // Entered from Kanji Flashcards
  ss.set('kanji_sub_return_route', '/scripts/japanese/kanji/grade2/study');
  assert.deepEqual(nav.getNavBackInfo('#/scripts/japanese/kanji/grade2/practice'), {
    label: 'Back',
    target: '/scripts/japanese/kanji/grade2/study'
  });

  // Right-side Japanese Scripts shortcut appears on Hiragana, Katakana, Kanji, and Kanji subpages
  for (const r of [
    '#/scripts/japanese/hiragana',
    '#/scripts/japanese/katakana',
    '#/scripts/japanese/kanji',
    '#/scripts/japanese/kanji/grade2',
    '#/scripts/japanese/kanji/grade2/practice'
  ]) {
    assert.deepEqual(nav.getNavRightShortcut(r), {
      href: '/scripts/japanese',
      icon: '🇯🇵',
      label: 'Japanese',
      title: 'Japanese Scripts'
    });
  }

  // Not shown on the Japanese Scripts landing page itself
  assert.equal(nav.getNavRightShortcut('#/scripts/japanese'), null);

  ss.clear();
});

test('6. All 2,136 Joyo Kanji have valid prevalence tiers and primary reading markers', () => {
  assert.equal(KANJI_LIST.length, 2136);
  for (const item of KANJI_LIST) {
    if (item.kun.length > 0) {
      assert.equal(item.kr?.length, item.kun.length, `kr length mismatch for ${item.k}`);
      assert.match(item.kr, /^[123]+$/, `invalid kr digits for ${item.k}`);
    }
    if (item.on.length > 0) {
      assert.equal(item.or?.length, item.on.length, `or length mismatch for ${item.k}`);
      assert.match(item.or, /^[123]+$/, `invalid or digits for ${item.k}`);
    }
    if (item.kun.length > 0 || item.on.length > 0) {
      assert.ok(item.pt === 'k' || item.pt === 'o', `missing pt for ${item.k}`);
    }
  }

  const ai = kanjiLookup.byChar.get('愛');
  assert.equal(ai.pt, 'o');
  assert.equal(ai.on[0], 'あい');
  assert.equal(ai.or[0], '3');
  assert.equal(ai.kr[0], '1');

  const yama = kanjiLookup.byChar.get('山');
  assert.equal(yama.pt, 'k');
  assert.equal(yama.kun[0], 'やま');
  assert.equal(yama.kr[0], '3');
  assert.equal(yama.or[0], '3');

  const hon = kanjiLookup.byChar.get('本');
  assert.equal(hon.pt, 'o');
  assert.equal(hon.on[0], 'ほん');
});

test('7. Learned kanji count towards Japanese word totals but not other languages', () => {
  ls.clear();
  assert.equal(getLearnedKanjiCount(), 0);
  assert.equal(getLanguageTotalWordCount('ja', 12), 12);

  ls.set('kanji-learned', JSON.stringify({ '日': true, '本': true, '食': true, '山': false }));
  assert.equal(getLearnedKanjiCount(), 3);
  assert.equal(getLanguageTotalWordCount('ja', 12), 15);
  assert.equal(getLanguageTotalWordCount('km', 12), 12);
  ls.clear();
});

test('8. Japanese Kanji On/Kun coloring classifies compounds, exceptions, jukujikun, and phrases accurately', async () => {
  await ensureJapaneseReadingTypesLoaded();

  const typesOf = (w) => getJapaneseKanjiReadingTypes(w).filter(Boolean).join('');
  assert.equal(typesOf('食べる'), 'k');
  assert.equal(typesOf('食事'), 'oo');
  assert.equal(typesOf('果物'), 'kk');
  assert.equal(typesOf('日本語'), 'ooo');
  assert.equal(typesOf('手紙'), 'kk');
  assert.equal(typesOf('場所'), 'ko');
  assert.equal(typesOf('仕事'), 'ok');
  assert.equal(typesOf('水曜日'), 'ook');
  assert.equal(typesOf('本'), 'o');
  assert.equal(typesOf('山'), 'k');
  assert.equal(typesOf('果物を食べる'), 'kkk');
  // Standalone cardinal numbers: 四 (よん) and 七 (なな) are consistently Kun'yomi (green)
  assert.equal(typesOf('四'), 'k');
  assert.equal(typesOf('十四'), 'ok');
  assert.equal(typesOf('四十'), 'ko');
  assert.equal(typesOf('二十四'), 'ook');
  assert.equal(typesOf('七'), 'k');
  assert.equal(typesOf('十七'), 'ok');
  assert.equal(typesOf('七十'), 'ko');
  assert.equal(typesOf('九'), 'o');
  assert.equal(typesOf('十九'), 'oo');
  // Kanji numbers + counters (Sino-Japanese and Kun counters)
  assert.equal(typesOf('四枚'), 'ko');
  assert.equal(typesOf('七本'), 'ko');
  assert.equal(typesOf('十四人'), 'oko');
  assert.equal(typesOf('四十分'), 'koo');
  assert.equal(typesOf('二十四時間'), 'ookoo');
  assert.equal(typesOf('四匹'), 'kk');
  assert.equal(typesOf('七ヶ月'), 'ko');
  assert.equal(typesOf('一時'), 'oo');
  // Non-number compounds using 四/七 keep their On'yomi readings (しがつ / しちがつ / しちじ / しこく)
  assert.equal(typesOf('四月'), 'oo');
  assert.equal(typesOf('七月'), 'oo');
  assert.equal(typesOf('七時'), 'oo');
  assert.equal(typesOf('四国'), 'oo');
  assert.equal(typesOf('四季'), 'oo');
  // 1-char exceptions must never corrupt okurigana words, On'yomi compounds, or standalone Kun nouns
  assert.equal(typesOf('来る'), 'k');
  assert.equal(typesOf('言う'), 'k');
  assert.equal(typesOf('良い'), 'k');
  assert.equal(typesOf('二つ'), 'k');
  assert.equal(typesOf('四つ'), 'k');
  assert.equal(typesOf('電気'), 'oo');
  assert.equal(typesOf('病院'), 'oo');
  assert.equal(typesOf('世界'), 'oo');
  assert.equal(typesOf('図書館'), 'ooo');
  assert.equal(typesOf('人'), 'k');
  assert.equal(typesOf('家'), 'k');
  assert.equal(typesOf('お金'), 'k');

  const html = formatJapaneseStudyTextHtml('本屋', true);
  assert.match(html, /class="jp-kanji-on">本<\/span>/);
  assert.match(html, /class="jp-kanji-kun">屋<\/span>/);

  // Per-kanji modal examples exist for key kanji
  const ka = kanjiLookup.byChar.get('果');
  assert.ok(Array.isArray(ka.ke) && ka.ke[0].includes('果'));
  assert.ok(Array.isArray(ka.oe) && ka.oe[0].includes('果'));
  assert.equal(ka.je?.[0], '果物');
});

test('9. Kanji reading glosses provide distinct meanings for kun readings and Old/Modern Chinese across Joyo kanji', async () => {
  const { KANJI_READING_GLOSSES, KANJI_CHINESE_MEANINGS } = await import('../scripts/data/kanji-reading-glosses.js');
  assert.ok(Object.keys(KANJI_READING_GLOSSES).length >= 1600, 'Should cover Joyo kanji with kun readings');
  assert.equal(Object.keys(KANJI_CHINESE_MEANINGS).length, 2127, 'Should cover all 2,127 non-kokuji Joyo kanji');

  assert.match(KANJI_READING_GLOSSES['果'].k['はて'], /end/i);
  assert.match(KANJI_READING_GLOSSES['果'].k['はたす'], /accomplish|achieve/i);
  assert.equal(KANJI_READING_GLOSSES['果'].o, undefined);

  assert.match(KANJI_READING_GLOSSES['食'].k['たべる'], /eat/i);
  assert.equal(KANJI_READING_GLOSSES['食'].o, undefined);

  assert.match(KANJI_READING_GLOSSES['上'].k['あげる'], /raise/i);
  assert.match(KANJI_READING_GLOSSES['上'].k['あがる'], /rise/i);
  assert.match(KANJI_READING_GLOSSES['上'].k['うえ'], /above/i);

  // Old vs Modern Chinese meanings & characters (Traditional vs Simplified)
  assert.match(KANJI_CHINESE_MEANINGS['走'][0], /run/i);
  assert.match(KANJI_CHINESE_MEANINGS['走'][1], /walk/i);
  assert.match(KANJI_CHINESE_MEANINGS['湯'][0], /hot/i);
  assert.match(KANJI_CHINESE_MEANINGS['湯'][1], /soup/i);
  assert.equal(KANJI_CHINESE_MEANINGS['湯'][2], '湯');
  assert.equal(KANJI_CHINESE_MEANINGS['湯'][3], '汤');
  assert.match(KANJI_CHINESE_MEANINGS['車'][0], /chariot/i);
  assert.match(KANJI_CHINESE_MEANINGS['車'][1], /car|vehicle/i);
  assert.equal(KANJI_CHINESE_MEANINGS['車'][2], '車');
  assert.equal(KANJI_CHINESE_MEANINGS['車'][3], '车');
  assert.equal(KANJI_CHINESE_MEANINGS['駅'][2], '驛');
  assert.equal(KANJI_CHINESE_MEANINGS['駅'][3], '驿');
  assert.equal(KANJI_CHINESE_MEANINGS['気'][2], '氣');
  assert.equal(KANJI_CHINESE_MEANINGS['気'][3], '气');
  assert.equal(KANJI_CHINESE_MEANINGS['家'][2], '家');
  assert.equal(KANJI_CHINESE_MEANINGS['牛'][4], '牛');
  assert.match(kanjiLookup.byChar.get('牛').o, /horned head/i);
  assert.match(KANJI_CHINESE_MEANINGS['本'][0], /trunk/i);
  assert.match(KANJI_CHINESE_MEANINGS['本'][1], /root|origin/i);
  assert.ok(KANJI_CHINESE_MEANINGS['気'] && KANJI_CHINESE_MEANINGS['駅'] && KANJI_CHINESE_MEANINGS['仏']);
  assert.equal(KANJI_CHINESE_MEANINGS['働'], undefined, 'Kokuji should not have Chinese meanings');
  assert.equal(KANJI_CHINESE_MEANINGS['畑'], undefined, 'Kokuji should not have Chinese meanings');
});

test('10. Kokuji (Japan-coined kanji) are classified as j and rendered in blue', async () => {
  await ensureJapaneseReadingTypesLoaded();
  const typesOf = (w) => getJapaneseKanjiReadingTypes(w).filter(Boolean).join('');

  // All 9 official Joyo kokuji
  for (const ch of ['働', '匂', '塀', '峠', '枠', '栃', '畑', '腺', '込']) {
    assert.equal(typesOf(ch), 'j', `Expected ${ch} to be kokuji`);
    assert.match(formatJapaneseStudyTextHtml(ch, true), new RegExp(`class="jp-kanji-kokuji">${ch}</span>`));
  }

  // Compounds containing kokuji still color the kokuji blue alongside On/Kun partners
  assert.equal(typesOf('労働'), 'oj');
  assert.equal(typesOf('申し込む'), 'kj');
  assert.equal(typesOf('畑仕事'), 'jok');
  assert.equal(typesOf('辻'), 'j');
  assert.equal(typesOf('鰯'), 'j');
  assert.equal(typesOf('雫'), 'j');

  const html = formatJapaneseStudyTextHtml('労働', true);
  assert.match(html, /class="jp-kanji-on">労<\/span>/);
  assert.match(html, /class="jp-kanji-kokuji">働<\/span>/);
});

test('11. Kanji Chinese Meaning defaults to expanded and respects user preference', async () => {
  const { shouldExpandKanjiChineseByDefault, updateAppSettings } = await import('../api.js');
  if (!globalThis.window.dispatchEvent) globalThis.window.dispatchEvent = () => {};
  ls.clear();
  assert.equal(shouldExpandKanjiChineseByDefault(), true);

  updateAppSettings({ kanjiChineseExpandedByDefault: false });
  assert.equal(shouldExpandKanjiChineseByDefault(), false);

  updateAppSettings({ kanjiChineseExpandedByDefault: true });
  assert.equal(shouldExpandKanjiChineseByDefault(), true);
  ls.clear();
});

test('12. Extended Jinmeiyo and Hyogai collections cover 6,973 kanji and resolve word modal drill-down routes', async () => {
  assert.equal(KANJI_COLLECTIONS.length, 3);
  assert.deepEqual(KANJI_COLLECTIONS.map(c => c.id), ['joyo', 'jinmeiyo', 'hyogai']);
  assert.equal(ALL_KANJI_DECKS.length, 29);
  assert.equal(getCollectionForDeckId('grade1'), 'joyo');
  assert.equal(getCollectionForDeckId('jinmeiyo3'), 'jinmeiyo');
  assert.equal(getCollectionForDeckId('jinmeiyo-all'), 'jinmeiyo');
  assert.equal(getCollectionForDeckId('hyogai-common'), 'hyogai');
  assert.equal(getCollectionForDeckId('hyogai12'), 'hyogai');
  assert.equal(getCollectionForDeckId('hyogai-all'), 'hyogai');

  const fullLookup = await loadExtendedKanjiLookup();
  assert.equal(fullLookup.byChar.size, 6973);

  // Non-Joyo words resolve to exact Jinmeiyo / Hyogai decks
  const ringo = parseJapaneseWordTokens('林檎', fullLookup);
  assert.equal(ringo[0].deckId, 'grade1'); // 林 is Joyo
  assert.equal(ringo[1].char, '檎');
  assert.equal(ringo[1].deckId, 'jinmeiyo3');
  assert.equal(ringo[1].route, '/scripts/japanese/kanji/jinmeiyo3');

  const budo = parseJapaneseWordTokens('葡萄', fullLookup);
  assert.ok(budo[0].deckId.startsWith('jinmeiyo'));
  assert.ok(budo[1].deckId.startsWith('jinmeiyo'));

  const ichigo = parseJapaneseWordTokens('苺', fullLookup);
  assert.equal(ichigo[0].deckId, 'jinmeiyo1');
  assert.equal(ichigo[0].subLabel, 'Strawberry');

  const sake = parseJapaneseWordTokens('鮭', fullLookup);
  assert.equal(sake[0].deckId, 'hyogai-common');
  assert.equal(sake[0].route, '/scripts/japanese/kanji/hyogai-common');
  assert.equal(sake[0].subLabel, 'Salmon');

  const bara = parseJapaneseWordTokens('薔薇', fullLookup);
  assert.equal(bara[0].deckId, 'hyogai-common');
  assert.equal(bara[1].deckId, 'hyogai-common');

  const men = parseJapaneseWordTokens('麵', fullLookup);
  assert.equal(men[0].deckId, 'hyogai-common');

  // Extended reading glosses & Chinese meanings exist for non-Joyo kanji
  const { EXTENDED_KANJI_READING_GLOSSES, EXTENDED_KANJI_CHINESE_MEANINGS } = await import('../scripts/data/kanji-extended-glosses.js');
  assert.ok(Object.keys(EXTENDED_KANJI_READING_GLOSSES).length >= 1500);
  assert.ok(Object.keys(EXTENDED_KANJI_CHINESE_MEANINGS).length >= 4400);
  assert.ok(EXTENDED_KANJI_CHINESE_MEANINGS['鮭'], 'Salmon should have Chinese meanings');
  assert.equal(EXTENDED_KANJI_CHINESE_MEANINGS['辻'], undefined, 'Kokuji 辻 should not have Chinese meanings');

  // Navbar Back fallback routes for collections and decks
  const nav = new Navbar();
  ss.clear();
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/joyo').target, '/scripts/japanese/kanji');
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/jinmeiyo').target, '/scripts/japanese/kanji');
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/hyogai').target, '/scripts/japanese/kanji');
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/grade2').target, '/scripts/japanese/kanji/joyo');
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/jinmeiyo1').target, '/scripts/japanese/kanji/jinmeiyo');
  assert.equal(nav.getNavBackInfo('#/scripts/japanese/kanji/hyogai-common').target, '/scripts/japanese/kanji/hyogai');
});

test('13. Japanese translation candidates are identical for mobile "Eleven" vs web "eleven" and filter out numerals/katakana loans', async () => {
  const { getTranslationCandidates } = await import('../api.js?v=20270101_ignore_parens_translate');
  const origFetch = globalThis.fetch;

  const queriesSeen = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      queriesSeen.push(`jotoba:${body.query}`);
      if (body.query === 'eleven') {
        return {
          ok: true,
          json: async () => ({
            words: [
              { reading: { kanji: '十一', kana: 'じゅういち' }, common: true, senses: [{ glosses: ['eleven', '11'], misc: null }] },
              { reading: { kana: 'イレブン' }, common: true, senses: [{ glosses: ['eleven'], misc: null }] },
              { reading: { kanji: '十二', kana: 'じゅうに' }, common: true, senses: [{ glosses: ['twelve', '12'], misc: null }] }
            ]
          })
        };
      }
      if (body.query === 'taxi') {
        return {
          ok: true,
          json: async () => ({
            words: [
              { reading: { kanji: '円タク', kana: 'えんタク' }, common: false, senses: [{ glosses: ['taxi'], misc: null }] },
              { reading: { kana: 'タクシー' }, common: true, senses: [{ glosses: ['taxi'], misc: null }] }
            ]
          })
        };
      }
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      queriesSeen.push(`gtx:${q}`);
      if (q === 'eleven') {
        return { ok: true, json: async () => [[['11', 'eleven']], [['', ['十一', 'イレブン']]]] };
      }
      if (q === 'taxi') {
        return { ok: true, json: async () => [[['タクシー', 'taxi']], []] };
      }
      return { ok: true, json: async () => [[['Apple（アップル）', q]], []] };
    }
    throw new Error(`Unexpected fetch URL in Japanese candidate test: ${url}`);
  };

  try {
    const mobileRes = await getTranslationCandidates('Eleven', 'ja', 'en');
    const webRes = await getTranslationCandidates('eleven', 'ja', 'en');

    assert.deepEqual(mobileRes, ['十一', 'じゅういち']);
    assert.deepEqual(webRes, ['十一', 'じゅういち']);
    assert.ok(!mobileRes.includes('11'), 'Must not suggest Arabic numeral 11');
    assert.ok(!mobileRes.includes('イレブン'), 'Must not suggest katakana loanword when native Japanese exists');
    assert.ok(queriesSeen.every(q => !q.includes('Eleven')), 'Single title-cased word must be normalized to lowercase');

    // Genuine katakana-only Japanese word still returns its katakana form #1 (dropping rare non-common kanji)
    const taxiRes = await getTranslationCandidates('Taxi', 'ja', 'en');
    assert.deepEqual(taxiRes, ['タクシー']);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('14. normalizeJapaneseSpeechText maps mispronounced standalone numeral kanji to standard hiragana readings', async () => {
  const { normalizeJapaneseSpeechText, getCachedJapaneseHiragana } = await import('../api.js?v=20270101_ignore_parens_translate');
  assert.equal(normalizeJapaneseSpeechText('八'), 'はち');
  assert.equal(normalizeJapaneseSpeechText('三'), 'さん');
  assert.equal(normalizeJapaneseSpeechText('四'), 'よん');
  assert.equal(normalizeJapaneseSpeechText('七'), 'なな');
  assert.equal(normalizeJapaneseSpeechText('九'), 'きゅう');
  assert.equal(normalizeJapaneseSpeechText('十四'), 'じゅうよん');
  assert.equal(normalizeJapaneseSpeechText('十七'), 'じゅうなな');
  assert.equal(normalizeJapaneseSpeechText('十九'), 'じゅうきゅう');
  assert.equal(normalizeJapaneseSpeechText('二十四'), 'にじゅうよん');
  assert.equal(normalizeJapaneseSpeechText('百'), 'ひゃく');
  assert.equal(normalizeJapaneseSpeechText('千'), 'せん');
  assert.equal(normalizeJapaneseSpeechText('八百'), 'はっぴゃく');
  assert.equal(normalizeJapaneseSpeechText('三千'), 'さんぜん');
  // Auto Hiragana matches TTS exactly for compound numbers too
  assert.equal(getCachedJapaneseHiragana('十四'), 'じゅうよん');
  assert.equal(getCachedJapaneseHiragana('十七'), 'じゅうなな');
  assert.equal(getCachedJapaneseHiragana('十九'), 'じゅうきゅう');
  // Non-standalone compounds and idioms stay untouched so TTS reads them naturally
  assert.equal(normalizeJapaneseSpeechText('八つ'), '八つ');
  assert.equal(normalizeJapaneseSpeechText('八百屋'), '八百屋');
  assert.equal(normalizeJapaneseSpeechText('万一'), '万一');
  assert.equal(normalizeJapaneseSpeechText('食べる'), '食べる');
});

test('15. Per-language Auto Romanisation works for Japanese and all languages and respects global override', async () => {
  const {
    shouldAutoRomaniseLanguage,
    setLanguageAutoRomanisationPref,
    getLanguageAutoRomanisationPref,
    updateAppSettings,
    fetchWordRomanisation
  } = await import('../api.js?v=20270101_ignore_parens_translate');
  if (!globalThis.window.dispatchEvent) globalThis.window.dispatchEvent = () => {};
  ls.clear();

  // Default OFF per language
  assert.equal(getLanguageAutoRomanisationPref('ja'), false);
  assert.equal(shouldAutoRomaniseLanguage('ja'), false);
  assert.equal(shouldAutoRomaniseLanguage('ko'), false);
  assert.equal(shouldAutoRomaniseLanguage('km'), false);

  // Enable specifically for Japanese without affecting Korean or Khmer
  setLanguageAutoRomanisationPref('ja', true);
  assert.equal(getLanguageAutoRomanisationPref('ja'), true);
  assert.equal(shouldAutoRomaniseLanguage('ja'), true);
  assert.equal(shouldAutoRomaniseLanguage('ko'), false);
  assert.equal(shouldAutoRomaniseLanguage('km'), false);

  // Global overrides take precedence across all languages
  updateAppSettings({ globalAutoRomOverride: 'force_on' });
  assert.equal(shouldAutoRomaniseLanguage('ko'), true);
  assert.equal(shouldAutoRomaniseLanguage('ru'), true);

  updateAppSettings({ globalAutoRomOverride: 'force_off' });
  assert.equal(shouldAutoRomaniseLanguage('ja'), false);

  updateAppSettings({ globalAutoRomOverride: 'inherit' });
  assert.equal(shouldAutoRomaniseLanguage('ja'), true);

  // fetchWordRomanisation returns lowercase romaji from Google dt=rm and skips pure ASCII Latin
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => [[['eleven', '十一', null, 'Jū ichi']]]
  });
  try {
    assert.equal(await fetchWordRomanisation('十一', 'ja'), 'jū ichi');
    assert.equal(await fetchWordRomanisation('de appel', 'nl'), '');
  } finally {
    globalThis.fetch = origFetch;
  }
  ls.clear();
});

test('16. Japanese Auto Hiragana and Auto Romanisation work independently and together', async () => {
  const {
    shouldAutoHiraganaJapanese,
    setJapaneseAutoHiraganaPref,
    setLanguageAutoRomanisationPref,
    romajiToHiragana,
    fetchJapaneseHiragana,
    fetchAutoPronunciation
  } = await import('../api.js?v=20270101_ignore_parens_translate');
  if (!globalThis.window.dispatchEvent) globalThis.window.dispatchEvent = () => {};
  ls.clear();

  // romajiToHiragana fallback accuracy
  assert.equal(romajiToHiragana('jū ichi'), 'じゅういち');
  assert.equal(romajiToHiragana('taberu'), 'たべる');
  assert.equal(romajiToHiragana('eki wa dokodesu ka'), 'えきわどこですか');
  assert.equal(romajiToHiragana('chotto'), 'ちょっと');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      if (body.query === '果物') {
        return {
          ok: true,
          json: async () => ({
            words: [{ reading: { kanji: '果物', kana: 'くだもの' }, common: true }]
          })
        };
      }
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      const map = { '果物': 'Kudamono', 'りんご': 'Ringo', '八': 'Hachi', 'マジうける': 'Maji ukeru' };
      return {
        ok: true,
        json: async () => [[[q, q, null, map[q] || '']]]
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    assert.equal(shouldAutoHiraganaJapanese(), false);
    assert.equal(await fetchAutoPronunciation('果物', 'ja'), '');

    // 1) Auto Hiragana ONLY
    setJapaneseAutoHiraganaPref(true);
    assert.equal(shouldAutoHiraganaJapanese(), true);
    assert.equal(await fetchJapaneseHiragana('八'), 'はち');
    assert.equal(await fetchJapaneseHiragana('マジうける'), 'まじうける');
    assert.equal(await fetchJapaneseHiragana('コーヒー'), 'こーひー');
    assert.equal(await fetchAutoPronunciation('果物', 'ja'), 'くだもの');
    assert.equal(await fetchAutoPronunciation('マジうける', 'ja'), 'まじうける');
    assert.equal(await fetchAutoPronunciation('りんご', 'ja'), '', 'Pure hiragana should not repeat itself');

    // 2) Both Auto Hiragana AND Auto Romanisation (hiragana followed by romaji in brackets)
    setLanguageAutoRomanisationPref('ja', true);
    assert.equal(await fetchAutoPronunciation('果物', 'ja'), 'くだもの (kudamono)');
    assert.equal(await fetchAutoPronunciation('マジうける', 'ja'), 'まじうける (maji ukeru)');
    assert.equal(await fetchAutoPronunciation('りんご', 'ja'), '(ringo)');

    // 3) Auto Romanisation ONLY
    setJapaneseAutoHiraganaPref(false);
    assert.equal(await fetchAutoPronunciation('果物', 'ja'), '(kudamono)');
  } finally {
    globalThis.fetch = origFetch;
    ls.clear();
  }
});

test('17. renderDeckWordsScreen renders without TDZ crash when Japanese Auto Hiragana/Romanisation are enabled and hydrates readings', async () => {
  const { setJapaneseAutoHiraganaPref, setLanguageAutoRomanisationPref } = await import('../api.js?v=20270101_ignore_parens_translate');
  const { renderDeckWordsScreen } = await import('../screens/deck-words.js?v=20270101_ignore_parens_translate');
  if (!globalThis.window.dispatchEvent) globalThis.window.dispatchEvent = () => {};
  ls.clear();
  ls.set('vocab_tracker_local_data', JSON.stringify({
    languages: [{ code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 0 }],
    decks: { ja: [{ deckId: 'numbers', name: 'Numbers', icon: '🔢', langCode: 'ja', order: 0 }] },
    words: { ja: [{ wordId: 'w15', studyWord: '十五', baseWord: 'fifteen', pronunciation: '', langCode: 'ja', deckId: 'numbers', order: 0 }] }
  }));
  setJapaneseAutoHiraganaPref(true);
  setLanguageAutoRomanisationPref('ja', true);
  globalThis.window.location.hash = '#/languages/ja/decks/numbers';

  const autoPronEl = {
    textContent: '',
    style: { display: 'none' },
    classList: { add: () => {}, remove: () => {} },
    setAttribute: () => {},
    removeAttribute: () => {}
  };
  let editTriggerBound = false;
  const mockContainer = {
    innerHTML: '',
    querySelector: (sel) => (sel === '[data-auto-pron-id="w15"]' ? autoPronEl : null),
    querySelectorAll: (sel) => {
      if (sel === '.edit-word-btn, .edit-word-trigger') {
        return [{ addEventListener: (ev) => { if (ev === 'click') editTriggerBound = true; } }];
      }
      return [];
    }
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      return {
        ok: true,
        json: async () => ({ words: [{ reading: { kanji: '十五', kana: 'じゅうご' }, common: true }] })
      };
    }
    if (String(url).includes('translate.googleapis.com')) {
      return { ok: true, json: async () => [[['fifteen', '十五', null, 'Jūgo']]] };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    // Must not throw ReferenceError on autoPronRunId before binding click handlers
    renderDeckWordsScreen(mockContainer, { code: 'ja', deckId: 'numbers' });
    assert.equal(editTriggerBound, true, 'Word click handler must be bound even when auto-pronunciation is enabled');
    assert.match(mockContainer.innerHTML, /title="Open kanji modal"/, 'Kanji study word should have Open kanji modal tooltip');
    assert.match(mockContainer.innerHTML, /title="Open hiragana modal"/, 'Hiragana reading pill should have Open hiragana modal tooltip');
    assert.doesNotMatch(mockContainer.innerHTML, /title="Edit Word \(Click to edit\)"/, 'Japanese word row should not show Edit Word tooltip');
    // Allow async hydration microtasks to complete
    await new Promise(r => setTimeout(r, 20));
    assert.equal(autoPronEl.textContent, 'じゅうご (jūgo)');
    assert.equal(autoPronEl.style.display, '');
  } finally {
    globalThis.fetch = origFetch;
    ls.clear();
  }
});

test('18. Separate reading overrides (hiragana/romanisation) work cleanly and stay independent of personal notes', async () => {
  const { getWordListReadingDisplay, fetchWordListReading, setJapaneseAutoHiraganaPref, setLanguageAutoRomanisationPref } = await import('../api.js?v=20270101_ignore_parens_translate');
  if (!globalThis.window.dispatchEvent) globalThis.window.dispatchEvent = () => {};
  ls.clear();

  // Word with manual reading overrides (e.g. homograph 辛い = tsurai "painful") AND a personal note
  const homograph = {
    wordId: 'w-tsurai',
    studyWord: '辛い',
    baseWord: 'painful',
    hiragana: 'つらい',
    romanisation: 'tsurai',
    pronunciation: 'also read karai when meaning spicy'
  };

  // Both ON: uses manual overrides, never needs network hydration
  setJapaneseAutoHiraganaPref(true);
  setLanguageAutoRomanisationPref('ja', true);
  assert.deepEqual(getWordListReadingDisplay(homograph, 'ja'), {
    text: 'つらい (tsurai)',
    needsHydrate: false,
    needsHiraHydrate: false,
    needsRomHydrate: false
  });
  assert.equal(await fetchWordListReading(homograph, 'ja'), 'つらい (tsurai)');

  // Auto Hiragana ON, Auto Romanisation OFF: shows hiragana override only
  setLanguageAutoRomanisationPref('ja', false);
  assert.equal(getWordListReadingDisplay(homograph, 'ja').text, 'つらい');

  // Auto Hiragana OFF, Auto Romanisation ON: shows bracketed romaji override only
  setJapaneseAutoHiraganaPref(false);
  setLanguageAutoRomanisationPref('ja', true);
  assert.equal(getWordListReadingDisplay(homograph, 'ja').text, '(tsurai)');

  // Both OFF: hides reading pill completely (while word.pronunciation note stays intact)
  setLanguageAutoRomanisationPref('ja', false);
  assert.equal(getWordListReadingDisplay(homograph, 'ja').text, '');
  assert.equal(homograph.pronunciation, 'also read karai when meaning spicy');

  // Word with NO overrides falls back to instant numeral hiragana / async romaji hydration
  setJapaneseAutoHiraganaPref(true);
  const autoWord = { wordId: 'w-14', studyWord: '十四', baseWord: 'fourteen', pronunciation: '' };
  assert.equal(getWordListReadingDisplay(autoWord, 'ja').text, 'じゅうよん');
  assert.equal(getWordListReadingDisplay(autoWord, 'ja').needsHydrate, false);
  ls.clear();
});

test('19. English cardinal numbers resolve cleanly to exact Japanese Kanji + Hiragana without broken の or dictionary typos', async () => {
  const {
    parseEnglishCardinalNumber,
    intToJapaneseKanji,
    getTranslationCandidates
  } = await import('../api.js?v=20270101_ignore_parens_translate');

  assert.equal(parseEnglishCardinalNumber('thirty'), 30);
  assert.equal(parseEnglishCardinalNumber('Twenty-One'), 21);
  assert.equal(parseEnglishCardinalNumber('seventy'), 70);
  assert.equal(parseEnglishCardinalNumber('three hundred and five'), 305);
  assert.equal(parseEnglishCardinalNumber('ten thousand'), 10000);
  assert.equal(parseEnglishCardinalNumber('30'), 30);
  assert.equal(parseEnglishCardinalNumber('thirty minutes'), null);
  assert.equal(parseEnglishCardinalNumber('one day'), null);
  assert.equal(parseEnglishCardinalNumber('a'), null);

  assert.equal(intToJapaneseKanji(30), '三十');
  assert.equal(intToJapaneseKanji(70), '七十');
  assert.equal(intToJapaneseKanji(21), '二十一');
  assert.equal(intToJapaneseKanji(305), '三百五');
  assert.equal(intToJapaneseKanji(10000), '一万');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      if (body.query === 'thirty') {
        return { ok: true, json: async () => ({ words: [{ reading: { kanji: '３０', kana: 'さんじゅう' }, common: true, senses: [{ glosses: ['thirty', '30'], misc: null }] }] }) };
      }
      if (body.query === 'seventy') {
        return { ok: true, json: async () => ({ words: [{ reading: { kanji: '７０', kana: 'ななじゅう' }, common: false, senses: [{ glosses: ['seventy', '70'], misc: null }] }] }) };
      }
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      if (q === 'thirty') {
        return { ok: true, json: async () => [[['30', 'thirty']], [['', ['三十の']]]] };
      }
      if (q === 'seventy') {
        return { ok: true, json: async () => [[['70', 'seventy']], [['', ['匕十']]]] };
      }
      if (q === 'twenty one') {
        return { ok: true, json: async () => [[['21', 'twenty one']], null] };
      }
      return { ok: true, json: async () => [[['', q]], null] };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    assert.deepEqual(await getTranslationCandidates('thirty', 'ja', 'en'), ['三十', 'さんじゅう']);
    assert.deepEqual(await getTranslationCandidates('seventy', 'ja', 'en'), ['七十', 'ななじゅう']);
    assert.deepEqual(await getTranslationCandidates('twenty one', 'ja', 'en'), ['二十一', 'にじゅういち']);
    assert.deepEqual(await getTranslationCandidates('ten thousand', 'ja', 'en'), ['一万', 'いちまん', '万', 'まん']);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('20. Small kana explanations cover letter modal and contextual word modal notes (っ/ッ, ゃゅょ, small vowels, ー)', async () => {
  const {
    getJapaneseSmallKanaLetterInfo,
    getJapaneseWordModifierNotes
  } = await import('../components/japanese-word-modal.js?v=20270101_ignore_parens_translate');

  // Letter modal info by base char or small char
  const tsuInfo = getJapaneseSmallKanaLetterInfo('つ');
  assert.equal(tsuInfo.smallChar, 'っ');
  assert.match(tsuInfo.description, /doubles the following consonant/i);
  assert.deepEqual(getJapaneseSmallKanaLetterInfo('っ'), tsuInfo);

  const yoInfo = getJapaneseSmallKanaLetterInfo('よ');
  assert.equal(yoInfo.smallChar, 'ょ');
  assert.match(yoInfo.description, /single syllable/i);

  const katIInfo = getJapaneseSmallKanaLetterInfo('イ');
  assert.equal(katIInfo.smallChar, 'ィ');
  assert.match(katIInfo.description, /ティ/);

  assert.equal(getJapaneseSmallKanaLetterInfo('か'), null);

  // Word modal contextual notes
  const chottoNotes = getJapaneseWordModifierNotes('ちょっと');
  assert.equal(chottoNotes.length, 2);
  assert.equal(chottoNotes[0].char, 'ょ');
  assert.match(chottoNotes[0].text, /ちょ \(cho\)/);
  assert.equal(chottoNotes[1].char, 'っ');
  assert.match(chottoNotes[1].text, /と → tto/);

  const itchiNotes = getJapaneseWordModifierNotes('いっち');
  assert.equal(itchiNotes.length, 1);
  assert.match(itchiNotes[0].text, /ち → tchi/);

  const juuyonNotes = getJapaneseWordModifierNotes('じゅうよん');
  assert.equal(juuyonNotes.length, 1);
  assert.match(juuyonNotes[0].text, /じゅ \(ju\)/);

  const partyNotes = getJapaneseWordModifierNotes('パーティー');
  assert.equal(partyNotes.length, 3);
  assert.match(partyNotes[0].text, /パー \(pā\)/);
  assert.match(partyNotes[1].text, /ティ \(ti\)/);
  assert.match(partyNotes[2].text, /ティー \(tī\)/);

  assert.deepEqual(getJapaneseWordModifierNotes('さくら'), []);
});

test('21. buildKanjiOriginContext separates visual Shape & Parts from On\'yomi sound clues', async () => {
  const { buildKanjiOriginContext } = await import('../screens/kanji.js?v=20270101_ignore_parens_translate');
  const { JINMEIYO_LIST } = await import('../scripts/data/kanji-jinmeiyo-data.js?v=20270101_ignore_parens_translate');

  // 嬉 = 女 (woman) + 喜 (rejoice) in Shape & Parts; shared On'yomi き goes in On'yomi section
  const ureshii = JINMEIYO_LIST.find(k => k.k === '嬉');
  const ureshiiCtx = buildKanjiOriginContext(ureshii, kanjiLookup.byChar);
  assert.equal(ureshiiCtx.kind, 'compound');
  assert.match(ureshiiCtx.bodyHtml, /女/);
  assert.match(ureshiiCtx.bodyHtml, /喜/);
  assert.doesNotMatch(ureshiiCtx.bodyHtml, /On'yomi|Old Chinese|Phono-semantic/i);
  assert.match(ureshiiCtx.onSoundClueHtml, /shares.*き.*ki.*with.*喜/);

  // 鯨 = 魚 (fish) + 京 (capital) in Shape & Parts; voiced On'yomi けい -> げい goes in On'yomi section
  const whale = kanjiLookup.byChar.get('鯨');
  const whaleCtx = buildKanjiOriginContext(whale, kanjiLookup.byChar);
  assert.match(whaleCtx.bodyHtml, /魚/);
  assert.match(whaleCtx.bodyHtml, /京/);
  assert.match(whaleCtx.onSoundClueHtml, /voiced from.*京.*けい.*げい/);

  // 村 = 木 (wood) + 寸 (measurement) — no shared Japanese On'yomi, so no On'yomi sound clue
  const villageCtx = buildKanjiOriginContext(kanjiLookup.byChar.get('村'), kanjiLookup.byChar);
  assert.match(villageCtx.bodyHtml, /木/);
  assert.match(villageCtx.bodyHtml, /寸/);
  assert.equal(villageCtx.onSoundClueHtml, '');

  // 山 -> Picture Origin badge, strips "Pictograph of" prefix
  const mtnCtx = buildKanjiOriginContext(kanjiLookup.byChar.get('山'), kanjiLookup.byChar);
  assert.equal(mtnCtx.kind, 'pictograph');
  assert.equal(mtnCtx.badge, 'Picture Origin');
  assert.doesNotMatch(mtnCtx.bodyHtml, /^<p[^>]*>Pictograph/i);
});

test('22. Standalone Kun\'yomi kanji like 私 (watashi) speak their native word across TTS, word modal, and Kanji modal', async () => {
  await ensureJapaneseReadingTypesLoaded();
  const { normalizeJapaneseSpeechText, fetchJapaneseHiragana } = await import('../api.js?v=20270101_ignore_parens_translate');
  const { getPreferredReadingInfo } = await import('../screens/kanji.js?v=20270101_ignore_parens_translate');

  // 1. Direct TTS normalization maps ambiguous standalone kanji (e.g. 私 -> わたし instead of し)
  assert.equal(normalizeJapaneseSpeechText('私'), 'わたし');
  assert.equal(normalizeJapaneseSpeechText('魚'), 'さかな');
  assert.equal(normalizeJapaneseSpeechText('水'), 'みず');
  assert.equal(normalizeJapaneseSpeechText('人'), 'ひと');
  assert.equal(normalizeJapaneseSpeechText('車'), 'くるま');
  assert.equal(normalizeJapaneseSpeechText('何'), 'なに');
  // Compounds stay untouched unless cached
  assert.equal(normalizeJapaneseSpeechText('私立'), '私立');

  // Cached hiragana lookup from prior hydration is also used for TTS
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      if (body.query === '果物') {
        return { ok: true, json: async () => ({ words: [{ reading: { kanji: '果物', kana: 'くだもの' }, common: true }] }) };
      }
    }
    return { ok: true, json: async () => ({ words: [] }) };
  };
  try {
    assert.equal(await fetchJapaneseHiragana('果物'), 'くだもの');
    assert.equal(normalizeJapaneseSpeechText('果物'), 'くだもの');
  } finally {
    globalThis.fetch = origFetch;
  }

  // 2. Word modal character tile speaks contextually: 私 alone -> わたし, 私 in 私立 -> し
  const watashiTokens = parseJapaneseWordTokens('私', kanjiLookup);
  assert.equal(watashiTokens[0].char, '私');
  assert.equal(watashiTokens[0].readingType, 'k');
  assert.equal(watashiTokens[0].speakText, 'わたし');

  const shiritsuTokens = parseJapaneseWordTokens('私立', kanjiLookup);
  assert.equal(shiritsuTokens[0].char, '私');
  assert.equal(shiritsuTokens[0].readingType, 'o');
  assert.equal(shiritsuTokens[0].speakText, 'し');

  const sakanaTokens = parseJapaneseWordTokens('魚', kanjiLookup);
  assert.equal(sakanaTokens[0].speakText, 'さかな');

  // 3. Kanji modal primary speaker prefers standalone Kun'yomi for standalone Kun words,
  //    while keeping On'yomi for standalone On'yomi words like 本 (ほん) and 駅 (えき).
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('私')).clean, 'わたし');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('私')).type, 'kun');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('魚')).clean, 'さかな');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('水')).clean, 'みず');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('人')).clean, 'ひと');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('本')).clean, 'ほん');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('本')).type, 'on');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('駅')).clean, 'えき');
  assert.equal(getPreferredReadingInfo(kanjiLookup.byChar.get('駅')).type, 'on');
});

test('23. Add Word auto-translate options provide exact bracketed hiragana hints for Japanese kanji and katakana candidates', async () => {
  const { getTranslationCandidates, getJapaneseCandidateHint } = await import('../api.js?v=20270101_ignore_parens_translate');
  const origFetch = globalThis.fetch;

  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      if (body.query === 'painful') {
        return {
          ok: true,
          json: async () => ({
            words: [
              { reading: { kanji: '辛い', kana: 'つらい' }, common: true, senses: [{ glosses: ['painful', 'bitter'], misc: null }] }
            ]
          })
        };
      }
      if (body.query === 'spicy') {
        return {
          ok: true,
          json: async () => ({
            words: [
              { reading: { kanji: '辛い', kana: 'からい' }, common: true, senses: [{ glosses: ['spicy', 'hot'], misc: null }] }
            ]
          })
        };
      }
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      if (q === 'painful') return { ok: true, json: async () => [[['辛い', 'painful']], []] };
      if (q === 'spicy') return { ok: true, json: async () => [[['辛い', 'spicy']], []] };
      return { ok: true, json: async () => [[['', q]], []] };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    // Sense-aware homograph hints: "painful" -> 辛い (つらい), "spicy" -> 辛い (からい)
    const painfulCandidates = await getTranslationCandidates('painful', 'ja', 'en');
    assert.ok(painfulCandidates.includes('辛い'));
    assert.equal(getJapaneseCandidateHint('辛い'), 'つらい');
    assert.equal(getJapaneseCandidateHint('つらい'), '', 'Pure hiragana candidates should not repeat themselves in brackets');

    const spicyCandidates = await getTranslationCandidates('spicy', 'ja', 'en');
    assert.ok(spicyCandidates.includes('辛い'));
    assert.equal(getJapaneseCandidateHint('辛い'), 'からい');

    // Numbers, standalone kanji, and katakana resolve synchronously too
    assert.equal(getJapaneseCandidateHint('三十'), 'さんじゅう');
    assert.equal(getJapaneseCandidateHint('私'), 'わたし');
    assert.equal(getJapaneseCandidateHint('タクシー'), 'たくしー');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('24. Clock times and months promote Kanji numerals (二時 before 2時) and avoid archaic Jotoba readings like ふたとき', async () => {
  const {
    getTranslationCandidates,
    replaceArabicDigitsWithJapaneseKanji,
    getCachedJapaneseHiragana,
    fetchJapaneseHiragana,
    getCachedWordRomanisation,
    normalizeJapaneseSpeechText,
    getJapaneseCandidateHint
  } = await import('../api.js?v=20270101_ignore_parens_translate');

  // 1. Arabic/full-width digits in Japanese counter compounds convert cleanly to Kanji while preserving decimals/years/colons
  assert.equal(replaceArabicDigitsWithJapaneseKanji('2時'), '二時');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('２時'), '二時');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('12時'), '十二時');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('5分'), '五分');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('24時間'), '二十四時間');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('2:30'), '2:30');
  assert.equal(replaceArabicDigitsWithJapaneseKanji('2026年'), '2026年');

  // 2. Clock times & months resolve deterministically to standard modern readings (even if stale cache had ふたとき)
  ls.set('vocab_ja_hiragana_cache_v1', JSON.stringify({ '二時': 'ふたとき', '四時': 'しじ' }));
  assert.equal(getCachedJapaneseHiragana('二時'), 'にじ');
  assert.equal(await fetchJapaneseHiragana('二時'), 'にじ');
  assert.equal(normalizeJapaneseSpeechText('二時'), 'にじ');
  assert.equal(getCachedWordRomanisation('二時', 'ja'), 'niji');
  assert.equal(getJapaneseCandidateHint('二時'), 'にじ');
  assert.equal(getJapaneseCandidateHint('2時'), 'にじ');

  assert.equal(getCachedJapaneseHiragana('四時'), 'よじ');
  assert.equal(getCachedWordRomanisation('四時', 'ja'), 'yoji');
  assert.equal(getCachedJapaneseHiragana('七時'), 'しちじ');
  assert.equal(getCachedJapaneseHiragana('九時'), 'くじ');
  assert.equal(getCachedJapaneseHiragana('二時半'), 'にじはん');
  assert.equal(getCachedJapaneseHiragana('午後四時'), 'ごごよじ');
  assert.equal(getCachedJapaneseHiragana('四月'), 'しがつ');
  assert.equal(getCachedJapaneseHiragana('九月'), 'くがつ');

  // 3. "two o'clock" and "four o'clock" offer Kanji first (二時, 四時) even when Google returns Arabic digits (2時, 4時)
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      if (q === "two o'clock") return { ok: true, json: async () => [[['2時', q]], [['noun', ['二時']]]] };
      if (q === "four o'clock") return { ok: true, json: async () => [[['4時', q]], []] };
      if (q === 'five minutes') return { ok: true, json: async () => [[['5分', q]], []] };
      return { ok: true, json: async () => [[['', q]], []] };
    }
    return { ok: false, json: async () => ({}) };
  };
  try {
    assert.deepEqual(await getTranslationCandidates("two o'clock", 'ja', 'en'), ['二時', '2時']);
    assert.deepEqual(await getTranslationCandidates("four o'clock", 'ja', 'en'), ['四時', '4時']);
    assert.deepEqual(await getTranslationCandidates('five minutes', 'ja', 'en'), ['五分', '5分']);
  } finally {
    globalThis.fetch = origFetch;
    ls.clear();
  }
});

test('25. Parenthetical notes in Add Word input are ignored when translating', async () => {
  const { stripParentheticalForTranslation, getTranslationCandidates } = await import('../api.js?v=20270101_ignore_parens_translate');

  assert.equal(stripParentheticalForTranslation('you (informal)'), 'you');
  assert.equal(stripParentheticalForTranslation('you (inf'), 'you');
  assert.equal(stripParentheticalForTranslation('you ()'), 'you');
  assert.equal(stripParentheticalForTranslation("two o'clock (2pm)"), "two o'clock");
  assert.equal(stripParentheticalForTranslation('hot (spicy) (food)'), 'hot');
  assert.equal(stripParentheticalForTranslation('eat（polite）'), 'eat');
  assert.equal(stripParentheticalForTranslation('(only note)'), '');

  const queriesSeen = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('jotoba.de')) {
      const body = JSON.parse(options.body || '{}');
      queriesSeen.push(body.query);
      if (body.query === 'you') {
        return {
          ok: true,
          json: async () => ({
            words: [
              { reading: { kanji: '君', kana: 'きみ' }, common: true, senses: [{ glosses: ['you'], misc: null }] }
            ]
          })
        };
      }
      return { ok: true, json: async () => ({ words: [] }) };
    }
    if (String(url).includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q');
      queriesSeen.push(q);
      if (q === 'you') return { ok: true, json: async () => [[['あなた', 'you']], []] };
      return { ok: true, json: async () => [[['', q]], []] };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    const res = await getTranslationCandidates('you (informal)', 'ja', 'en');
    assert.deepEqual(res, ['君', 'あなた', 'きみ']);
    assert.ok(queriesSeen.every(q => q === 'you'), `Expected only 'you' to be queried, got: ${JSON.stringify(queriesSeen)}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});
