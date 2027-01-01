import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser globals for importing api.js in Node
function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    _dump: () => map
  };
}

let activeStorage = createMemoryStorage();
globalThis.localStorage = {
  getItem: (k) => activeStorage.getItem(k),
  setItem: (k, v) => activeStorage.setItem(k, v),
  removeItem: (k) => activeStorage.removeItem(k),
  clear: () => activeStorage.clear()
};
globalThis.window = {
  location: { hash: '#/languages/km/decks/inbox', hostname: 'monogenesis.org' },
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.document = {
  documentElement: { lang: 'en' },
  querySelectorAll: () => [],
  querySelector: () => null
};
if (!globalThis.navigator) {
  globalThis.navigator = { language: 'en-US' };
}

// Simulated DynamoDB-like Cloud Backend
let globalWordSeq = 1;
function createMockCloud() {
  const state = {
    languages: [{ code: 'km', name: 'Khmer', flag: '🇰🇭', order: 0 }],
    decks: {
      km: [
        { deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: 'km', order: 0 },
        { deckId: 'fruits', name: 'Fruits', icon: '🍏', langCode: 'km', order: 1 },
        { deckId: 'all', name: 'All', icon: '📚', langCode: 'km', order: 2 }
      ]
    },
    deletedDeckIds: { km: [] },
    words: { km: [] },
    trash: { km: [] },
    profile: { scriptsProgress: {} },
    offline: false,
    onBeforeGetWords: null,
    addPostCount: 0
  };

  async function mockFetch(url, options = {}) {
    if (state.offline) {
      throw new Error('Network offline');
    }
    const method = (options.method || 'GET').toUpperCase();
    const u = new URL(url);
    const body = options.body ? JSON.parse(options.body) : {};

    const jsonResponse = (data, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => data
    });

    if (url.startsWith(CONFIG.API_ENDPOINTS.languages)) {
      if (method === 'GET') return jsonResponse({ languages: state.languages });
      if (method === 'POST' && body.action === 'add') {
        if (!state.languages.find(l => l.code === body.code)) {
          state.languages.push({ code: body.code, name: body.name, flag: body.flag, order: state.languages.length });
        }
        return jsonResponse({ languages: state.languages });
      }
    }

    if (url.startsWith(CONFIG.API_ENDPOINTS.decks)) {
      const lang = u.searchParams.get('langCode') || body.langCode || 'km';
      if (method === 'GET') {
        return jsonResponse({
          decks: state.decks[lang] || [],
          deletedDeckIds: state.deletedDeckIds[lang] || []
        });
      }
      if (method === 'POST') {
        return jsonResponse({ deck: body });
      }
    }

    if (url.startsWith(CONFIG.API_ENDPOINTS.profile)) {
      if (method === 'POST' && body.scriptsProgress && typeof body.scriptsProgress === 'object') {
        state.profile.scriptsProgress = {
          ...(state.profile.scriptsProgress || {}),
          ...body.scriptsProgress
        };
      }
      return jsonResponse({ profile: { scriptsProgress: { ...(state.profile.scriptsProgress || {}) } } });
    }

    if (url.startsWith(CONFIG.API_ENDPOINTS.words)) {
      const lang = u.searchParams.get('langCode') || body.langCode || 'km';
      const deckId = u.searchParams.get('deckId') || body.deckId || 'all';
      if (!state.words[lang]) state.words[lang] = [];
      if (!state.trash[lang]) state.trash[lang] = [];

      if (method === 'GET') {
        if (typeof state.onBeforeGetWords === 'function') {
          const hook = state.onBeforeGetWords;
          state.onBeforeGetWords = null;
          await hook();
        }
        const active = state.words[lang].filter(w => deckId === 'all' || w.deckId === deckId);
        const deletedWords = deckId === 'all'
          ? state.trash[lang].map(t => ({ wordId: t.wordId, studyWord: t.studyWord, deletedAt: t.deletedAt }))
          : undefined;
        return jsonResponse(deletedWords ? { words: active, deletedWords } : { words: active });
      }

      if (method === 'POST') {
        if (body.action === 'add') {
          state.addPostCount++;
          const wordId = body.wordId || crypto.randomUUID();
          const now = new Date().toISOString();
          const newWord = {
            wordId,
            studyWord: body.studyWord,
            baseWord: body.baseWord,
            pronunciation: body.pronunciation || '',
            langCode: lang,
            deckId: body.deckId || 'inbox',
            order: body.order ?? 0,
            createdAt: body.createdAt || now,
            updatedAt: now
          };
          state.words[lang].push(newWord);
          return jsonResponse({ word: newWord });
        }
        if (body.action === 'move') {
          const w = state.words[lang].find(x => x.wordId === body.wordId);
          if (w) {
            w.deckId = body.toDeckId;
            w.updatedAt = new Date().toISOString();
          }
          return jsonResponse({ word: w });
        }
        if (body.action === 'update') {
          const w = state.words[lang].find(x => x.wordId === body.wordId);
          if (w) {
            w.baseWord = body.baseWord;
            w.studyWord = body.studyWord;
            w.pronunciation = body.pronunciation || '';
            w.updatedAt = new Date().toISOString();
          }
          return jsonResponse({ word: w });
        }
      }

      if (method === 'DELETE') {
        const wordId = u.searchParams.get('wordId');
        const idx = state.words[lang].findIndex(w => w.wordId === wordId);
        if (idx !== -1) {
          const [removed] = state.words[lang].splice(idx, 1);
          state.trash[lang].push({
            ...removed,
            deckId: 'trash',
            isDeleted: true,
            deletedAt: new Date().toISOString()
          });
        }
        return jsonResponse({ message: 'Word archived to trash', archived: true, wordId });
      }
    }

    return jsonResponse({});
  }

  return { state, mockFetch };
}

