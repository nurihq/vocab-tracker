// Lightweight Kanji collection & deck metadata (loaded synchronously; full kanji lists are lazy-loaded per collection)
export const KANJI_COLLECTIONS = [
  {
    "id": "joyo",
    "name": "Jōyō Kanji",
    "jpName": "常用漢字",
    "icon": "🌱",
    "count": 2136,
    "desc": "2,136 official everyday & school kanji (Grades 1–6 & Secondary I–V)",
    "allDeckId": "all",
    "deckIds": [
      "grade1",
      "grade2",
      "grade3",
      "grade4",
      "grade5",
      "grade6",
      "sec1",
      "sec2",
      "sec3",
      "sec4",
      "sec5"
    ]
  },
  {
    "id": "jinmeiyo",
    "name": "Jinmeiyō Kanji",
    "jpName": "人名用漢字",
    "icon": "🌸",
    "count": 863,
    "desc": "863 official name, food, nature & everyday literature kanji",
    "allDeckId": "jinmeiyo-all",
    "deckIds": [
      "jinmeiyo1",
      "jinmeiyo2",
      "jinmeiyo3",
      "jinmeiyo4",
      "jinmeiyo5"
    ]
  },
  {
    "id": "hyogai",
    "name": "Hyōgai Kanji",
    "jpName": "表外漢字",
    "icon": "📜",
    "count": 3974,
    "desc": "3,974 extended dictionary & JIS kanji (fruits, foods, idioms & classics)",
    "allDeckId": "hyogai-all",
    "deckIds": [
      "hyogai-common",
      "hyogai1",
      "hyogai2",
      "hyogai3",
      "hyogai4",
      "hyogai5",
      "hyogai6",
      "hyogai7",
      "hyogai8",
      "hyogai9",
      "hyogai10",
      "hyogai11",
      "hyogai12"
    ]
  }
];

