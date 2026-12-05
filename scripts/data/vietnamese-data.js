// Vietnamese Alphabet (Chữ Quốc Ngữ) & Tone Marks (29 letters + 5 tone marks)

export const VIETNAMESE_ALPHABET = [
  { char: 'a', upper: 'A', romaji: 'a', type: 'vowel', note: 'Open "a" as in "father"' },
  { char: 'ă', upper: 'Ă', romaji: 'ă', type: 'vowel', note: 'Short "a" (must take a final consonant)' },
  { char: 'â', upper: 'Â', romaji: 'â', type: 'vowel', note: 'Short central "uh" sound' },
  { char: 'b', upper: 'B', romaji: 'b', type: 'consonant', note: 'Implosive "b"' },
  { char: 'c', upper: 'C', romaji: 'k', type: 'consonant', note: 'Unaspirated "k" before a, o, u' },
  { char: 'd', upper: 'D', romaji: 'z / y', type: 'consonant', note: 'Northern "z", Southern "y"' },
  { char: 'đ', upper: 'Đ', romaji: 'd', type: 'consonant', note: 'Hard "d" (barred D)' },
  { char: 'e', upper: 'E', romaji: 'e', type: 'vowel', note: 'Open "e" as in "bet"' },
  { char: 'ê', upper: 'Ê', romaji: 'ê', type: 'vowel', note: 'Close "e" like "ay" without glide' },
  { char: 'g', upper: 'G', romaji: 'g', type: 'consonant', note: 'Hard "g" (soft "z" as gi-)' },
  { char: 'h', upper: 'H', romaji: 'h', type: 'consonant', note: 'Like "h" in "hat"' },
  { char: 'i', upper: 'I', romaji: 'i', type: 'vowel', note: 'Like "ee" in "see"' },
  { char: 'k', upper: 'K', romaji: 'k', type: 'consonant', note: 'Unaspirated "k" before i, e, ê' },
  { char: 'l', upper: 'L', romaji: 'l', type: 'consonant', note: 'Like "l" in "let"' },
  { char: 'm', upper: 'M', romaji: 'm', type: 'consonant', note: 'Like "m" in "man"' },
  { char: 'n', upper: 'N', romaji: 'n', type: 'consonant', note: 'Like "n" in "no"' },
  { char: 'o', upper: 'O', romaji: 'o', type: 'vowel', note: 'Open "aw" sound' },
  { char: 'ô', upper: 'Ô', romaji: 'ô', type: 'vowel', note: 'Close "o" as in "more"' },
  { char: 'ơ', upper: 'Ơ', romaji: 'ơ', type: 'vowel', note: 'Unrounded "er/uh" sound' },
  { char: 'p', upper: 'P', romaji: 'p', type: 'consonant', note: 'Unaspirated "p" (mainly in ph- or finals)' },
  { char: 'q', upper: 'Q', romaji: 'kw', type: 'consonant', note: 'Always paired with u (qu-)' },
  { char: 'r', upper: 'R', romaji: 'r / z', type: 'consonant', note: 'Northern "z", Southern rolled "r"' },
  { char: 's', upper: 'S', romaji: 's / sh', type: 'consonant', note: 'Northern "s", Southern retroflex "sh"' },
  { char: 't', upper: 'T', romaji: 't', type: 'consonant', note: 'Unaspirated "t"' },
  { char: 'u', upper: 'U', romaji: 'u', type: 'vowel', note: 'Like "oo" in "moon"' },
  { char: 'ư', upper: 'Ư', romaji: 'ư', type: 'vowel', note: 'High unrounded "uh/oo" (lips spread)' },
  { char: 'v', upper: 'V', romaji: 'v', type: 'consonant', note: 'Like "v" in "vine"' },
  { char: 'x', upper: 'X', romaji: 's', type: 'consonant', note: 'Soft "s" as in "sun"' },
  { char: 'y', upper: 'Y', romaji: 'i', type: 'vowel', note: 'Long "ee" sound' },

  // 5 Tone Diacritics (plus level tone)
  { char: '\u0301', displayChar: '◌́', romaji: 'sắc (rising)', type: 'sign', note: 'Dấu sắc — high rising tone' },
  { char: '\u0300', displayChar: '◌̀', romaji: 'huyền (falling)', type: 'sign', note: 'Dấu huyền — low falling breathy tone' },
  { char: '\u0309', displayChar: '◌̉', romaji: 'hỏi (dipping)', type: 'sign', note: 'Dấu hỏi — dipping-rising tone' },
  { char: '\u0303', displayChar: '◌̃', romaji: 'ngã (creaky)', type: 'sign', note: 'Dấu ngã — high broken / glottalized tone' },
  { char: '\u0323', displayChar: '◌̣', romaji: 'nặng (heavy)', type: 'sign', note: 'Dấu nặng — low short glottalized tone' }
];

export const VIETNAMESE_CHAR_LOOKUP = Object.fromEntries(
  VIETNAMESE_ALPHABET.map(item => [item.char, item])
);

export const VIETNAMESE_KEYBOARD_ROWS = {
  layer1: [
    ['q', 'w' in VIETNAMESE_CHAR_LOOKUP ? 'w' : 'ư', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'đ', 'g', 'h', 'k', 'l', 'ơ'],
    ['SHIFT_KEY', 'x', 'c', 'v', 'b', 'n', 'm', 'ă', 'â', 'ê', 'ô']
  ],
  layer2: [
    ['ă', 'â', 'ê', 'ô', 'ơ', 'ư', 'đ', '\u0301', '\u0300', '\u0309'],
    ['a', 'e', 'i', 'o', 'u', 'y', '\u0303', '\u0323', ''],
    ['SHIFT_KEY', 'q', 'r', 't', 'p', 's', 'd', 'g', 'h', 'k', 'l']
  ]
};

export const VIETNAMESE_SECTIONS = [
  {
    id: 'vowels',
    name: 'Vowels (12)',
    shortName: 'Vowels',
    characters: VIETNAMESE_ALPHABET.filter(c => c.type === 'vowel')
  },
  {
    id: 'consonants',
    name: 'Consonants (17)',
    shortName: 'Cons.',
    characters: VIETNAMESE_ALPHABET.filter(c => c.type === 'consonant')
  },
  {
    id: 'tones',
    name: 'Tone Marks (5)',
    shortName: 'Tones',
    characters: VIETNAMESE_ALPHABET.filter(c => c.type === 'sign')
  }
];

export const VIETNAMESE_STROKE_ORDER = {};