const { CONFIG } = await import('../config.js');
const { Api, Auth, syncLocalToCloud, getLocalStore, saveLocalStore, getRecentStudyLanguages, recordLanguageUsage } = await import('../api.js');

function setupDevice(storage, tokenPayload = { sub: 'user1', exp: Math.floor(Date.now() / 1000) + 3600 }) {
  activeStorage = storage;
  Auth.signOut();
  const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64');
  const payload = Buffer.from(JSON.stringify(tokenPayload)).toString('base64');
  Auth.setToken(`${header}.${payload}.sig`);
  Auth.setUser({ email: 'andrew@example.com', name: 'Andrew' });
}

test('1. Offline add syncs to cloud and propagates to Device B', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  const deviceB = createMemoryStorage();

  // Device A goes offline and adds a word
  setupDevice(deviceA);
  cloud.state.offline = true;
  const added = await Api.addWord('km', 'inbox', 'water', 'ទឹក');
  assert.match(added.word.wordId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(added.word._isLocalOnly, true);

  // Device A comes back online and syncs
  cloud.state.offline = false;
  await syncLocalToCloud();
  assert.equal(cloud.state.words.km.length, 1);
  assert.equal(cloud.state.words.km[0].studyWord, 'ទឹក');

  // Device B syncs and receives the word
  setupDevice(deviceB);
  await syncLocalToCloud();
  const resB = await Api.getWords('km', 'inbox');
  assert.equal(resB.words.length, 1);
  assert.equal(resB.words[0].studyWord, 'ទឹក');
});

test('2. Offline delete stays deleted when coming back online', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  // Add word online
  const res = await Api.addWord('km', 'inbox', 'hello', 'សួស្តី');
  const wordId = res.word.wordId;
  assert.equal(cloud.state.words.km.length, 1);

  // Go offline and delete the word
  cloud.state.offline = true;
  await Api.deleteWord('km', 'inbox', wordId);
  assert.equal(getLocalStore().words.km.length, 0);

  // Come back online, run sync & getWords -> must NOT reappear!
  cloud.state.offline = false;
  await syncLocalToCloud();
  const afterSync = await Api.getWords('km', 'inbox');
  assert.equal(afterSync.words.length, 0);
  assert.equal(cloud.state.words.km.length, 0);
  assert.equal(cloud.state.trash.km.length, 1);
});

test('3. Cross-device delete: Device B with stale localStorage must NOT re-upload word deleted on Device A', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  const deviceB = createMemoryStorage();

  // Seed cloud word created earlier
  const createdAt = '2026-11-16T11:54:48.371Z';
  cloud.state.words.km.push({
    wordId: '53cfc3f6-6',
    studyWord: 'ចង់ទទួលបាន',
    baseWord: 'want to get',
    pronunciation: '',
    langCode: 'km',
    deckId: 'inbox',
    order: 0,
    createdAt,
    updatedAt: createdAt
  });

  // Both Device A and Device B sync and have it cached in localStorage
  setupDevice(deviceA);
  await syncLocalToCloud();
  setupDevice(deviceB);
  await syncLocalToCloud();
  assert.equal(getLocalStore().words.km.length, 1);

  // Device A deletes "ចង់ទទួលបាន"
  setupDevice(deviceA);
  await Api.deleteWord('km', 'inbox', '53cfc3f6-6');
  assert.equal(cloud.state.words.km.length, 0);
  assert.equal(cloud.state.trash.km.length, 1);

  // Now switch to Device B (which still has "ចង់ទទួលបាន" in its stale localStorage) and sync!
  setupDevice(deviceB);
  const addsBefore = cloud.state.addPostCount;
  await syncLocalToCloud();
  const wordsB = await Api.getWords('km', 'inbox');

  assert.equal(cloud.state.addPostCount, addsBefore, 'Device B must NOT re-upload deleted word');
  assert.equal(cloud.state.words.km.length, 0, 'Cloud must remain empty');
  assert.equal(wordsB.words.length, 0, 'Device B must remove the deleted word');
});

