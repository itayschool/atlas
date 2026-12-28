import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOC_TEMPLATES,
  buildCalloutHtml,
  buildChecklistItemHtml,
  buildExportHtmlDocument,
  buildTableHtml,
  computeDocStats,
  countTextOccurrences,
} from './docsTemplates';

test('computeDocStats calculates words, chars, paragraphs, and reading time accurately', () => {
  assert.deepEqual(computeDocStats('   '), {
    words: 0,
    chars: 0,
    paragraphs: 0,
    readingMinutes: 0,
  });

  const stats = computeDocStats('שלום עולם\n\nפסקה שנייה עם ארבע מילים');
  assert.equal(stats.words, 7);
  assert.equal(stats.paragraphs, 2);
  assert.equal(stats.readingMinutes, 1);
  assert.ok(stats.chars > 20);
});

test('buildTableHtml, buildCalloutHtml, and buildChecklistItemHtml generate clean safe markup', () => {
  const table = buildTableHtml(3, 2);
  assert.match(table, /<table>/);
  assert.equal((table.match(/<th>/g) || []).length, 2);
  assert.equal((table.match(/<tr>/g) || []).length, 3);

  const callout = buildCalloutHtml('warning', '<script>alert(1)</script>');
  assert.ok(!callout.includes('<script>'));
  assert.ok(callout.includes('&lt;script&gt;'));

  const check = buildChecklistItemHtml('Finish homework');
  assert.match(check, /type="checkbox"/);
  assert.match(check, /Finish homework/);
});

test('countTextOccurrences handles special regex chars and case-insensitive matches', () => {
  assert.equal(countTextOccurrences('Atlas (v2) and atlas (V2)', '(v2)'), 2);
  assert.equal(countTextOccurrences('Hello world', ''), 0);
});

test('DOC_TEMPLATES and buildExportHtmlDocument include bilingual rich starters', () => {
  assert.ok(DOC_TEMPLATES.length >= 5);
  const html = buildExportHtmlDocument('My <Doc>', '<h1>Hello</h1>', 'rtl');
  assert.match(html, /dir="rtl"/);
  assert.ok(!html.includes('<Doc>'));
  assert.ok(html.includes('My &lt;Doc&gt;'));
});
