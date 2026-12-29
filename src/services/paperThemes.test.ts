import test from 'node:test';
import assert from 'node:assert/strict';
import {
  READER_PAPER_THEMES,
  getNextPaperFilter,
  getPaperTheme,
  isValidPaperFilter,
} from './paperThemes';

test('READER_PAPER_THEMES contains 16 unique themes evenly balanced between light and dark', () => {
  assert.equal(READER_PAPER_THEMES.length, 16);
  const ids = new Set(READER_PAPER_THEMES.map((t) => t.id));
  assert.equal(ids.size, 16);
  assert.equal(READER_PAPER_THEMES.filter((t) => t.isDark).length, 7);
  assert.equal(READER_PAPER_THEMES.filter((t) => !t.isDark).length, 9);
  for (const required of [
    'original',
    'cream',
    'warm',
    'sepia',
    'parchment',
    'blush',
    'sage',
    'sky',
    'e-ink',
    'charcoal',
    'forest-dark',
    'amber-night',
    'plum-night',
    'dark-invert',
    'midnight',
    'oled',
  ]) {
    assert.ok(ids.has(required as (typeof READER_PAPER_THEMES)[number]['id']), `missing ${required}`);
  }
});

test('isValidPaperFilter validates known ids and rejects unknowns', () => {
  assert.equal(isValidPaperFilter('sepia'), true);
  assert.equal(isValidPaperFilter('midnight'), true);
  assert.equal(isValidPaperFilter('parchment'), true);
  assert.equal(isValidPaperFilter('oled'), true);
  assert.equal(isValidPaperFilter('invalid'), false);
  assert.equal(isValidPaperFilter(null), false);
});

test('getPaperTheme falls back to original for unknown ids', () => {
  assert.equal(getPaperTheme('sage').id, 'sage');
  assert.equal(getPaperTheme('amber-night').id, 'amber-night');
  assert.equal(getPaperTheme('nonexistent').id, 'original');
});

test('getNextPaperFilter cycles smoothly through all 16 themes and wraps', () => {
  let cur = READER_PAPER_THEMES[0].id;
  const visited = [cur];
  for (let i = 0; i < READER_PAPER_THEMES.length - 1; i++) {
    cur = getNextPaperFilter(cur);
    visited.push(cur);
  }
  assert.equal(new Set(visited).size, 16);
  assert.equal(getNextPaperFilter(cur), 'original');
});
