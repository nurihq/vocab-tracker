// Thai Script (อักษรไทย) Phone Keyboard & Alphabet Data (44 Consonants + Vowels & Tone Marks)

export const THAI_ALPHABET = [
  // 44 Consonants
  { char: 'ก', romaji: 'k / -k', type: 'consonant', note: 'ko kai (chicken) — Mid class' },
  { char: 'ข', romaji: 'kh / -k', type: 'consonant', note: 'kho khai (egg) — High class' },
  { char: 'ฃ', romaji: 'kh / -k', type: 'consonant', note: 'kho khuat (bottle, obsolete) — High class' },
  { char: 'ค', romaji: 'kh / -k', type: 'consonant', note: 'kho khwai (water buffalo) — Low class' },
  { char: 'ฅ', romaji: 'kh / -k', type: 'consonant', note: 'kho khon (person, obsolete) — Low class' },
  { char: 'ฆ', romaji: 'kh / -k', type: 'consonant', note: 'kho rakhang (bell) — Low class' },
  { char: 'ง', romaji: 'ng', type: 'consonant', note: 'ngo ngu (snake) — Low class' },
  { char: 'จ', romaji: 'ch / -t', type: 'consonant', note: 'cho chan (plate) — Mid class' },
  { char: 'ฉ', romaji: 'chh', type: 'consonant', note: 'cho ching (cymbals) — High class' },
  { char: 'ช', romaji: 'ch / -t', type: 'consonant', note: 'cho chang (elephant) — Low class' },
  { char: 'ซ', romaji: 's / -t', type: 'consonant', note: 'so so (chain) — Low class' },
  { char: 'ฌ', romaji: 'ch', type: 'consonant', note: 'cho choe (tree) — Low class' },
  { char: 'ญ', romaji: 'y / -n', type: 'consonant', note: 'yo ying (woman) — Low class' },
  { char: 'ฎ', romaji: 'd / -t', type: 'consonant', note: 'do chada (headdress) — Mid class' },
  { char: 'ฏ', romaji: 't / -t', type: 'consonant', note: 'to patak (goad) — Mid class' },
  { char: 'ฐ', romaji: 'th / -t', type: 'consonant', note: 'tho than (pedestal) — High class' },
  { char: 'ฑ', romaji: 'th / -t', type: 'consonant', note: 'tho montho (Mandodari) — Low class' },
  { char: 'ฒ', romaji: 'th / -t', type: 'consonant', note: 'tho phu thao (elder) — Low class' },
  { char: 'ณ', romaji: 'n', type: 'consonant', note: 'no nen (novice monk) — Low class' },
  { char: 'ด', romaji: 'd / -t', type: 'consonant', note: 'do dek (child) — Mid class' },
  { char: 'ต', romaji: 't / -t', type: 'consonant', note: 'to tao (turtle) — Mid class' },
  { char: 'ถ', romaji: 'th / -t', type: 'consonant', note: 'tho thung (sack) — High class' },
  { char: 'ท', romaji: 'th / -t', type: 'consonant', note: 'tho thahan (soldier) — Low class' },
  { char: 'ธ', romaji: 'th / -t', type: 'consonant', note: 'tho thong (flag) — Low class' },
  { char: 'น', romaji: 'n', type: 'consonant', note: 'no nu (mouse) — Low class' },
  { char: 'บ', romaji: 'b / -p', type: 'consonant', note: 'bo baimai (leaf) — Mid class' },
  { char: 'ป', romaji: 'p / -p', type: 'consonant', note: 'po pla (fish) — Mid class' },
  { char: 'ผ', romaji: 'ph', type: 'consonant', note: 'pho phueng (bee) — High class' },
  { char: 'ฝ', romaji: 'f', type: 'consonant', note: 'fo fa (lid) — High class' },
  { char: 'พ', romaji: 'ph / -p', type: 'consonant', note: 'pho phan (tray) — Low class' },
  { char: 'ฟ', romaji: 'f / -p', type: 'consonant', note: 'fo fan (tooth) — Low class' },
  { char: 'ภ', romaji: 'ph / -p', type: 'consonant', note: 'pho samphao (junk boat) — Low class' },
  { char: 'ม', romaji: 'm', type: 'consonant', note: 'mo ma (horse) — Low class' },
  { char: 'ย', romaji: 'y', type: 'consonant', note: 'yo yak (giant) — Low class' },
  { char: 'ร', romaji: 'r / -n', type: 'consonant', note: 'ro ruea (boat) — Low class' },
  { char: 'ล', romaji: 'l / -n', type: 'consonant', note: 'lo ling (monkey) — Low class' },
  { char: 'ว', romaji: 'w / ua', type: 'consonant', note: 'wo waen (ring) — Low class' },
  { char: 'ศ', romaji: 's / -t', type: 'consonant', note: 'so sala (pavilion) — High class' },
  { char: 'ษ', romaji: 's / -t', type: 'consonant', note: 'so ruesi (hermit) — High class' },
  { char: 'ส', romaji: 's / -t', type: 'consonant', note: 'so suea (tiger) — High class' },
  { char: 'ห', romaji: 'h', type: 'consonant', note: 'ho hip (chest) — High class' },
  { char: 'ฬ', romaji: 'l / -n', type: 'consonant', note: 'lo chula (kite) — Low class' },
  { char: 'อ', romaji: '’ / o', type: 'consonant', note: 'o ang (basin) — Mid class / silent initial' },
  { char: 'ฮ', romaji: 'h', type: 'consonant', note: 'ho nokhuk (owl) — Low class' },

  // Common Vowels & Tone Marks
  { char: 'ะ', romaji: 'a', type: 'vowel', note: 'Sara a — short "a"' },
  { char: 'า', romaji: 'aa', type: 'vowel', note: 'Sara aa — long "aa"' },
  { char: 'ิ', displayChar: '◌ิ', romaji: 'i', type: 'vowel', note: 'Sara i — short "i" above consonant' },
  { char: 'ี', displayChar: '◌ี', romaji: 'ii', type: 'vowel', note: 'Sara ii — long "ee" above consonant' },
  { char: 'ึ', displayChar: '◌ึ', romaji: 'ue', type: 'vowel', note: 'Sara ue — short "ue" above consonant' },
  { char: 'ื', displayChar: '◌ื', romaji: 'uee', type: 'vowel', note: 'Sara uee — long "uee" above consonant' },
  { char: 'ุ', displayChar: '◌ุ', romaji: 'u', type: 'vowel', note: 'Sara u — short "u" below consonant' },
  { char: 'ู', displayChar: '◌ู', romaji: 'uu', type: 'vowel', note: 'Sara uu — long "oo" below consonant' },
  { char: 'เ', romaji: 'e', type: 'vowel', note: 'Sara e — written before consonant' },
  { char: 'แ', romaji: 'ae', type: 'vowel', note: 'Sara ae — written before consonant' },
  { char: 'โ', romaji: 'o', type: 'vowel', note: 'Sara o — written before consonant' },
  { char: 'ใ', romaji: 'ai', type: 'vowel', note: 'Sara ai mai muan (used in 20 core words)' },
  { char: 'ไ', romaji: 'ai', type: 'vowel', note: 'Sara ai mai malai' },
  { char: 'ำ', displayChar: '◌ำ', romaji: 'am', type: 'vowel', note: 'Sara am — "am" vowel' },
  { char: 'ั', displayChar: '◌ั', romaji: 'a', type: 'vowel', note: 'Mai han-akat — short "a" in closed syllables' },
  { char: '็', displayChar: '◌็', romaji: 'short', type: 'sign', note: 'Mai taikhu — shortens vowel' },
  { char: '่', displayChar: '◌่', romaji: 'tone 1', type: 'sign', note: 'Mai ek — tone mark' },
  { char: '้', displayChar: '◌้', romaji: 'tone 2', type: 'sign', note: 'Mai tho — tone mark' },
  { char: '๊', displayChar: '◌๊', romaji: 'tone 3', type: 'sign', note: 'Mai tri — high tone mark' },
  { char: '๋', displayChar: '◌๋', romaji: 'tone 4', type: 'sign', note: 'Mai chattawa — rising tone mark' },
  { char: '์', displayChar: '◌์', romaji: 'silent', type: 'sign', note: 'Thanthakhat (karan) — silences letter' }
];

