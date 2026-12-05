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
