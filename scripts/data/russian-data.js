// Russian Cyrillic (ЙЦУКЕН) Phone Keyboard & Alphabet Data (33 letters)

export const RUSSIAN_ALPHABET = [
  { char: 'а', upper: 'А', romaji: 'a', type: 'vowel', note: 'Like "a" in "father" (when stressed)' },
  { char: 'б', upper: 'Б', romaji: 'b', type: 'consonant', note: 'Like "b" in "bat"' },
  { char: 'в', upper: 'В', romaji: 'v', type: 'consonant', note: 'Like "v" in "vine"' },
  { char: 'г', upper: 'Г', romaji: 'g', type: 'consonant', note: 'Hard "g" as in "go"' },
  { char: 'д', upper: 'Д', romaji: 'd', type: 'consonant', note: 'Like "d" in "dog"' },
  { char: 'е', upper: 'Е', romaji: 'ye', type: 'vowel', note: 'Like "ye" in "yes"' },
  { char: 'ё', upper: 'Ё', romaji: 'yo', type: 'vowel', note: 'Like "yo" in "yoga" (always stressed)' },
  { char: 'ж', upper: 'Ж', romaji: 'zh', type: 'consonant', note: 'Like "s" in "measure" / "treasure"' },
  { char: 'з', upper: 'З', romaji: 'z', type: 'consonant', note: 'Like "z" in "zoo"' },
  { char: 'и', upper: 'И', romaji: 'i', type: 'vowel', note: 'Like "ee" in "meet"' },
  { char: 'й', upper: 'Й', romaji: 'y', type: 'consonant', note: 'Short "y" as in "boy"' },
  { char: 'к', upper: 'К', romaji: 'k', type: 'consonant', note: 'Like "k" in "kite"' },
  { char: 'л', upper: 'Л', romaji: 'l', type: 'consonant', note: 'Dark "l" as in "bell"' },
  { char: 'м', upper: 'М', romaji: 'm', type: 'consonant', note: 'Like "m" in "map"' },
  { char: 'н', upper: 'Н', romaji: 'n', type: 'consonant', note: 'Like "n" in "no"' },
  { char: 'о', upper: 'О', romaji: 'o', type: 'vowel', note: 'Like "o" in "more" (when stressed)' },
  { char: 'п', upper: 'П', romaji: 'p', type: 'consonant', note: 'Like "p" in "pet"' },
  { char: 'р', upper: 'Р', romaji: 'r', type: 'consonant', note: 'Rolled / trilled "r"' },
  { char: 'с', upper: 'С', romaji: 's', type: 'consonant', note: 'Like "s" in "sun"' },
  { char: 'т', upper: 'Т', romaji: 't', type: 'consonant', note: 'Like "t" in "top"' },
  { char: 'у', upper: 'У', romaji: 'u', type: 'vowel', note: 'Like "oo" in "moon"' },
  { char: 'ф', upper: 'Ф', romaji: 'f', type: 'consonant', note: 'Like "f" in "fun"' },
  { char: 'х', upper: 'Х', romaji: 'kh', type: 'consonant', note: 'Guttural "ch" as in Scottish "loch"' },
  { char: 'ц', upper: 'Ц', romaji: 'ts', type: 'consonant', note: 'Like "ts" in "cats"' },
  { char: 'ч', upper: 'Ч', romaji: 'ch', type: 'consonant', note: 'Soft "ch" as in "cheese"' },
  { char: 'ш', upper: 'Ш', romaji: 'sh', type: 'consonant', note: 'Hard "sh" as in "shut"' },
  { char: 'щ', upper: 'Щ', romaji: 'shch', type: 'consonant', note: 'Long soft "sh" as in "fresh cheese"' },
  { char: 'ъ', upper: 'Ъ', romaji: 'ʺ', type: 'sign', note: 'Hard sign — keeps preceding consonant unpalatalized' },
  { char: 'ы', upper: 'Ы', romaji: 'y', type: 'vowel', note: 'Deep "i" pronounced with tongue pulled back' },
  { char: 'ь', upper: 'Ь', romaji: 'ʹ', type: 'sign', note: 'Soft sign — palatalizes (softens) preceding consonant' },
  { char: 'э', upper: 'Э', romaji: 'e', type: 'vowel', note: 'Like "e" in "met"' },
  { char: 'ю', upper: 'Ю', romaji: 'yu', type: 'vowel', note: 'Like "you"' },
  { char: 'я', upper: 'Я', romaji: 'ya', type: 'vowel', note: 'Like "ya" in "yard"' }
];

export const RUSSIAN_CHAR_LOOKUP = Object.fromEntries(
  RUSSIAN_ALPHABET.map(item => [item.char, item])
);

// Standard Russian ЙЦУКЕН phone keyboard layout
export const RUSSIAN_KEYBOARD_ROWS = {
  layer1: [
    ['й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х'],
    ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э'],
    ['SHIFT_KEY', 'я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю', 'ё']
  ],
  layer2: [
    ['й', 'ц', 'у', 'к', 'ё', 'н', 'г', 'ш', 'щ', 'з', 'х'],
    ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э'],
    ['SHIFT_KEY', 'я', 'ч', 'с', 'м', 'и', 'т', 'ъ', 'б', 'ю', '']
  ]
};

export const RUSSIAN_SECTIONS = [
  {
    id: 'vowels',
    title: 'Vowels (10)',
    characters: RUSSIAN_ALPHABET.filter(c => c.type === 'vowel')
  },
  {
    id: 'consonants',
    title: 'Consonants (21)',
    characters: RUSSIAN_ALPHABET.filter(c => c.type === 'consonant')
  },
  {
    id: 'signs',
    title: 'Modifier Signs (2)',
    characters: RUSSIAN_ALPHABET.filter(c => c.type === 'sign')
  }
];

export const RUSSIAN_STROKE_ORDER = {};
