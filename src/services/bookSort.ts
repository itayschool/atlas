import type { BookMeta, SortBy, SortDirection } from '../types/library';

export type BookTypeFilter = 'all' | 'reading' | 'pdf' | 'docx';

/**
 * Natural default direction per sort criterion:
 * titles read A→Z ('asc'), while recency, date added, and progress show highest first ('desc').
 */
export function getDefaultSortDirection(sortBy: SortBy): SortDirection {
  return sortBy === 'title' ? 'asc' : 'desc';
}

export function resolveSortDirection(
  sortBy: SortBy,
  sortDir?: SortDirection
): SortDirection {
  if (sortDir === 'asc' || sortDir === 'desc') {
    return sortDir;
  }
  return getDefaultSortDirection(sortBy);
}

export function getNextSortDirection(current: SortDirection): SortDirection {
  return current === 'asc' ? 'desc' : 'asc';
}

function getBookProgressRatio(book: BookMeta): number {
  if (!book.pageCount || book.pageCount <= 0) return 0;
  return Math.max(0, Math.min(1, book.progressPage / book.pageCount));
}

function getBookDisplayTitle(book: BookMeta): string {
  return book.displayName || book.title || '';
}

/**
 * Returns a new deterministically sorted copy of `books` honoring `sortBy` and `sortDir`.
 */
export function sortBooks(
  books: BookMeta[],
  sortBy: SortBy,
  sortDir?: SortDirection
): BookMeta[] {
  const direction = resolveSortDirection(sortBy, sortDir);
  const sign = direction === 'asc' ? 1 : -1;

  return [...books].sort((a, b) => {
    let diff = 0;
    switch (sortBy) {
      case 'title':
        diff = getBookDisplayTitle(a).localeCompare(getBookDisplayTitle(b), undefined, {
          numeric: true,
          sensitivity: 'base',
        });
        break;
      case 'added':
        diff = (a.addedAtMs || 0) - (b.addedAtMs || 0);
        break;
      case 'progress':
        diff = getBookProgressRatio(a) - getBookProgressRatio(b);
        break;
      case 'recent':
      default:
        diff = (a.lastOpenedAtMs || a.addedAtMs || 0) - (b.lastOpenedAtMs || b.addedAtMs || 0);
        break;
    }

    if (diff !== 0) return diff * sign;

    // Stable tie-breaker by title ascending
    return getBookDisplayTitle(a).localeCompare(getBookDisplayTitle(b), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

/**
 * Applies type filter, case-insensitive text search, and deterministic sorting.
 */
export function filterAndSortBooks(
  books: BookMeta[],
  options: {
    query?: string;
    typeFilter?: BookTypeFilter;
    sortBy: SortBy;
    sortDir?: SortDirection;
  }
): BookMeta[] {
  const { query = '', typeFilter = 'all', sortBy, sortDir } = options;
  let list = books;

  if (typeFilter === 'reading') {
    list = list.filter(
      (b) => b.progressPage > 1 && (b.pageCount === 0 || b.progressPage < b.pageCount)
    );
  } else if (typeFilter === 'pdf') {
    list = list.filter((b) => b.contentType === 'pdf');
  } else if (typeFilter === 'docx') {
    list = list.filter((b) => b.contentType === 'docx');
  }

  const q = query.trim().toLowerCase();
  if (q) {
    list = list.filter((b) => {
      const title = getBookDisplayTitle(b).toLowerCase();
      const shelf = (b.shelf || '').toLowerCase();
      const tags = (b.tags || []).join(' ').toLowerCase();
      return title.includes(q) || shelf.includes(q) || tags.includes(q);
    });
  }

  return sortBooks(list, sortBy, sortDir);
}
