// Arabic Script (العربية) Phone Keyboard & 28+ Letters Data

export const ARABIC_ALPHABET = [
  { char: 'ا', romaji: 'ā / a', type: 'vowel', note: 'Alif — long "aa" or carrier for glottal stop' },
  { char: 'ب', romaji: 'b', type: 'consonant', note: 'Ba — like "b" in "bat"' },
  { char: 'ت', romaji: 't', type: 'consonant', note: 'Ta — like "t" in "top"' },
  { char: 'ث', romaji: 'th', type: 'consonant', note: 'Tha — like "th" in "think"' },
  { char: 'ج', romaji: 'j / g', type: 'consonant', note: 'Jim — "j" as in "jam" (Egyptian "g")' },
  { char: 'ح', romaji: 'ḥ', type: 'consonant', note: 'Ha — deep breathy pharyngeal "h"' },
  { char: 'خ', romaji: 'kh', type: 'consonant', note: 'Kha — like Scottish "loch"' },
  { char: 'د', romaji: 'd', type: 'consonant', note: 'Dal — like "d" in "dog"' },
  { char: 'ذ', romaji: 'dh', type: 'consonant', note: 'Dhal — like "th" in "this"' },
  { char: 'ر', romaji: 'r', type: 'consonant', note: 'Ra — rolled "r"' },
  { char: 'ز', romaji: 'z', type: 'consonant', note: 'Zay — like "z" in "zoo"' },
  { char: 'س', romaji: 's', type: 'consonant', note: 'Sin — like "s" in "sun"' },
  { char: 'ش', romaji: 'sh', type: 'consonant', note: 'Shin — like "sh" in "ship"' },
  { char: 'ص', romaji: 'ṣ', type: 'consonant', note: 'Sad — emphatic "s"' },
  { char: 'ض', romaji: 'ḍ', type: 'consonant', note: 'Dad — emphatic "d"' },
  { char: 'ط', romaji: 'ṭ', type: 'consonant', note: 'Ta — emphatic "t"' },
  { char: 'ظ', romaji: 'ẓ', type: 'consonant', note: 'Za — emphatic "th" in "this"' },
  { char: 'ع', romaji: 'ʿ', type: 'consonant', note: 'Ayn — voiced pharyngeal fricative' },
  { char: 'غ', romaji: 'gh', type: 'consonant', note: 'Ghayn — voiced French/uvular "r"' },
  { char: 'ف', romaji: 'f', type: 'consonant', note: 'Fa — like "f" in "fun"' },
  { char: 'ق', romaji: 'q', type: 'consonant', note: 'Qaf — deep uvular "k"' },
  { char: 'ك', romaji: 'k', type: 'consonant', note: 'Kaf — like "k" in "kite"' },
  { char: 'ل', romaji: 'l', type: 'consonant', note: 'Lam — like "l" in "let"' },
  { char: 'م', romaji: 'm', type: 'consonant', note: 'Mim — like "m" in "map"' },
  { char: 'ن', romaji: 'n', type: 'consonant', note: 'Nun — like "n" in "no"' },
  { char: 'ه', romaji: 'h', type: 'consonant', note: 'Ha — soft "h" as in "hat"' },
  { char: 'و', romaji: 'w / ū', type: 'vowel', note: 'Waw — "w" as in "we" or long "oo"' },
  { char: 'ي', romaji: 'y / ī', type: 'vowel', note: 'Ya — "y" as in "yes" or long "ee"' },

  // Common Hamza & Special Forms
  { char: 'أ', romaji: 'ʾa', type: 'sign', note: 'Alif with hamza above' },
  { char: 'إ', romaji: 'ʾi', type: 'sign', note: 'Alif with hamza below' },
  { char: 'آ', romaji: 'ʾā', type: 'sign', note: 'Alif madda — long "aa"' },
  { char: 'ة', romaji: '-a / -at', type: 'sign', note: 'Ta marbuta — feminine noun ending' },
  { char: 'ى', romaji: 'ā', type: 'sign', note: 'Alif maqsura — final "aa"' },
  { char: 'ء', romaji: 'ʾ', type: 'sign', note: 'Hamza — glottal stop' }
];

export const ARABIC_CHAR_LOOKUP = Object.fromEntries(
  ARABIC_ALPHABET.map(item => [item.char, item])
);

// Standard Arabic Phone Keyboard Layout
export const ARABIC_KEYBOARD_ROWS = {
  layer1: [
    ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج'],
    ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
    ['SHIFT_KEY', 'ئ' in ARABIC_CHAR_LOOKUP ? 'ئ' : 'ء', 'ء', 'ؤ' in ARABIC_CHAR_LOOKUP ? 'ؤ' : 'أ', 'ر', 'لا' in ARABIC_CHAR_LOOKUP ? 'لا' : 'آ', 'ى', 'ة', 'و', 'ز', 'ظ']
  ],
  layer2: [
    ['د', 'ذ', 'أ', 'إ', 'آ', 'ة', 'ى', 'ء', 'ق', 'ف', 'غ'],
    ['ض', 'ص', 'ث', 'ح', 'خ', 'ع', 'ه', 'ش', 'س', 'ط', 'ظ'],
    ['SHIFT_KEY', 'ز', 'ر', 'و', 'ي', 'ا', 'ل', 'م', 'ن', 'ك', 'ب']
  ]
};

export const ARABIC_SECTIONS = [
  {
    id: 'letters',
    name: 'Arabic Letters (28)',
    shortName: 'Letters',
    characters: ARABIC_ALPHABET.filter(c => c.type !== 'sign')
  },
  {
    id: 'forms',
    name: 'Hamza & Forms (6)',
    shortName: 'Forms',
    characters: ARABIC_ALPHABET.filter(c => c.type === 'sign')
  }
];

export const ARABIC_STROKE_ORDER = {};
