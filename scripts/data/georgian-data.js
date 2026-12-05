// Georgian Mkhedruli (ქწერტყუიოპ / QWERTY) Phone Keyboard & Alphabet Data (33 letters)

export const GEORGIAN_ALPHABET = [
  { char: 'ა', romaji: 'a', type: 'vowel', note: 'Like "a" in "father"' },
  { char: 'ბ', romaji: 'b', type: 'consonant', note: 'Like "b" in "bat"' },
  { char: 'გ', romaji: 'g', type: 'consonant', note: 'Hard "g" as in "go"' },
  { char: 'დ', romaji: 'd', type: 'consonant', note: 'Like "d" in "dog"' },
  { char: 'ე', romaji: 'e', type: 'vowel', note: 'Like "e" in "bet"' },
  { char: 'ვ', romaji: 'v', type: 'consonant', note: 'Like "v" in "vine"' },
  { char: 'ზ', romaji: 'z', type: 'consonant', note: 'Like "z" in "zoo"' },
  { char: 'თ', romaji: 't', type: 'consonant', note: 'Aspirated "t" with puff of air (like "top")' },
  { char: 'ი', romaji: 'i', type: 'vowel', note: 'Like "ee" in "meet"' },
  { char: 'კ', romaji: "k'", type: 'consonant', note: 'Ejective "k" — sharp glottal pop without breath' },
  { char: 'ლ', romaji: 'l', type: 'consonant', note: 'Like "l" in "light"' },
  { char: 'მ', romaji: 'm', type: 'consonant', note: 'Like "m" in "map"' },
  { char: 'ნ', romaji: 'n', type: 'consonant', note: 'Like "n" in "no"' },
  { char: 'ო', romaji: 'o', type: 'vowel', note: 'Like "o" in "more"' },
  { char: 'პ', romaji: "p'", type: 'consonant', note: 'Ejective "p" — sharp lip pop without breath' },
  { char: 'ჟ', romaji: 'zh', type: 'consonant', note: 'Like "s" in "measure"' },
  { char: 'რ', romaji: 'r', type: 'consonant', note: 'Rolled / tapped "r"' },
  { char: 'ს', romaji: 's', type: 'consonant', note: 'Like "s" in "sun"' },
  { char: 'ტ', romaji: "t'", type: 'consonant', note: 'Ejective "t" — sharp tongue pop without breath' },
  { char: 'უ', romaji: 'u', type: 'vowel', note: 'Like "oo" in "moon"' },
  { char: 'ფ', romaji: 'p', type: 'consonant', note: 'Aspirated "p" with puff of air (like "pet")' },
  { char: 'ქ', romaji: 'k', type: 'consonant', note: 'Aspirated "k" with puff of air (like "kite")' },
  { char: 'ღ', romaji: 'gh', type: 'consonant', note: 'Voiced uvular fricative (like French "r")' },
  { char: 'ყ', romaji: "q'", type: 'consonant', note: 'Deep uvular ejective "q" from back of throat' },
  { char: 'შ', romaji: 'sh', type: 'consonant', note: 'Like "sh" in "shut"' },
  { char: 'ჩ', romaji: 'ch', type: 'consonant', note: 'Aspirated "ch" as in "church"' },
  { char: 'ც', romaji: 'ts', type: 'consonant', note: 'Aspirated "ts" as in "cats"' },
  { char: 'ძ', romaji: 'dz', type: 'consonant', note: 'Like "ds" in "kids"' },
  { char: 'წ', romaji: "ts'", type: 'consonant', note: 'Ejective "ts" — sharp without breath' },
  { char: 'ჭ', romaji: "ch'", type: 'consonant', note: 'Ejective "ch" — sharp without breath' },
  { char: 'ხ', romaji: 'kh', type: 'consonant', note: 'Guttural "ch" as in Scottish "loch"' },
  { char: 'ჯ', romaji: 'j', type: 'consonant', note: 'Like "j" in "jam"' },
  { char: 'ჰ', romaji: 'h', type: 'consonant', note: 'Like "h" in "hat"' }
];

export const GEORGIAN_CHAR_LOOKUP = Object.fromEntries(
  GEORGIAN_ALPHABET.map(item => [item.char, item])
);

// Standard Georgian QWERTY-mapped phone keyboard layout (26 base + 7 shifted keys)
export const GEORGIAN_KEYBOARD_ROWS = {
  layer1: [
    ['ქ', 'წ', 'ე', 'რ', 'ტ', 'ყ', 'უ', 'ი', 'ო', 'პ'],
    ['ა', 'ს', 'დ', 'ფ', 'გ', 'ჰ', 'ჯ', 'კ', 'ლ', ''],
    ['SHIFT_KEY', 'ზ', 'ხ', 'ც', 'ვ', 'ბ', 'ნ', 'მ', '', '']
  ],
  layer2: [
    ['', 'ჭ', '', 'ღ', 'თ', '', '', '', '', ''],
    ['', 'შ', '', '', '', '', 'ჟ', '', '', ''],
    ['SHIFT_KEY', 'ძ', '', 'ჩ', '', '', '', '', '', '']
  ]
};

export const GEORGIAN_SECTIONS = [
  {
    id: 'vowels',
    title: 'Vowels (5)',
    characters: GEORGIAN_ALPHABET.filter(c => c.type === 'vowel')
  },
  {
    id: 'consonants',
    title: 'Consonants (28)',
    characters: GEORGIAN_ALPHABET.filter(c => c.type === 'consonant')
  }
];

export const GEORGIAN_STROKE_ORDER = {};