test('4. Cross-device additions merge cleanly without losing either device offline words', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  const deviceB = createMemoryStorage();

  // Both add different words offline
  setupDevice(deviceA);
  cloud.state.offline = true;
  await Api.addWord('km', 'inbox', 'apple', 'ផ្លែប៉ោម');

  setupDevice(deviceB);
  await Api.addWord('km', 'inbox', 'mango', 'ស្វាយ');

  // Both come online and sync
  cloud.state.offline = false;
  setupDevice(deviceA);
  await syncLocalToCloud();

  setupDevice(deviceB);
  await syncLocalToCloud();

  setupDevice(deviceA);
  await syncLocalToCloud();
  const finalA = await Api.getWords('km', 'all');
  const textsA = finalA.words.map(w => w.studyWord).sort();
  assert.deepEqual(textsA, ['ផ្លែប៉ោម', 'ស្វាយ']);
});

test('5. Intentional re-add after deletion is NOT blocked by old trash tombstone', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  const first = await Api.addWord('km', 'inbox', 'want to get', 'ចង់ទទួលបាន');
  await Api.deleteWord('km', 'inbox', first.word.wordId);
  await syncLocalToCloud();
  assert.equal(cloud.state.words.km.length, 0);

  // Wait 2ms so createdAt is strictly newer than deletedAt
  await new Promise(r => setTimeout(r, 5));

  // User intentionally adds the same word again
  await Api.addWord('km', 'inbox', 'want to get', 'ចង់ទទួលបាន');
  await syncLocalToCloud();
  const res = await Api.getWords('km', 'inbox');
  assert.equal(res.words.length, 1);
  assert.equal(res.words[0].studyWord, 'ចង់ទទួលបាន');
  assert.equal(cloud.state.words.km.length, 1);
});

test('6. Race condition: deleteWord called while syncLocalToCloud is in-flight does not resurrect word', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  const added = await Api.addWord('km', 'inbox', 'want to get', 'ចង់ទទួលបាន');
  const wordId = added.word.wordId;

  // Simulate user clicking Delete while syncLocalToCloud's GET /words is in-flight
  cloud.state.onBeforeGetWords = async () => {
    await Api.deleteWord('km', 'inbox', wordId);
  };

  await syncLocalToCloud();
  const storeAfter = getLocalStore();
  assert.equal(storeAfter.words.km.length, 0);
  assert.equal(cloud.state.words.km.length, 0);
});

test('7. Race condition: moveWord called while getWords is in-flight keeps word in destination deck', async () => {
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  const added = await Api.addWord('km', 'inbox', 'mango', 'ស្វាយ');
  const wordId = added.word.wordId;

  // Simulate moveWord happening mid-flight during GET /words?deckId=inbox
  cloud.state.onBeforeGetWords = async () => {
    await Api.moveWord('km', wordId, 'inbox', 'fruits');
  };

  const inboxRes = await Api.getWords('km', 'inbox');
  assert.equal(inboxRes.words.length, 0, 'Moved word must not bounce back into inbox');

  const fruitsRes = await Api.getWords('km', 'fruits');
  assert.equal(fruitsRes.words.length, 1);
  assert.equal(fruitsRes.words[0].studyWord, 'ស្វាយ');
});

test('8. Concurrent syncLocalToCloud (pull-to-refresh) awaits in-flight sync and uses cache: no-store', async () => {
  const cloud = createMockCloud();
  const seenCacheModes = [];
  let releaseGetWords;
  const getWordsGate = new Promise(resolve => { releaseGetWords = resolve; });

  globalThis.fetch = async (url, options = {}) => {
    seenCacheModes.push(options.cache);
    if (url.startsWith(CONFIG.API_ENDPOINTS.words) && (options.method || 'GET').toUpperCase() === 'GET') {
      await getWordsGate;
    }
    return cloud.mockFetch(url, options);
  };

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  cloud.state.words.km.push({
    wordId: 'cloud_pull_1',
    studyWord: 'ទឹក',
    baseWord: 'water',
    pronunciation: '',
    langCode: 'km',
    deckId: 'inbox',
    order: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  });

  // Start background sync
  const bgSync = syncLocalToCloud();
  // Immediately trigger pull-to-refresh sync while background sync is still awaiting GET /words
  let secondResolved = false;
  const pullSync = syncLocalToCloud().then(() => { secondResolved = true; });

  await new Promise(r => setTimeout(r, 10));
  assert.equal(secondResolved, false, 'Pull-to-refresh sync must wait for active sync instead of returning early');

  releaseGetWords();
  await Promise.all([bgSync, pullSync]);

  assert.equal(secondResolved, true);
  assert.equal(getLocalStore().words.km.length, 1, 'Local store must be updated by the time pull-to-refresh resolves');
  assert.ok(seenCacheModes.length > 0 && seenCacheModes.every(c => c === 'no-store'), 'All API requests must bypass HTTP cache with no-store');
});

