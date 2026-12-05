// Korean Hangul (한글) 2-Set (두벌식) Phone Keyboard & 40 Jamo Data

export const KOREAN_ALPHABET = [
  // 14 Basic Consonants + 5 Double Consonants
  { char: 'ㄱ', romaji: 'g / k', type: 'consonant', note: 'Giyeok — soft "g" initially, "k" at end' },
  { char: 'ㄴ', romaji: 'n', type: 'consonant', note: 'Nieun — like "n" in "no"' },
  { char: 'ㄷ', romaji: 'd / t', type: 'consonant', note: 'Digeut — soft "d" initially, "t" at end' },
  { char: 'ㄹ', romaji: 'r / l', type: 'consonant', note: 'Rieul — tapped "r" between vowels, "l" at end' },
  { char: 'ㅁ', romaji: 'm', type: 'consonant', note: 'Mieum — like "m" in "map"' },
  { char: 'ㅂ', romaji: 'b / p', type: 'consonant', note: 'Bieup — soft "b" initially, "p" at end' },
  { char: 'ㅅ', romaji: 's / t', type: 'consonant', note: 'Siot — "s" ("sh" before i/y), "t" at end' },
  { char: 'ㅇ', romaji: '– / ng', type: 'consonant', note: 'Ieung — silent at start, "ng" at end' },
  { char: 'ㅈ', romaji: 'j / t', type: 'consonant', note: 'Jieut — soft "j" initially, "t" at end' },
  { char: 'ㅊ', romaji: 'ch', type: 'consonant', note: 'Chieut — aspirated "ch" as in "chip"' },
  { char: 'ㅋ', romaji: 'k', type: 'consonant', note: 'Kieuk — aspirated "k" as in "kite"' },
  { char: 'ㅌ', romaji: 't', type: 'consonant', note: 'Tieut — aspirated "t" as in "top"' },
  { char: 'ㅍ', romaji: 'p', type: 'consonant', note: 'Pieup — aspirated "p" as in "pie"' },
  { char: 'ㅎ', romaji: 'h', type: 'consonant', note: 'Hieut — like "h" in "hat"' },
  { char: 'ㄲ', romaji: 'kk', type: 'consonant', note: 'Ssanggiyeok — tense/fortis "kk"' },
  { char: 'ㄸ', romaji: 'tt', type: 'consonant', note: 'Ssangdigeut — tense/fortis "tt"' },
  { char: 'ㅃ', romaji: 'pp', type: 'consonant', note: 'Ssangbieup — tense/fortis "pp"' },
  { char: 'ㅆ', romaji: 'ss', type: 'consonant', note: 'Ssangsiot — tense/fortis "ss"' },
  { char: 'ㅉ', romaji: 'jj', type: 'consonant', note: 'Ssangjieut — tense/fortis "jj"' },

  // 10 Basic Vowels + 11 Compound Vowels
  { char: 'ㅏ', romaji: 'a', type: 'vowel', note: 'Like "a" in "father"' },
  { char: 'ㅑ', romaji: 'ya', type: 'vowel', note: 'Like "ya" in "yard"' },
  { char: 'ㅓ', romaji: 'eo', type: 'vowel', note: 'Open "uh/aw" sound' },
  { char: 'ㅕ', romaji: 'yeo', type: 'vowel', note: '"y" + "eo"' },
  { char: 'ㅗ', romaji: 'o', type: 'vowel', note: 'Rounded "o" as in "more"' },
  { char: 'ㅛ', romaji: 'yo', type: 'vowel', note: 'Like "yo" in "yoga"' },
  { char: 'ㅜ', romaji: 'u', type: 'vowel', note: 'Like "oo" in "moon"' },
  { char: 'ㅠ', romaji: 'yu', type: 'vowel', note: 'Like "you"' },
  { char: 'ㅡ', romaji: 'eu', type: 'vowel', note: 'Unrounded "oo" (smile while saying "oo")' },
  { char: 'ㅣ', romaji: 'i', type: 'vowel', note: 'Like "ee" in "meet"' },
  { char: 'ㅐ', romaji: 'ae', type: 'vowel', note: 'Like "e" in "bet"' },
  { char: 'ㅒ', romaji: 'yae', type: 'vowel', note: '"y" + "ae"' },
  { char: 'ㅔ', romaji: 'e', type: 'vowel', note: 'Like "e" in "met"' },
  { char: 'ㅖ', romaji: 'ye', type: 'vowel', note: 'Like "ye" in "yes"' },
  { char: 'ㅘ', romaji: 'wa', type: 'vowel', note: 'ㅗ + ㅏ ("wa")' },
  { char: 'ㅙ', romaji: 'wae', type: 'vowel', note: 'ㅗ + ㅐ ("wae")' },
  { char: 'ㅚ', romaji: 'oe', type: 'vowel', note: 'ㅗ + ㅣ ("we")' },
  { char: 'ㅝ', romaji: 'wo', type: 'vowel', note: 'ㅜ + ㅓ ("wo")' },
  { char: 'ㅞ', romaji: 'we', type: 'vowel', note: 'ㅜ + ㅔ ("we")' },
  { char: 'ㅟ', romaji: 'wi', type: 'vowel', note: 'ㅜ + ㅣ ("wi")' },
  { char: 'ㅢ', romaji: 'ui', type: 'vowel', note: 'ㅡ + ㅣ ("eui")' }
];

