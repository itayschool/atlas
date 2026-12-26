import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortBooks,
  getDefaultSortDirection,
  getNextSortDirection,
  resolveSortDirection,
  sortBooks,
} from './bookSort';
import type { BookMeta } from '../types/library';

function makeBook(partial: Partial<BookMeta> & { id: number; title: string }): BookMeta {
  return {
    displayName: partial.title,
    catalogId: null,
    contentHash: `h-${partial.id}`,
    contentType: 'pdf',
    pageCount: 100,
    progressPage: 1,
    byteSize: 1024,
    favorite: false,
    shelf: '',
    tags: [],
    addedAtMs: 1000,
    lastOpenedAtMs: 1000,
    deletedAt: null,
    customToc: [],
    ...partial,
  };
}

const SAMPLE_BOOKS: BookMeta[] = [
  makeBook({
    id: 1,
    title: 'Linear Algebra',
    contentType: 'pdf',
    addedAtMs: 100,
    lastOpenedAtMs: 300,
    progressPage: 50,
    pageCount: 100,
    tags: ['math'],
  }),
  makeBook({
    id: 2,
    title: 'Calculus Notes',
    contentType: 'docx',
    addedAtMs: 300,
    lastOpenedAtMs: 100,
    progressPage: 80,
    pageCount: 100,
    tags: ['notes'],
  }),
  makeBook({
    id: 3,
    title: 'Geometry Proofs',
    contentType: 'pdf',
    addedAtMs: 200,
    lastOpenedAtMs: 200,
    progressPage: 1,
    pageCount: 0,
    tags: ['math'],
  }),
];

test('default and toggled sort directions behave sensibly', () => {
  assert.equal(getDefaultSortDirection('title'), 'asc');
  assert.equal(getDefaultSortDirection('recent'), 'desc');
  assert.equal(getDefaultSortDirection('added'), 'desc');
  assert.equal(getDefaultSortDirection('progress'), 'desc');
  assert.equal(resolveSortDirection('title', undefined), 'asc');
  assert.equal(resolveSortDirection('title', 'desc'), 'desc');
  assert.equal(getNextSortDirection('asc'), 'desc');
  assert.equal(getNextSortDirection('desc'), 'asc');
});

test('sortBooks orders by recent, added, title, and progress in both directions', () => {
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'recent').map((b) => b.id),
    [1, 3, 2]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'recent', 'asc').map((b) => b.id),
    [2, 3, 1]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'added').map((b) => b.id),
    [2, 3, 1]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'title').map((b) => b.id),
    [2, 3, 1]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'title', 'desc').map((b) => b.id),
    [1, 3, 2]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'progress').map((b) => b.id),
    [2, 1, 3]
  );
  assert.deepEqual(
    sortBooks(SAMPLE_BOOKS, 'progress', 'asc').map((b) => b.id),
    [3, 1, 2]
  );
});

test('filterAndSortBooks filters by type, search query, and tags cleanly', () => {
  assert.deepEqual(
    filterAndSortBooks(SAMPLE_BOOKS, { typeFilter: 'docx', sortBy: 'title' }).map((b) => b.id),
    [2]
  );
  assert.deepEqual(
    filterAndSortBooks(SAMPLE_BOOKS, { typeFilter: 'reading', sortBy: 'progress' }).map((b) => b.id),
    [2, 1]
  );
  assert.deepEqual(
    filterAndSortBooks(SAMPLE_BOOKS, { query: 'math', sortBy: 'title' }).map((b) => b.id),
    [3, 1]
  );
  assert.deepEqual(
    filterAndSortBooks(SAMPLE_BOOKS, { query: 'calc', sortBy: 'recent' }).map((b) => b.id),
    [2]
  );
});

test('sortBooks uses natural numeric ordering for titles and never mutates input', () => {
  const chapters = [
    makeBook({ id: 10, title: 'Chapter 10' }),
    makeBook({ id: 2, title: 'Chapter 2' }),
    makeBook({ id: 1, title: 'Chapter 1' }),
  ];
  const sorted = sortBooks(chapters, 'title', 'asc');
  assert.deepEqual(
    sorted.map((b) => b.title),
    ['Chapter 1', 'Chapter 2', 'Chapter 10']
  );
  assert.equal(chapters[0].id, 10);
});