test('9. New decks and words use UUIDv4 and preserve homonyms with the same studyWord', async () => {
  const UUID4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const deviceA = createMemoryStorage();
  setupDevice(deviceA);

  const createdDeck = await Api.addDeck('km', 'Directions', '🧭');
  assert.match(createdDeck.deck.deckId, UUID4_RE, 'Custom deckId must be RFC 4122 UUIDv4');

  const w1 = await Api.addWord('km', createdDeck.deck.deckId, 'south', 'ត្បូង');
  const w2 = await Api.addWord('km', createdDeck.deck.deckId, 'gem', 'ត្បូង');
  assert.match(w1.word.wordId, UUID4_RE, 'wordId must be RFC 4122 UUIDv4');
  assert.match(w2.word.wordId, UUID4_RE, 'wordId must be RFC 4122 UUIDv4');
  assert.notEqual(w1.word.wordId, w2.word.wordId);

  await syncLocalToCloud();
  const res = await Api.getWords('km', createdDeck.deck.deckId);
  assert.equal(res.words.length, 2, 'Both homonyms sharing studyWord ត្បូង must survive sync');
  assert.deepEqual(res.words.map(w => w.baseWord).sort(), ['gem', 'south']);

  // Deleting one homonym must not hide or delete the other
  await Api.deleteWord('km', createdDeck.deck.deckId, w2.word.wordId);
  await syncLocalToCloud();
  const afterDelete = await Api.getWords('km', createdDeck.deck.deckId);
  assert.equal(afterDelete.words.length, 1);
  assert.equal(afterDelete.words[0].baseWord, 'south');
});

