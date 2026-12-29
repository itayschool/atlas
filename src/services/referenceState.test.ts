import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReferenceKey,
  clampHelperPage,
  clampHelperScale,
  clampWebZoom,
  parseReferenceStateMap,
  pruneReferenceStateMap,
  stepWebZoom,
} from './referenceState';

test('buildReferenceKey maps builtin PDFs consistently across split pane and modal', () => {
  assert.equal(
    buildReferenceKey({ kind: 'builtin', catalogId: 'BUILTIN_FORMULAS' }),
    'builtin:BUILTIN_FORMULAS'
  );
  assert.equal(
    buildReferenceKey({ kind: 'web', url: './books/formulas.pdf' }),
    'builtin:BUILTIN_FORMULAS'
  );
  assert.equal(
    buildReferenceKey({ kind: 'web', url: 'https://example.com/books/geometry.pdf' }),
    'builtin:BUILTIN_GEOMETRY'
  );
  assert.equal(buildReferenceKey({ kind: 'tiktek' }), 'web:tiktek');
  assert.equal(buildReferenceKey({ kind: 'book', bookId: 42 }), 'book:42');
});

test('clamp helpers enforce safe bounds for page, PDF scale, and Tiktek web zoom', () => {
  assert.equal(clampHelperPage(-3), 1);
  assert.equal(clampHelperPage(4.9), 4);
  assert.equal(clampHelperPage(99, 12), 12);
  assert.equal(clampHelperScale(0.05), 0.2);
  assert.equal(clampHelperScale(9), 5.0);
  assert.equal(clampWebZoom(0.1), 0.35);
  assert.equal(clampWebZoom(5), 3.5);
  assert.equal(stepWebZoom(1, 0.15), 1.15);
  assert.equal(stepWebZoom(0.4, -0.2), 0.35);
});

test('parseReferenceStateMap sanitizes corrupted JSON and invalid fields', () => {
  assert.deepEqual(parseReferenceStateMap('not json{'), {});
  const parsed = parseReferenceStateMap(
    JSON.stringify({
      'builtin:BUILTIN_FORMULAS': {
        page: 3,
        zoomMode: 'custom',
        customScale: 1.4,
        webZoom: 1.25,
        updatedAt: 100,
      },
      'bad-entry': { page: -5, zoomMode: 'weird', customScale: 99, webZoom: -1 },
    })
  );
  assert.equal(parsed['builtin:BUILTIN_FORMULAS'].page, 3);
  assert.equal(parsed['builtin:BUILTIN_FORMULAS'].zoomMode, 'custom');
  assert.equal(parsed['builtin:BUILTIN_FORMULAS'].customScale, 1.4);
  assert.equal(parsed['bad-entry'].page, 1);
  assert.equal(parsed['bad-entry'].zoomMode, 'fit-width');
  assert.equal(parsed['bad-entry'].customScale, 5.0);
  assert.equal(parsed['bad-entry'].webZoom, 0.35);
});

test('pruneReferenceStateMap retains most recently updated entries', () => {
  const pruned = pruneReferenceStateMap(
    {
      a: { page: 1, zoomMode: 'fit-width', customScale: 1, webZoom: 1, updatedAt: 10 },
      b: { page: 2, zoomMode: 'fit-width', customScale: 1, webZoom: 1, updatedAt: 30 },
      c: { page: 3, zoomMode: 'fit-width', customScale: 1, webZoom: 1, updatedAt: 20 },
    },
    2
  );
  assert.deepEqual(Object.keys(pruned).sort(), ['b', 'c']);
});
