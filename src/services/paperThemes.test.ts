import test from 'node:test';
import assert from 'node:assert/strict';
import {
  READER_PAPER_THEMES,
  getNextPaperFilter,
  getPaperTheme,
  isValidPaperFilter,
} from './paperThemes';

test('READER_PAPER_THEMES contains 8 unique themes including original, warm, and dark-invert', () => {
  assert.equal(READER_PAPER_THEMES.length, 8);
  const ids = new Set(READER_PAPER_THEMES.map((t) => t.id));
  assert.equal(ids.size, 8);
  assert.ok(ids.has('original'));
  assert.ok(ids.has('warm'));
  assert.ok(ids.has('sepia'));
  assert.ok(ids.has('sage'));
  assert.ok(ids.has('sky'));
  assert.ok(ids.has('charcoal'));
  assert.ok(ids.has('dark-invert'));
  assert.ok(ids.has('midnight'));
});

test('isValidPaperFilter validates known ids and rejects unknowns', () => {
  assert.equal(isValidPaperFilter('sepia'), true);
  assert.equal(isValidPaperFilter('midnight'), true);
  assert.equal(isValidPaperFilter('invalid'), false);
  assert.equal(isValidPaperFilter(null), false);
});

test('getPaperTheme falls back to original for unknown ids', () => {
  assert.equal(getPaperTheme('sage').id, 'sage');
  assert.equal(getPaperTheme('nonexistent').id, 'original');
});

test('getNextPaperFilter cycles smoothly through all 8 themes and wraps', () => {
  let cur = READER_PAPER_THEMES[0].id;
  const visited = [cur];
  for (let i = 0; i < READER_PAPER_THEMES.length - 1; i++) {
    cur = getNextPaperFilter(cur);
    visited.push(cur);
  }
  assert.equal(new Set(visited).size, 8);
  assert.equal(getNextPaperFilter(cur), 'original');
});