test('10. Multi-language syncLocalToCloud never clobbers earlier languages with stale snapshots', async () => {
  const cloud = createMockCloud();
  cloud.state.languages = [
    { code: 'km', name: 'Khmer', flag: '🇰🇭', order: 0 },
    { code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 1 },
    { code: 'xh', name: 'Xhosa', flag: '🇿🇦', order: 2 }
  ];
  cloud.state.decks.ja = [{ deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: 'ja', order: 0 }, { deckId: 'all', name: 'All', icon: '📚', langCode: 'ja', order: 1 }];
  cloud.state.decks.xh = [{ deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: 'xh', order: 0 }, { deckId: 'all', name: 'All', icon: '📚', langCode: 'xh', order: 1 }];
  cloud.state.words.km = [
    { wordId: 'km-1', studyWord: 'ទឹក', baseWord: 'water', langCode: 'km', deckId: 'inbox', createdAt: '2026-12-14T10:00:00.000Z', updatedAt: '2026-12-14T10:00:00.000Z' },
    { wordId: 'km-2', studyWord: 'លឿង', baseWord: 'yellow', langCode: 'km', deckId: 'inbox', createdAt: '2026-12-14T10:05:00.000Z', updatedAt: '2026-12-14T10:05:00.000Z' }
  ];
  cloud.state.words.ja = [
    { wordId: 'ja-1', studyWord: '水', baseWord: 'water', langCode: 'ja', deckId: 'inbox', createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z' }
  ];
  cloud.state.words.xh = [
    { wordId: 'xh-1', studyWord: 'mholo', baseWord: 'hello', langCode: 'xh', deckId: 'inbox', createdAt: '2026-12-14T11:00:00.000Z', updatedAt: '2026-12-14T11:00:00.000Z' }
  ];

  // Stagger network timings so km finishes first, then xh, then ja
  globalThis.fetch = async (url, options = {}) => {
    if (url.includes('langCode=ja')) await new Promise(r => setTimeout(r, 25));
    else if (url.includes('langCode=xh')) await new Promise(r => setTimeout(r, 12));
    return cloud.mockFetch(url, options);
  };

  // Mobile device starts with old stale counts (0 words in km/xh, 1 old word in ja)
  const mobile = createMemoryStorage();
  setupDevice(mobile);
  saveLocalStore({
    languages: cloud.state.languages,
    decks: { km: [], ja: [], xh: [] },
    words: {
      km: [{ wordId: 'km-old-deleted', studyWord: 'ចាស់', baseWord: 'old', langCode: 'km', deckId: 'inbox', createdAt: '2026-11-01T00:00:00.000Z' }],
      ja: [{ wordId: 'ja-1', studyWord: '水', baseWord: 'water', langCode: 'ja', deckId: 'inbox', createdAt: '2026-12-10T10:00:00.000Z' }],
      xh: []
    },
    deletedDecks: {},
    deletedWords: {}
  });

  await syncLocalToCloud();

  const store = getLocalStore();
  assert.deepEqual(store.words.km.map(w => w.wordId).sort(), ['km-1', 'km-2'], 'km must retain freshly synced cloud words and drop deleted stale word');
  assert.deepEqual(store.words.ja.map(w => w.wordId), ['ja-1']);
  assert.deepEqual(store.words.xh.map(w => w.wordId), ['xh-1']);
});

test('11. Cross-device Home recency promotes languages edited on web over older local mobile taps', async () => {
  const cloud = createMockCloud();
  const tOld = Date.now() - 86400_000 * 5; // 5 days ago on mobile
  const tWebKm = new Date(Date.now() - 60_000).toISOString(); // 1 min ago on web
  const tWebXh = new Date(Date.now() - 30_000).toISOString(); // 30s ago on web

  cloud.state.languages = [
    { code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 0 },
    { code: 'th', name: 'Thai', flag: '🇹🇭', order: 1 },
    { code: 'km', name: 'Khmer', flag: '🇰🇭', order: 2 },
    { code: 'xh', name: 'Xhosa', flag: '🇿🇦', order: 3 }
  ];
  for (const c of ['ja', 'th', 'km', 'xh']) {
    cloud.state.decks[c] = [{ deckId: 'inbox', name: 'Inbox', icon: '📥', langCode: c, order: 0 }, { deckId: 'all', name: 'All', icon: '📚', langCode: c, order: 1 }];
    cloud.state.words[c] = [];
  }
  cloud.state.words.km.push({ wordId: 'km-web', studyWord: 'លឿង', baseWord: 'yellow', langCode: 'km', deckId: 'inbox', createdAt: tWebKm, updatedAt: tWebKm });
  cloud.state.words.xh.push({ wordId: 'xh-web', studyWord: 'mholo', baseWord: 'hello', langCode: 'xh', deckId: 'inbox', createdAt: tWebXh, updatedAt: tWebXh });
  cloud.state.words.ja.push({ wordId: 'ja-old', studyWord: '水', baseWord: 'water', langCode: 'ja', deckId: 'inbox', createdAt: new Date(tOld).toISOString(), updatedAt: new Date(tOld).toISOString() });

  globalThis.fetch = cloud.mockFetch;

  // Mobile had stale localStorage recent_languages from 5 days ago with ja/th ahead of km
  const mobile = createMemoryStorage();
  setupDevice(mobile);
  localStorage.setItem('vocab_tracker_recent_languages', JSON.stringify([
    { code: 'ja', lastUsed: tOld + 2000 },
    { code: 'th', lastUsed: tOld + 1000 },
    { code: 'km', lastUsed: tOld }
  ]));

  await syncLocalToCloud();

  const recent = getRecentStudyLanguages(3);
  assert.deepEqual(recent.map(l => l.code), ['xh', 'km', 'ja'], 'Web edits in xh & km must outrank older mobile taps in ja/th');
  assert.equal(recent[0].wordCount, 1);
  assert.equal(recent[1].wordCount, 1);

  // Tapping ja locally on mobile NOW promotes ja back to #1 immediately
  recordLanguageUsage('ja');
  const afterTap = getRecentStudyLanguages(3);
  assert.equal(afterTap[0].code, 'ja');
});

test('12. Race condition: stale in-flight GET /decks resolving right after addDeck must NOT erase the new deck name', async () => {
  const cloud = createMockCloud();
  let releaseStaleGetDecks;
  const staleGate = new Promise(resolve => { releaseStaleGetDecks = resolve; });
  let firstGetDecksIntercepted = false;

  globalThis.fetch = async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    if (url.startsWith(CONFIG.API_ENDPOINTS.decks) && method === 'GET' && !firstGetDecksIntercepted) {
      firstGetDecksIntercepted = true;
      // Snapshot stale cloud decks BEFORE addDeck commits, then wait until AFTER addDeck finishes
      const staleDecks = [...cloud.state.decks.km];
      await staleGate;
      return { ok: true, status: 200, json: async () => ({ decks: staleDecks, deletedDeckIds: [] }) };
    }
    return cloud.mockFetch(url, options);
  };

  const device = createMemoryStorage();
  setupDevice(device);

  // Start a stale GET /decks before the user creates a new deck
  const staleGetPromise = Api.getDecks('km');

  // User creates a brand-new deck "Animals"
  const created = await Api.addDeck('km', 'Animals', '🐾');
  const newDeckId = created.deck.deckId;
  assert.equal(created.deck.name, 'Animals');

  // Now the earlier stale GET /decks resolves WITHOUT the new deck
  releaseStaleGetDecks();
  const decksRes = await staleGetPromise;

  const foundInRes = decksRes.decks.find(d => d.deckId === newDeckId);
  const foundInStore = getLocalStore().decks.km.find(d => d.deckId === newDeckId);
  assert.ok(foundInRes, 'Stale GET /decks must preserve newly created deck');
  assert.equal(foundInRes.name, 'Animals');
  assert.ok(foundInStore, 'localStorage must retain newly created deck with its name');
  assert.equal(foundInStore.name, 'Animals');
});

