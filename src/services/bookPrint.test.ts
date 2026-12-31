import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPageRangeSummary, parsePageRange } from './bookPrint';

test('parsePageRange parses single pages, ranges, en-dashes, and lists cleanly', () => {
  assert.deepEqual(parsePageRange('123-126', 200).pages, [123, 124, 125, 126]);
  assert.deepEqual(parsePageRange('10–12', 200).pages, [10, 11, 12]);
  assert.deepEqual(parsePageRange('5, 1-3, 3, 8', 20).pages, [1, 2, 3, 5, 8]);
  assert.deepEqual(parsePageRange('7-5', 20).pages, [5, 6, 7]);
});

test('parsePageRange rejects empty, malformed, or out-of-bounds ranges', () => {
  assert.ok(parsePageRange('', 50).error);
  assert.ok(parsePageRange('0-3', 50).error);
  assert.ok(parsePageRange('40-60', 50).error);
  assert.ok(parsePageRange('abc', 50).error);
  assert.ok(parsePageRange('1-2-3', 50).error);
});

test('formatPageRangeSummary compresses consecutive pages neatly', () => {
  assert.equal(formatPageRangeSummary([1, 2, 3, 5, 8, 9, 10]), '1-3, 5, 8-10');
  assert.equal(formatPageRangeSummary([]), '');
});
