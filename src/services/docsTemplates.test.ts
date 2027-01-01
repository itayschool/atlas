import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOC_TEMPLATES,
  buildCalloutHtml,
  buildChecklistItemHtml,
  buildCodeBlockHtml,
  buildExportHtmlDocument,
  buildFootnoteMarkerHtml,
  buildFootnoteNoteHtml,
  buildPageBreakHtml,
  buildTableHtml,
  computeDocStats,
  computeNextFootnoteNumber,
  countTextOccurrences,
  transformTextCase,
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

  const plainTable = buildTableHtml(4, 3, { includeHeader: false });
  assert.equal((plainTable.match(/<th>/g) || []).length, 0);
  assert.equal((plainTable.match(/<tr>/g) || []).length, 4);
  assert.equal((plainTable.match(/<td>/g) || []).length, 12);

  const callout = buildCalloutHtml('warning', '<script>alert(1)</script>');
  assert.ok(!callout.includes('<script>'));
  assert.ok(callout.includes('&lt;script&gt;'));

  const check = buildChecklistItemHtml('Finish homework');
  assert.match(check, /type="checkbox"/);
  assert.match(check, /Finish homework/);
});

test('new Google Docs helpers handle footnotes, casing, code blocks, and page breaks safely', () => {
  assert.equal(computeNextFootnoteNumber('<p>no notes</p>'), 1);
  const withFn = `<p>A${buildFootnoteMarkerHtml(1)} B${buildFootnoteMarkerHtml(3)}</p>`;
  assert.equal(computeNextFootnoteNumber(withFn), 4);
  const note = buildFootnoteNoteHtml(2, '<b>Ref</b>');
  assert.ok(note.includes('&lt;b&gt;Ref&lt;/b&gt;'));

  assert.equal(transformTextCase('hello WORLD', 'upper'), 'HELLO WORLD');
  assert.equal(transformTextCase('hello WORLD', 'lower'), 'hello world');
  assert.equal(transformTextCase('hello WORLD from atlas', 'title'), 'Hello World From Atlas');

  assert.match(buildCodeBlockHtml('<div/>'), /&lt;div\/&gt;/);
  assert.match(buildPageBreakHtml(), /docs-page-break/);
});

test('countTextOccurrences handles special regex chars and case-insensitive matches', () => {
  assert.equal(countTextOccurrences('Atlas (v2) and atlas (V2)', '(v2)'), 2);
  assert.equal(countTextOccurrences('Hello world', ''), 0);
});

test('DOC_TEMPLATES and buildExportHtmlDocument include bilingual rich starters and optional header/footer', () => {
  assert.ok(DOC_TEMPLATES.length >= 5);
  const html = buildExportHtmlDocument('My <Doc>', '<h1>Hello</h1>', 'rtl', {
    headerText: 'Study <Notes>',
    footerText: 'Page 1',
    lineHeight: 1.5,
  });
  assert.match(html, /dir="rtl"/);
  assert.ok(!html.includes('<Doc>'));
  assert.ok(html.includes('My &lt;Doc&gt;'));
  assert.ok(html.includes('Study &lt;Notes&gt;'));
  assert.ok(html.includes('Page 1'));
  assert.match(html, /line-height:\s*1\.5/);
});
