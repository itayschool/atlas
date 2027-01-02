import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  buildPdfFilename,
  buildPdfFromImages,
  extractPdfPagesLossless,
} from './pdfExtract';

// 1x1 valid white PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';

test('extractPdfPagesLossless creates an exact multi-page PDF with matching dimensions', async () => {
  const src = await PDFDocument.create();
  src.addPage([595, 842]);
  src.addPage([612, 792]);
  src.addPage([500, 700]);
  src.addPage([595, 842]);
  src.addPage([400, 600]);
  const srcBytes = await src.save();

  const outBytes = await extractPdfPagesLossless(srcBytes, [1, 2, 3]);
  const out = await PDFDocument.load(outBytes);

  assert.equal(out.getPageCount(), 3);
  assert.deepEqual(
    out.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]),
    [
      [595, 842],
      [612, 792],
      [500, 700],
    ]
  );
});

test('buildPdfFromImages puts every image on its own native PDF page', async () => {
  const pngBytes = new Uint8Array(Buffer.from(TINY_PNG_BASE64, 'base64'));
  const outBytes = await buildPdfFromImages([
    { bytes: pngBytes, mimeType: 'image/png', widthPt: 595, heightPt: 842 },
    { bytes: pngBytes, mimeType: 'image/png', widthPt: 612, heightPt: 792 },
  ]);
  const out = await PDFDocument.load(outBytes);
  assert.equal(out.getPageCount(), 2);
  assert.equal(Math.round(out.getPage(0).getWidth()), 595);
  assert.equal(Math.round(out.getPage(1).getHeight()), 792);
});

test('buildPdfFilename sanitizes illegal characters and summarizes page range', () => {
  assert.equal(
    buildPdfFilename('Math: Book / Part 1?', [1, 2, 3]),
    'Math Book Part 1 (p.1-3).pdf'
  );
  assert.equal(buildPdfFilename('', [5, 7, 8]), 'document (p.5,7-8).pdf');
});