export const ALL_KANJI_DECKS = [
  {
    "id": "grade1",
    "name": "Grade 1",
    "icon": "🌱",
    "desc": "First 80 foundational Jōyō kanji",
    "collection": "joyo"
  },
  {
    "id": "grade2",
    "name": "Grade 2",
    "icon": "🌿",
    "desc": "160 everyday elementary kanji",
    "collection": "joyo"
  },
  {
    "id": "grade3",
    "name": "Grade 3",
    "icon": "🌳",
    "desc": "200 intermediate school kanji",
    "collection": "joyo"
  },
  {
    "id": "grade4",
    "name": "Grade 4",
    "icon": "⛰️",
    "desc": "200 upper-elementary kanji",
    "collection": "joyo"
  },
  {
    "id": "grade5",
    "name": "Grade 5",
    "icon": "🌊",
    "desc": "185 advanced elementary kanji",
    "collection": "joyo"
  },
  {
    "id": "grade6",
    "name": "Grade 6",
    "icon": "🔥",
    "desc": "181 final elementary kanji",
    "collection": "joyo"
  },
  {
    "id": "sec1",
    "name": "Secondary I",
    "icon": "⚡",
    "desc": "High-frequency junior high kanji",
    "collection": "joyo"
  },
  {
    "id": "sec2",
    "name": "Secondary II",
    "icon": "🎯",
    "desc": "Core newspaper & media kanji",
    "collection": "joyo"
  },
  {
    "id": "sec3",
    "name": "Secondary III",
    "icon": "🏯",
    "desc": "Intermediate literary & formal kanji",
    "collection": "joyo"
  },
  {
    "id": "sec4",
    "name": "Secondary IV",
    "icon": "📜",
    "desc": "Advanced vocabulary & compound kanji",
    "collection": "joyo"
  },
  {
    "id": "sec5",
    "name": "Secondary V",
    "icon": "👑",
    "desc": "Remaining specialized Jōyō kanji",
    "collection": "joyo"
  },
  {
    "id": "jinmeiyo1",
    "collection": "jinmeiyo",
    "name": "Jinmeiyō I",
    "icon": "🌸",
    "desc": "173 everyday name, food & nature kanji"
  },
  {
    "id": "jinmeiyo2",
    "collection": "jinmeiyo",
    "name": "Jinmeiyō II",
    "icon": "🌺",
    "desc": "173 Jinmeiyō kanji (part II)"
  },
  {
    "id": "jinmeiyo3",
    "collection": "jinmeiyo",
    "name": "Jinmeiyō III",
    "icon": "🍃",
    "desc": "173 Jinmeiyō kanji (part III)"
  },
  {
    "id": "jinmeiyo4",
    "collection": "jinmeiyo",
    "name": "Jinmeiyō IV",
    "icon": "🦋",
    "desc": "173 Jinmeiyō kanji (part IV)"
  },
  {
    "id": "jinmeiyo5",
    "collection": "jinmeiyo",
    "name": "Jinmeiyō V",
    "icon": "🎐",
    "desc": "171 Jinmeiyō kanji (part V)"
  },
  {
    "id": "hyogai-common",
    "collection": "hyogai",
    "name": "Everyday Hyōgai",
    "icon": "✨",
    "desc": "950 common food, nature & vocab kanji outside Jōyō/Jinmeiyō"
  },
  {
    "id": "hyogai1",
    "collection": "hyogai",
    "name": "Hyōgai I",
    "icon": "📜",
    "desc": "252 extended kanji (1–8 strokes)"
  },
  {
    "id": "hyogai2",
    "collection": "hyogai",
    "name": "Hyōgai II",
    "icon": "🪶",
    "desc": "252 extended kanji (8–9 strokes)"
  },
  {
    "id": "hyogai3",
    "collection": "hyogai",
    "name": "Hyōgai III",
    "icon": "🏮",
    "desc": "252 extended kanji (9–10 strokes)"
  },
  {
    "id": "hyogai4",
    "collection": "hyogai",
    "name": "Hyōgai IV",
    "icon": "⛰️",
    "desc": "252 extended kanji (10–11 strokes)"
  },
  {
    "id": "hyogai5",
    "collection": "hyogai",
    "name": "Hyōgai V",
    "icon": "🌊",
    "desc": "252 extended kanji (11–12 strokes)"
  },
  {
    "id": "hyogai6",
    "collection": "hyogai",
    "name": "Hyōgai VI",
    "icon": "🎋",
    "desc": "252 extended kanji (12–13 strokes)"
  },
  {
    "id": "hyogai7",
    "collection": "hyogai",
    "name": "Hyōgai VII",
    "icon": "🍂",
    "desc": "252 extended kanji (13–15 strokes)"
  },
  {
    "id": "hyogai8",
    "collection": "hyogai",
    "name": "Hyōgai VIII",
    "icon": "🌙",
    "desc": "252 extended kanji (15–16 strokes)"
  },
  {
    "id": "hyogai9",
    "collection": "hyogai",
    "name": "Hyōgai IX",
    "icon": "🪵",
    "desc": "252 extended kanji (16–17 strokes)"
  },
  {
    "id": "hyogai10",
    "collection": "hyogai",
    "name": "Hyōgai X",
    "icon": "🪨",
    "desc": "252 extended kanji (17–18 strokes)"
  },
  {
    "id": "hyogai11",
    "collection": "hyogai",
    "name": "Hyōgai XI",
    "icon": "🏺",
    "desc": "252 extended kanji (18–21 strokes)"
  },
  {
    "id": "hyogai12",
    "collection": "hyogai",
    "name": "Hyōgai XII",
    "icon": "⛩️",
    "desc": "252 extended kanji (21–33 strokes)"
  }
];

export function getCollectionForDeckId(deckId) {
  if (!deckId || deckId === 'all' || deckId === 'joyo-all') return 'joyo';
  if (deckId === 'jinmeiyo-all' || deckId.startsWith('jinmeiyo')) return 'jinmeiyo';
  if (deckId === 'hyogai-all' || deckId.startsWith('hyogai')) return 'hyogai';
  return 'joyo';
}