export const KOREAN_CHAR_LOOKUP = Object.fromEntries(
  KOREAN_ALPHABET.map(item => [item.char, item])
);

// Standard 2-Set (두벌식) Korean Phone Keyboard Layout
export const KOREAN_KEYBOARD_ROWS = {
  layer1: [
    ['ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅐ', 'ㅔ'],
    ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
    ['SHIFT_KEY', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ']
  ],
  layer2: [
    ['ㅃ', 'ㅉ', 'ㄸ', 'ㄲ', 'ㅆ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅒ', 'ㅖ'],
    ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
    ['SHIFT_KEY', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ']
  ]
};

export const KOREAN_SECTIONS = [
  {
    id: 'consonants',
    name: 'Consonants (19)',
    shortName: 'Cons.',
    characters: KOREAN_ALPHABET.filter(c => c.type === 'consonant')
  },
  {
    id: 'vowels',
    name: 'Vowels (21)',
    shortName: 'Vowels',
    characters: KOREAN_ALPHABET.filter(c => c.type === 'vowel')
  }
];

// Geometric SVG stroke-order paths (0..100 viewBox) for Korean Hangul Jamo
export const KOREAN_STROKE_ORDER = {
  'ㄱ': [{ num: 1, path: 'M24,28 L76,28 L76,78' }],
  'ㄴ': [{ num: 1, path: 'M26,24 L26,76 L78,76' }],
  'ㄷ': [{ num: 1, path: 'M26,26 L74,26' }, { num: 2, path: 'M26,26 L26,76 L76,76' }],
  'ㄹ': [{ num: 1, path: 'M26,22 L74,22 L74,48' }, { num: 2, path: 'M26,48 L74,48' }, { num: 3, path: 'M26,48 L26,78 L76,78' }],
  'ㅁ': [{ num: 1, path: 'M26,24 L26,76' }, { num: 2, path: 'M26,24 L74,24 L74,76' }, { num: 3, path: 'M26,76 L74,76' }],
  'ㅂ': [{ num: 1, path: 'M28,22 L28,78' }, { num: 2, path: 'M72,22 L72,78' }, { num: 3, path: 'M28,50 L72,50' }, { num: 4, path: 'M28,78 L72,78' }],
  'ㅅ': [{ num: 1, path: 'M52,22 L24,78' }, { num: 2, path: 'M50,48 L76,78' }],
  'ㅇ': [{ num: 1, path: 'M50,22 A28,28 0 1,0 49.9,22 Z' }],
  'ㅈ': [{ num: 1, path: 'M24,28 L76,28 L24,78' }, { num: 2, path: 'M50,52 L76,78' }],
  'ㅊ': [{ num: 1, path: 'M50,16 L50,28' }, { num: 2, path: 'M24,32 L76,32 L24,78' }, { num: 3, path: 'M50,54 L76,78' }],
  'ㅋ': [{ num: 1, path: 'M24,26 L76,26 L76,78' }, { num: 2, path: 'M24,52 L74,52' }],
  'ㅌ': [{ num: 1, path: 'M26,24 L74,24' }, { num: 2, path: 'M26,50 L72,50' }, { num: 3, path: 'M26,24 L26,76 L76,76' }],
  'ㅍ': [{ num: 1, path: 'M22,26 L78,26' }, { num: 2, path: 'M36,26 L36,76' }, { num: 3, path: 'M64,26 L64,76' }, { num: 4, path: 'M22,76 L78,76' }],
  'ㅎ': [{ num: 1, path: 'M50,14 L50,26' }, { num: 2, path: 'M22,30 L78,30' }, { num: 3, path: 'M50,44 A18,18 0 1,0 49.9,44 Z' }],
  'ㄲ': [{ num: 1, path: 'M18,28 L44,28 L44,76' }, { num: 2, path: 'M56,28 L82,28 L82,76' }],
  'ㄸ': [{ num: 1, path: 'M18,26 L44,26' }, { num: 2, path: 'M18,26 L18,76 L46,76' }, { num: 3, path: 'M56,26 L82,26' }, { num: 4, path: 'M56,26 L56,76 L84,76' }],
  'ㅃ': [{ num: 1, path: 'M18,24 L18,76' }, { num: 2, path: 'M42,24 L42,76' }, { num: 3, path: 'M18,50 L42,50' }, { num: 4, path: 'M18,76 L42,76' }, { num: 5, path: 'M58,24 L58,76' }, { num: 6, path: 'M82,24 L82,76' }, { num: 7, path: 'M58,50 L82,50' }, { num: 8, path: 'M58,76 L82,76' }],
  'ㅆ': [{ num: 1, path: 'M32,22 L16,78' }, { num: 2, path: 'M30,48 L46,78' }, { num: 3, path: 'M68,22 L52,78' }, { num: 4, path: 'M66,48 L84,78' }],
  'ㅉ': [{ num: 1, path: 'M16,28 L44,28 L16,78' }, { num: 2, path: 'M30,52 L46,78' }, { num: 3, path: 'M54,28 L82,28 L54,78' }, { num: 4, path: 'M68,52 L84,78' }],
  'ㅏ': [{ num: 1, path: 'M42,16 L42,84' }, { num: 2, path: 'M42,50 L72,50' }],
  'ㅑ': [{ num: 1, path: 'M42,16 L42,84' }, { num: 2, path: 'M42,38 L72,38' }, { num: 3, path: 'M42,60 L72,60' }],
  'ㅓ': [{ num: 1, path: 'M28,50 L58,50' }, { num: 2, path: 'M58,16 L58,84' }],
  'ㅕ': [{ num: 1, path: 'M28,38 L58,38' }, { num: 2, path: 'M28,60 L58,60' }, { num: 3, path: 'M58,16 L58,84' }],
  'ㅗ': [{ num: 1, path: 'M50,24 L50,58' }, { num: 2, path: 'M18,58 L82,58' }],
  'ㅛ': [{ num: 1, path: 'M38,24 L38,58' }, { num: 2, path: 'M62,24 L62,58' }, { num: 3, path: 'M18,58 L82,58' }],
  'ㅜ': [{ num: 1, path: 'M18,42 L82,42' }, { num: 2, path: 'M50,42 L50,78' }],
  'ㅠ': [{ num: 1, path: 'M18,42 L82,42' }, { num: 2, path: 'M38,42 L38,78' }, { num: 3, path: 'M62,42 L62,78' }],
  'ㅡ': [{ num: 1, path: 'M16,50 L84,50' }],
  'ㅣ': [{ num: 1, path: 'M50,16 L50,84' }],
  'ㅐ': [{ num: 1, path: 'M34,16 L34,84' }, { num: 2, path: 'M34,50 L58,50' }, { num: 3, path: 'M66,16 L66,84' }],
  'ㅒ': [{ num: 1, path: 'M34,16 L34,84' }, { num: 2, path: 'M34,38 L58,38' }, { num: 3, path: 'M34,60 L58,60' }, { num: 4, path: 'M66,16 L66,84' }],
  'ㅔ': [{ num: 1, path: 'M24,50 L48,50' }, { num: 2, path: 'M48,16 L48,84' }, { num: 3, path: 'M72,16 L72,84' }],
  'ㅖ': [{ num: 1, path: 'M24,38 L48,38' }, { num: 2, path: 'M24,60 L48,60' }, { num: 3, path: 'M48,16 L48,84' }, { num: 4, path: 'M72,16 L72,84' }],
  'ㅘ': [{ num: 1, path: 'M36,24 L36,64' }, { num: 2, path: 'M16,64 L56,64' }, { num: 3, path: 'M64,18 L64,84' }, { num: 4, path: 'M64,50 L84,50' }],
  'ㅙ': [{ num: 1, path: 'M30,24 L30,64' }, { num: 2, path: 'M14,64 L48,64' }, { num: 3, path: 'M54,18 L54,84' }, { num: 4, path: 'M54,50 L72,50' }, { num: 5, path: 'M76,18 L76,84' }],
  'ㅚ': [{ num: 1, path: 'M38,24 L38,64' }, { num: 2, path: 'M16,64 L60,64' }, { num: 3, path: 'M72,18 L72,84' }],
  'ㅝ': [{ num: 1, path: 'M16,42 L56,42' }, { num: 2, path: 'M36,42 L36,78' }, { num: 3, path: 'M52,50 L72,50' }, { num: 4, path: 'M72,18 L72,84' }],
  'ㅞ': [{ num: 1, path: 'M14,42 L48,42' }, { num: 2, path: 'M30,42 L30,78' }, { num: 3, path: 'M44,50 L62,50' }, { num: 4, path: 'M62,18 L62,84' }, { num: 5, path: 'M80,18 L80,84' }],
  'ㅟ': [{ num: 1, path: 'M16,42 L60,42' }, { num: 2, path: 'M38,42 L38,78' }, { num: 3, path: 'M74,18 L74,84' }],
  'ㅢ': [{ num: 1, path: 'M16,58 L60,58' }, { num: 2, path: 'M74,18 L74,84' }]
};