test('13. Auth.isTokenValid decodes base64url JWTs and fetchWithAuth slides 30-day session expiry', async () => {
  const device = createMemoryStorage();
  setupDevice(device);

  // Create a base64url JWT payload containing URL-safe chars ('-' and '_') without '=' padding
  const futureExp = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify({ sub: 'u_1', name: 'A???>~', exp: futureExp })).toString('base64url');
  assert.ok(payloadB64.includes('-') || payloadB64.includes('_') || payloadB64.length % 4 !== 0);
  const urlSafeJwt = `${headerB64}.${payloadB64}.sig`;

  Auth.setToken(urlSafeJwt);
  assert.equal(Auth.isTokenValid(), true, 'base64url JWT should decode cleanly as valid');

  // Simulate expiring local session window that slides forward on refreshed sessionToken
  const refreshedJwt = `${headerB64}.${Buffer.from(JSON.stringify({ sub: 'u_1', exp: futureExp + 3600 })).toString('base64url')}.sig2`;
  Auth.setSessionExpiry(Date.now() + 1000);
  const beforeExp = Auth.getSessionExpiry();

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ languages: [], sessionToken: refreshedJwt })
  });

  await Api.getLanguages();
  assert.equal(Auth.getToken(), refreshedJwt);
  assert.ok(Auth.getSessionExpiry() > beforeExp + 25 * 24 * 3600 * 1000, 'Session expiry should slide forward ~30 days');
});

test('14. Deleting a legacy cloud word with w_* wordId (e.g. Japanese "no" in practicing) sends DELETE to cloud and never resurrects', async () => {
  const cloud = createMockCloud();
  cloud.state.languages.push({ code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 1 });
  cloud.state.decks.ja = [
    { deckId: 'practicing', name: 'Practicing', icon: '⚡', langCode: 'ja', order: 0 },
    { deckId: 'all', name: 'All', icon: '📚', langCode: 'ja', order: 1 }
  ];
  cloud.state.words.ja = [{
    wordId: 'w_1734000000123_no',
    studyWord: 'いいえ\niie',
    baseWord: 'no',
    pronunciation: '',
    langCode: 'ja',
    deckId: 'practicing',
    order: 0,
    createdAt: '2025-12-01T00:00:00.000Z',
    updatedAt: '2025-12-01T00:00:00.000Z'
  }];
  cloud.state.trash.ja = [];

  let deleteCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    if ((options.method || 'GET').toUpperCase() === 'DELETE' && url.startsWith(CONFIG.API_ENDPOINTS.words)) {
      deleteCalls++;
    }
    return cloud.mockFetch(url, options);
  };

  const deviceA = createMemoryStorage();
  const deviceB = createMemoryStorage();

  // Both devices sync the legacy w_* word
  setupDevice(deviceA);
  await syncLocalToCloud();
  setupDevice(deviceB);
  await syncLocalToCloud();

  // Device A deletes "no" from practicing deck
  setupDevice(deviceA);
  await Api.deleteWord('ja', 'practicing', 'w_1734000000123_no');
  assert.equal(deleteCalls, 1, 'Must send DELETE to cloud even when wordId starts with w_');
  assert.equal(cloud.state.words.ja.length, 0, 'Cloud must remove legacy w_* word');
  assert.equal(cloud.state.trash.ja.length, 1, 'Cloud must archive legacy w_* word to trash');

  // Re-fetching practicing deck on Device A must stay empty
  const afterA = await Api.getWords('ja', 'practicing');
  assert.equal(afterA.words.length, 0);

  // Device B (with stale w_* word in localStorage) opens practicing deck & syncs -> must NOT resurrect or re-upload!
  setupDevice(deviceB);
  const addsBefore = cloud.state.addPostCount;
  const beforeSyncB = await Api.getWords('ja', 'practicing');
  assert.equal(beforeSyncB.words.length, 0, 'Single-deck getWords on Device B must NOT retain deleted legacy w_* word');
  await syncLocalToCloud();
  assert.equal(cloud.state.addPostCount, addsBefore, 'Device B must NOT re-upload deleted legacy w_* word');
  assert.equal(cloud.state.words.ja.length, 0, 'Cloud must remain empty after Device B sync');
});

