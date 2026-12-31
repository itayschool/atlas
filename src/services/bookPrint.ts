/**
 * Parses human-friendly PDF page ranges like "123-133", "5", or "1-3, 7, 10-12"
 * into a sorted, deduplicated list of valid 1-based page numbers.
 */
export interface ParsedPageRange {
  pages: number[];
  error?: string;
}

export function parsePageRange(input: string, totalPages: number): ParsedPageRange {
  const maxPage = Math.max(1, Math.floor(totalPages || 1));
  const raw = input.trim();
  if (!raw) {
    return { pages: [], error: 'Enter at least one page number or range (e.g. 1-5).' };
  }

  const normalized = raw.replace(/[–—−]/g, '-');
  const tokens = normalized.split(/[,\s;]+/).filter(Boolean);
  const selected = new Set<number>();

  for (const token of tokens) {
    if (token.includes('-')) {
      const parts = token.split('-');
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return { pages: [], error: `Invalid range "${token}". Use start-end (e.g. 12-18).` };
      }
      const start = Number(parts[0]);
      const end = Number(parts[1]);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1) {
        return { pages: [], error: `Invalid page numbers in "${token}".` };
      }
      if (start > maxPage || end > maxPage) {
        return { pages: [], error: `Page numbers must be between 1 and ${maxPage}.` };
      }
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p++) {
        selected.add(p);
      }
    } else {
      const page = Number(token);
      if (!Number.isInteger(page) || page < 1 || page > maxPage) {
        return { pages: [], error: `Page "${token}" must be between 1 and ${maxPage}.` };
      }
      selected.add(page);
    }
  }

  const pages = Array.from(selected).sort((a, b) => a - b);
  if (pages.length === 0) {
    return { pages: [], error: 'No pages matched your range.' };
  }
  return { pages };
}

export function formatPageRangeSummary(pages: number[]): string {
  if (pages.length === 0) return '';
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = sorted[i];
    prev = sorted[i];
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts.join(', ');
}
