import { PDFDocument } from 'pdf-lib';
import { formatPageRangeSummary } from './bookPrint';

export interface PdfImagePageInput {
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png';
  widthPt: number;
  heightPt: number;
}

export function buildPdfFilename(bookTitle: string, pages: number[]): string {
  const safeBase = (bookTitle || 'document')
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'document';
  const summary = formatPageRangeSummary(pages).replace(/\s+/g, '');
  const suffix = summary ? ` (p.${summary})` : '';
  return `${safeBase}${suffix}.pdf`;
}

/**
 * Losslessly extracts the selected 1-based page numbers from source PDF bytes
 * into a genuine standalone multi-page PDF (preserving vectors, fonts, and exact sizes).
 */
export async function extractPdfPagesLossless(
  sourceBytes: Uint8Array,
  pageNumbers: number[]
): Promise<Uint8Array> {
  if (!pageNumbers.length) {
    throw new Error('No pages selected for extraction.');
  }

  const srcDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const total = srcDoc.getPageCount();
  const validIndices = pageNumbers
    .map((p) => Math.floor(p) - 1)
    .filter((idx) => idx >= 0 && idx < total);

  if (!validIndices.length) {
    throw new Error('Selected pages are out of bounds for this PDF.');
  }

  const outDoc = await PDFDocument.create();
  const copiedPages = await outDoc.copyPages(srcDoc, validIndices);
  for (const page of copiedPages) {
    outDoc.addPage(page);
  }
  return await outDoc.save();
}

/**
 * Fallback builder: embeds each rendered page image as its own native PDF page
 * matching the original page point dimensions (no cropping, no UI chrome).
 */
export async function buildPdfFromImages(pages: PdfImagePageInput[]): Promise<Uint8Array> {
  if (!pages.length) {
    throw new Error('No rendered pages provided.');
  }

  const outDoc = await PDFDocument.create();
  for (const item of pages) {
    const embedded =
      item.mimeType === 'image/png'
        ? await outDoc.embedPng(item.bytes)
        : await outDoc.embedJpg(item.bytes);
    const widthPt = Math.max(1, item.widthPt || embedded.width);
    const heightPt = Math.max(1, item.heightPt || embedded.height);
    const page = outDoc.addPage([widthPt, heightPt]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: widthPt,
      height: heightPt,
    });
  }
  return await outDoc.save();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function isMobilePrintSpoolerBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|SamsungBrowser|iPhone|iPad|iPod|Mobile/i.test(ua);
}

export function canSharePdfFile(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare === 'function') {
    try {
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }
  return isMobilePrintSpoolerBrowser();
}

/**
 * Prints a real PDF Blob via a same-origin hidden iframe on desktop browsers
 * (so the browser's native PDF engine prints the exact pages, never the app HTML).
 * Returns 'fallback' on mobile browsers where iframe PDF printing is unreliable.
 */
export async function printPdfBlobInIframe(blob: Blob): Promise<'printed' | 'fallback'> {
  if (isMobilePrintSpoolerBrowser()) {
    return 'fallback';
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let settled = false;
    const cleanupLater = () => {
      window.setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60_000);
    };

    const failTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      iframe.remove();
      URL.revokeObjectURL(url);
      resolve('fallback');
    }, 3500);

    iframe.onload = () => {
      if (settled) return;
      window.clearTimeout(failTimer);
      settled = true;
      window.setTimeout(() => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            iframe.remove();
            URL.revokeObjectURL(url);
            resolve('fallback');
            return;
          }
          win.focus();
          win.print();
          cleanupLater();
          resolve('printed');
        } catch {
          iframe.remove();
          URL.revokeObjectURL(url);
          resolve('fallback');
        }
      }, 150);
    };

    iframe.onerror = () => {
      if (settled) return;
      window.clearTimeout(failTimer);
      settled = true;
      iframe.remove();
      URL.revokeObjectURL(url);
      resolve('fallback');
    };

    iframe.src = url;
    document.body.appendChild(iframe);
  });
}