test('15. Offline delete of legacy w_* word replays DELETE to cloud when back online', async () => {
  const cloud = createMockCloud();
  cloud.state.languages.push({ code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 1 });
  cloud.state.decks.ja = [
    { deckId: 'practicing', name: 'Practicing', icon: '⚡', langCode: 'ja', order: 0 },
    { deckId: 'all', name: 'All', icon: '📚', langCode: 'ja', order: 1 }
  ];
  cloud.state.words.ja = [{
    wordId: 'w_legacy_999',
    studyWord: 'いいえ',
    baseWord: 'no',
    pronunciation: '',
    langCode: 'ja',
    deckId: 'practicing',
    order: 0,
    createdAt: '2025-12-01T00:00:00.000Z',
    updatedAt: '2025-12-01T00:00:00.000Z'
  }];
  cloud.state.trash.ja = [];
  globalThis.fetch = cloud.mockFetch;

  const device = createMemoryStorage();
  setupDevice(device);
  await syncLocalToCloud();
  assert.equal(getLocalStore().words.ja.length, 1);

  // Go offline, delete legacy w_* word
  cloud.state.offline = true;
  await Api.deleteWord('ja', 'practicing', 'w_legacy_999');
  assert.equal(getLocalStore().words.ja.length, 0);

  // Come back online and sync -> must replay DELETE to cloud!
  cloud.state.offline = false;
  await syncLocalToCloud();
  assert.equal(cloud.state.words.ja.length, 0, 'Offline delete of legacy w_* word must replay DELETE to DynamoDB');
  assert.equal(cloud.state.trash.ja.length, 1);
});

test('16. Deleting a word with hidden duplicate cloud rows removes ALL copies so it never pops back on refresh, while preserving homonyms', async () => {
  const cloud = createMockCloud();
  cloud.state.languages.push({ code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 1 });
  cloud.state.decks.ja = [
    { deckId: 'practicing', name: 'Practicing', icon: '⚡', langCode: 'ja', order: 0 },
    { deckId: 'all', name: 'All', icon: '📚', langCode: 'ja', order: 1 }
  ];
  // Two duplicate cloud records for "いいえ / no" PLUS a distinct homonym with different baseWord
  cloud.state.words.ja = [
    {
      wordId: 'w_dup_1',
      studyWord: 'いいえ',
      baseWord: 'no',
      pronunciation: '',
      langCode: 'ja',
      deckId: 'practicing',
      order: 0,
      createdAt: '2025-12-01T00:00:00.000Z',
      updatedAt: '2025-12-01T00:00:00.000Z'
    },
    {
      wordId: 'uuid-dup-2',
      studyWord: 'いいえ',
      baseWord: 'no',
      pronunciation: '',
      langCode: 'ja',
      deckId: 'practicing',
      order: 1,
      createdAt: '2025-12-02T00:00:00.000Z',
      updatedAt: '2025-12-02T00:00:00.000Z'
    },
    {
      wordId: 'uuid-homonym',
      studyWord: 'いいえ',
      baseWord: 'not at all',
      pronunciation: '',
      langCode: 'ja',
      deckId: 'practicing',
      order: 2,
      createdAt: '2025-12-03T00:00:00.000Z',
      updatedAt: '2025-12-03T00:00:00.000Z'
    }
  ];
  cloud.state.trash.ja = [];
  globalThis.fetch = cloud.mockFetch;

  const device = createMemoryStorage();
  setupDevice(device);

  // Fetch practicing deck -> deduplicateWords collapses the two "no" rows into 1 visible row
  const before = await Api.getWords('ja', 'practicing');
  const noRows = before.words.filter(w => w.baseWord === 'no');
  assert.equal(noRows.length, 1);

  // Delete the single visible "no" row -> MUST remove BOTH w_dup_1 and uuid-dup-2 from cloud!
  await Api.deleteWord('ja', 'practicing', noRows[0].wordId);

  const after = await Api.getWords('ja', 'practicing');
  assert.equal(after.words.filter(w => w.baseWord === 'no').length, 0, 'Duplicate cloud copy must NOT pop back up after delete');
  assert.equal(cloud.state.words.ja.filter(w => w.baseWord === 'no').length, 0, 'Both duplicate copies must be deleted from cloud');
  assert.equal(after.words.filter(w => w.baseWord === 'not at all').length, 1, 'Distinct homonym with different baseWord must be preserved');
});

