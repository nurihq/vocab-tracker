import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KHMER_A_SERIES,
  KHMER_O_SERIES,
  KHMER_CONSONANT_ROMAJI,
  getKhmerConsonantSeries,
  resolveKhmerClusterSeries,
  formatStudyTextHtml,
  parseKhmerWordTokens,
  getKhmerWordRomanisation
} from '../languages.js';

test('1. All 33 Khmer consonants map consistently to 15 A-series and 18 O-series', () => {
  assert.equal(KHMER_A_SERIES.size, 15);
  assert.equal(KHMER_O_SERIES.size, 18);
  for (const c of KHMER_A_SERIES) {
    assert.equal(getKhmerConsonantSeries(c), 'a');
    assert.equal(KHMER_CONSONANT_ROMAJI[c]?.series, 'a');
  }
  for (const c of KHMER_O_SERIES) {
    assert.equal(getKhmerConsonantSeries(c), 'o');
    assert.equal(KHMER_CONSONANT_ROMAJI[c]?.series, 'o');
  }
  assert.equal(getKhmerConsonantSeries('រ'), 'o');
});

test('2. Coeng ro (្រ) renders as O-series (purple) alongside A-series base (orange)', () => {
  for (const word of ['ក្រូច', 'ក្រហម', 'ប្រផេះ', 'ច្រើន', 'ប្រាក់', 'ប្រែ', 'ត្រៀម', 'ក្រឿង']) {
    const html = formatStudyTextHtml(word, true);
    assert.match(html, /khmer-color-o/, `${word} should include O-series (purple) layer for ្រ`);
    assert.match(html, /khmer-color-a/, `${word} should include A-series (orange) layer for base consonant`);
  }
});

test('3. Multi-subscript clusters color every consonant individually regardless of subscript order', () => {
  // ស្ត្រី (ស A + ្ត A + ្រ O + ី) and reversed ស្រ្តី (ស A + ្រ O + ្ត A + ី)
  for (const word of ['ស្ត្រី', 'ស្រ្តី']) {
    const html = formatStudyTextHtml(word, true);
    assert.match(html, /khmer-color-o[^>]*>[^<]*្រ/);
    assert.match(html, /khmer-ov-right khmer-color-a">ស្ត</);
  }

  // កន្ត្រៃ (ន O + ្ត A + ្រ O + ៃ): ្រ purple, ្ត orange, ន purple, and exact ៃ spacer
  const html = formatStudyTextHtml('កន្ត្រៃ', true);
  assert.match(html, /khmer-ov-spacer">ន្ត្រៃ</, 'Should use exact ៃ spacer width');
  assert.match(html, /khmer-color-o">ន្ត្រ</);
  assert.match(html, /khmer-color-a">ន្ត</);
  assert.match(html, /khmer-ov-right khmer-color-o">ន</);
});

test('4. Right-extending subscripts (្ប, ្យ, ្ស, ្ឃ, ្ឈ, ្ឍ, ្ឡ) align base at left:0 even with pre-vowels', () => {
  for (const [word, base, baseSeries, subSeries] of [
    ['ល្បែង', 'ល', 'o', 'a'],
    ['ម្សៅ', 'ម', 'o', 'a'],
    ['ខ្យែ', 'ខ', 'a', 'o'],
    ['ត្ឃែ', 'ត', 'a', 'o'],
    ['ច្ឈេ', 'ច', 'a', 'o'],
    ['ស្ឍោ', 'ស', 'a', 'o'],
    ['គ្ឡេ', 'គ', 'o', 'a'],
  ]) {
    const html = formatStudyTextHtml(word, true);
    assert.match(html, /khmer-ov-anchor/, `${word} should anchor pre-vowel`);
    assert.match(html, new RegExp(`khmer-ov-left khmer-color-${baseSeries}">${base}`), `${word} base ${base} must be left-aligned inside consCluster box`);
    assert.match(html, new RegExp(`khmer-color-${subSeries}`), `${word} subscript must have series ${subSeries}`);
  }
});

test('5. Pre-vowels with right ា-stem (ោ, ៅ, ើ, ឿ, ៀ) apply clipped ា-ligature layer cleanly', () => {
  for (const word of ['បៀរ', 'បឿ', 'ប៉ោម', 'ប្រាក់', 'ច្រើន']) {
    const html = formatStudyTextHtml(word, true);
    assert.match(html, /khmer-ov-clip/, `${word} should clip ligated ា-stem cleanly`);
    assert.match(html, /ា</, `${word} should include ា ligature suffix inside clipped layer`);
  }
});

test('6. resolveKhmerClusterSeries handles multi-subscript obstruent dominance and អ obstruent', () => {
  // កន្ត្រៃ: ន (O sonorant) + ្ត (A obstruent) + ្រ (O sonorant) -> A-series ('ai')
  assert.equal(resolveKhmerClusterSeries('ន', ['ត', 'រ'], ''), 'a');
  assert.equal(getKhmerWordRomanisation('កន្ត្រៃ'), 'ka + no + ta + ro + ai');
  // ស្ត្រី: ស (A) + ្ត (A) + ្រ (O) -> A-series ('ei')
  assert.equal(resolveKhmerClusterSeries('ស', ['ត', 'រ'], ''), 'a');
  // គ្អ: គ (O obstruent) + ្អ (A glottal obstruent) -> A-series
  assert.equal(resolveKhmerClusterSeries('គ', ['អ'], ''), 'a');
  // ពណ៌លឿង: Robat ៌ gets 'robat' label in token pills
  const tokens = parseKhmerWordTokens('ពណ៌លឿង');
  const robat = tokens.find(t => t.char === '៌');
  assert.ok(robat, 'Should parse Robat sign in ពណ៌លឿង');
  assert.equal(robat.romaji, 'robat');
});
