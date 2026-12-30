import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { exportHtmlToDocxBytes } from './docsExport';

test('exportHtmlToDocxBytes creates valid OOXML zip archive with RTL, headings, formatting, and XML escaping', () => {
  const bytes = exportHtmlToDocxBytes({
    title: 'סיכום מתמטיקה',
    html: '<h1>כותרת ראשית</h1><p>טקסט <strong>מודגש</strong> עם <em>נטוי</em> ו-a &amp; b</p><ul><li>פריט ראשון</li></ul>',
    isRtl: true,
  });
  assert.ok(bytes.byteLength > 200, 'Expected non-empty DOCX zip bytes');
  const entries = unzipSync(bytes);
  assert.ok(entries['[Content_Types].xml'], 'Missing [Content_Types].xml');
  assert.ok(entries['_rels/.rels'], 'Missing _rels/.rels');
  assert.ok(entries['word/document.xml'], 'Missing word/document.xml');
  assert.ok(entries['word/styles.xml'], 'Missing word/styles.xml');
  assert.ok(entries['word/_rels/document.xml.rels'], 'Missing word/_rels/document.xml.rels');

  const docXml = strFromU8(entries['word/document.xml']);
  assert.match(docXml, /<w:bidi\/>/);
  assert.match(docXml, /Heading1/);
  assert.match(docXml, /<w:b\/>/);
  assert.match(docXml, /<w:i\/>/);
  assert.match(docXml, /כותרת ראשית/);
  assert.match(docXml, /a &amp; b/);
  assert.match(docXml, /• /);
});

test('exportHtmlToDocxBytes emits LTR document when isRtl is false', () => {
  const bytes = exportHtmlToDocxBytes({
    title: 'Notes',
    html: '<h2>Chapter 1</h2><p>Hello world</p>',
    isRtl: false,
  });
  const entries = unzipSync(bytes);
  const docXml = strFromU8(entries['word/document.xml']);
  assert.doesNotMatch(docXml, /<w:bidi\/>/);
  assert.match(docXml, /Heading2/);
  assert.match(docXml, /Hello world/);
});