test('17. Moving a word out of practicing cleans up hidden duplicate cloud clone so practicing stays clean', async () => {
  const cloud = createMockCloud();
  cloud.state.languages.push({ code: 'ja', name: 'Japanese', flag: '🇯🇵', order: 1 });
  cloud.state.decks.ja = [
    { deckId: 'practicing', name: 'Practicing', icon: '⚡', langCode: 'ja', order: 0 },
    { deckId: 'mastered', name: 'Mastered', icon: '⭐', langCode: 'ja', order: 1 },
    { deckId: 'all', name: 'All', icon: '📚', langCode: 'ja', order: 2 }
  ];
  cloud.state.words.ja = [
    {
      wordId: 'w_old_no',
      studyWord: 'いいえ',
      baseWord: 'no',
      pronunciation: '',
      langCode: 'ja',
      deckId: 'practicing',
      order: 0,
      createdAt: '2025-12-01T00:00:00.000Z',
      updatedAt: '2025-12-01T00:00:00.000Z'
    },
    {
      wordId: 'uuid-new-no',
      studyWord: 'いいえ',
      baseWord: 'no',
      pronunciation: '',
      langCode: 'ja',
      deckId: 'practicing',
      order: 1,
      createdAt: '2025-12-02T00:00:00.000Z',
      updatedAt: '2025-12-02T00:00:00.000Z'
    }
  ];
  cloud.state.trash.ja = [];
  globalThis.fetch = cloud.mockFetch;

  const device = createMemoryStorage();
  setupDevice(device);

  const before = await Api.getWords('ja', 'practicing');
  assert.equal(before.words.length, 1);

  await Api.moveWord('ja', before.words[0].wordId, 'practicing', 'mastered');

  const practicingAfter = await Api.getWords('ja', 'practicing');
  const masteredAfter = await Api.getWords('ja', 'mastered');
  assert.equal(practicingAfter.words.length, 0, 'Practicing deck must have 0 copies left after moving');
  assert.equal(masteredAfter.words.length, 1, 'Mastered deck must contain the moved word');
});

test('18. App settings (Auto Hiragana, Auto Romanisation, Colors, etc.) sync across desktop and mobile with last-write-wins', async () => {
  const {
    getAppSettings,
    updateAppSettings,
    shouldAutoHiraganaJapanese,
    setJapaneseAutoHiraganaPref,
    setLanguageAutoRomanisationPref,
    shouldAutoRomaniseLanguage
  } = await import('../api.js?v=20270101_ignore_parens_translate');

  const cloud = createMockCloud();
  globalThis.fetch = cloud.mockFetch;

  const desktop = createMemoryStorage();
  const mobile = createMemoryStorage();

  // 1. Desktop already had legacy settings (without updatedAt) from before settings sync existed
  setupDevice(desktop);
  desktop.setItem('vocab_tracker_settings', JSON.stringify({
    japaneseAutoHiragana: true,
    languageAutoRomanisation: { ja: true }
  }));

  // Desktop syncs -> stamps updatedAt and uploads settings to cloud profile
  await syncLocalToCloud();
  assert.equal(cloud.state.profile.scriptsProgress.appSettings?.japaneseAutoHiragana, true);
  assert.equal(cloud.state.profile.scriptsProgress.appSettings?.languageAutoRomanisation?.ja, true);

  // 2. Mobile (fresh device) syncs -> pulls Desktop's Auto Hiragana & Auto Romanisation immediately
  setupDevice(mobile);
  assert.equal(shouldAutoHiraganaJapanese(), false);
  await syncLocalToCloud();
  assert.equal(shouldAutoHiraganaJapanese(), true, 'Mobile must receive Desktop Auto Hiragana setting');
  assert.equal(shouldAutoRomaniseLanguage('ja'), true, 'Mobile must receive Desktop Auto Romanisation setting');

  // 3. Mobile changes a setting later -> newer timestamp wins and syncs back to Desktop
  await new Promise(r => setTimeout(r, 15));
  setJapaneseAutoHiraganaPref(false);
  setLanguageAutoRomanisationPref('ja', false);
  updateAppSettings({ kanjiChineseExpandedByDefault: false });
  // Wait for debounced notifyScriptProgressChange OR trigger explicit sync
  await syncLocalToCloud();
  assert.equal(cloud.state.profile.scriptsProgress.appSettings?.japaneseAutoHiragana, false);
  assert.equal(cloud.state.profile.scriptsProgress.appSettings?.kanjiChineseExpandedByDefault, false);

  // 4. Desktop syncs -> adopts Mobile's newer settings (does NOT overwrite with stale Desktop state)
  setupDevice(desktop);
  await syncLocalToCloud();
  assert.equal(shouldAutoHiraganaJapanese(), false, 'Desktop must adopt Mobile newer Auto Hiragana=false');
  assert.equal(shouldAutoRomaniseLanguage('ja'), false, 'Desktop must adopt Mobile newer Auto Romanisation=false');
  assert.equal(getAppSettings().kanjiChineseExpandedByDefault, false);
});
