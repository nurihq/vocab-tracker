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
      return jsonResponse({ profile: { scriptsProgress: {} } });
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
const { Api, Auth, syncLocalToCloud, getLocalStore, saveLocalStore } = await import('../api.js');

function setupDevice(storage, tokenPayload = { sub: 'user1', exp: Math.floor(Date.now() / 1000) + 3600 }) {
  activeStorage = storage;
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