export const THAI_CHAR_LOOKUP = Object.fromEntries(
  THAI_ALPHABET.map(item => [item.char, item])
);

// Kedmanee-inspired Thai Phone Keyboard Layout (Unshifted + Shifted)
export const THAI_KEYBOARD_ROWS = {
  layer1: [
    ['ๆ', 'ไ', 'ำ', 'พ', 'ะ', 'ั', 'ี', 'ร', 'น', 'ย', 'บ', 'ล'].map(c => THAI_CHAR_LOOKUP[c] ? c : ''),
    ['ฟ', 'ห', 'ก', 'ด', 'เ', '้', '่', 'า', 'ส', 'ว', 'ง'],
    ['SHIFT_KEY', 'ผ', 'ป', 'แ', 'อ', 'ิ', 'ื', 'ท', 'ม', 'ใ', 'ฝ']
  ],
  layer2: [
    ['ฎ', 'ฑ', 'ธ', '๊', 'ณ', 'ญ', 'ฐ', 'ฅ', 'ฆ', 'ฏ', 'โ', 'ฌ'],
    ['ฤ' in THAI_CHAR_LOOKUP ? 'ฤ' : '็', 'ฆ', 'ฏ', 'โ', 'ฌ', '็', '๋', 'ษ', 'ศ', 'ซ', 'ฉ'],
    ['SHIFT_KEY', 'ฮ', 'ถ', 'ข', 'ฃ', 'ึ', 'ุ', 'ู', 'ฒ', 'ฬ', '์']
  ]
};

export const THAI_SECTIONS = [
  {
    id: 'consonants',
    name: 'Consonants (44)',
    shortName: 'Cons.',
    characters: THAI_ALPHABET.filter(c => c.type === 'consonant')
  },
  {
    id: 'vowels',
    name: 'Vowels & Tones (21)',
    shortName: 'Vowels',
    characters: THAI_ALPHABET.filter(c => c.type !== 'consonant')
  }
];

export const THAI_STROKE_ORDER = {};
