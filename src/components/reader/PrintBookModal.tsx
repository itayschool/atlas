import React, { useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { CheckCircle2, Download, Loader2, Printer } from 'lucide-react';
import { formatPageRangeSummary, parsePageRange } from '../../services/bookPrint';
import {
  buildPdfFilename,
  buildPdfFromImages,
  canSharePdfFile,
  extractPdfPagesLossless,
  isMobilePrintSpoolerBrowser,
  printPdfBlobInIframe,
  triggerBlobDownload,
  type PdfImagePageInput,
} from '../../services/pdfExtract';
import { ModalDialog } from '../common/ModalDialog';

interface PrintBookModalProps {
  open: boolean;
  onClose: () => void;
  pdf: PDFDocumentProxy | null;
  bookTitle: string;
  currentPage: number;
  totalPages: number;
  isHe: boolean;
}

type PrintScope = 'current' | 'range' | 'all';

interface GeneratedPdfResult {
  key: string;
  blob: Blob;
  file: File;
  filename: string;
  pageCount: number;
  method: 'lossless' | 'raster';
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas encoding failed'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      'image/jpeg',
      quality
    );
  });
}

function getErrorName(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  return String((err as { name?: string }).name ?? '');
}

export const PrintBookModal: React.FC<PrintBookModalProps> = ({
  open,
  onClose,
  pdf,
  bookTitle,
  currentPage,
  totalPages,
  isHe,
}) => {
  const [scope, setScope] = useState<PrintScope>('range');
  const [rangeInput, setRangeInput] = useState(`${currentPage}`);
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildMode, setBuildMode] = useState<'lossless' | 'raster' | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState('');
  const [statusInfo, setStatusInfo] = useState<{
    messageHe: React.ReactNode;
    messageEn: React.ReactNode;
  } | null>(null);
  const [generatedPdf, setGeneratedPdf] = useState<GeneratedPdfResult | null>(null);

  const isMobile = useMemo(() => isMobilePrintSpoolerBrowser(), []);

  React.useEffect(() => {
    if (open) {
      setErrorMsg('');
      setStatusInfo(null);
      setBuildMode(null);
      setGeneratedPdf(null);
      setProgress({ done: 0, total: 0 });
      setRangeInput(
        currentPage < totalPages ? `${currentPage}-${Math.min(totalPages, currentPage + 2)}` : `${currentPage}`
      );
    } else {
      setGeneratedPdf(null);
      setStatusInfo(null);
      setErrorMsg('');
    }
  }, [open, currentPage, totalPages]);

  const parsedRange = useMemo(() => {
    if (scope === 'current') return { pages: [Math.max(1, Math.min(totalPages, currentPage))] };
    if (scope === 'all') return { pages: Array.from({ length: totalPages }, (_, i) => i + 1) };
    return parsePageRange(rangeInput, totalPages);
  }, [scope, rangeInput, currentPage, totalPages]);

  const rangeKey = useMemo(
    () => `${bookTitle}::${scope}::${parsedRange.pages.join(',')}`,
    [bookTitle, scope, parsedRange.pages]
  );

  const cachedPdf = generatedPdf && generatedPdf.key === rangeKey ? generatedPdf : null;

  const clearFeedback = () => {
    setErrorMsg('');
    setStatusInfo(null);
  };

  const generatePdf = async (): Promise<GeneratedPdfResult | null> => {
    if (!pdf) {
      setErrorMsg(isHe ? 'המסמך עדיין נטען.' : 'Document is still loading.');
      return null;
    }
    if (parsedRange.error || parsedRange.pages.length === 0) {
      setErrorMsg(parsedRange.error || (isHe ? 'טווח עמודים לא תקין' : 'Invalid page range'));
      return null;
    }
    if (cachedPdf) {
      return cachedPdf;
    }

    const pages = parsedRange.pages;
    const filename = buildPdfFilename(bookTitle, pages);

    setErrorMsg('');
    setStatusInfo(null);
    setIsBuilding(true);
    setProgress({ done: 0, total: pages.length });

    try {
      let outBytes: Uint8Array | null = null;
      let method: 'lossless' | 'raster' = 'lossless';

      // Preferred path: lossless vector extraction directly from the PDF bytes
      // (preserves fonts, crispness, and exact page dimensions; instant even for long ranges).
      setBuildMode('lossless');
      try {
        const rawSource = await pdf.getData();
        const sourceCopy = new Uint8Array(rawSource);
        outBytes = await extractPdfPagesLossless(sourceCopy, pages);
      } catch {
        outBytes = null;
      }

      // Fallback path: render each page cleanly on canvas and place each image
      // on its own native PDF page (no app UI, no browser nav bars, no cropping).
      if (!outBytes) {
        method = 'raster';
        setBuildMode('raster');
        const imagePages: PdfImagePageInput[] = [];
        for (let i = 0; i < pages.length; i++) {
          const pageNum = pages[i];
          const page = await pdf.getPage(pageNum);
          try {
            const baseViewport = page.getViewport({ scale: 1 });
            const maxSide = 2400;
            const scale = Math.min(2, maxSide / Math.max(1, baseViewport.width, baseViewport.height));
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { alpha: false });
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvas, canvasContext: ctx, viewport }).promise;
              const jpgBytes = await canvasToJpegBytes(canvas, 0.92);
              imagePages.push({
                bytes: jpgBytes,
                mimeType: 'image/jpeg',
                widthPt: baseViewport.width,
                heightPt: baseViewport.height,
              });
            }
            canvas.width = 0;
            canvas.height = 0;
          } finally {
            page.cleanup();
          }
          setProgress({ done: i + 1, total: pages.length });
        }
        outBytes = await buildPdfFromImages(imagePages);
      } else {
        setProgress({ done: pages.length, total: pages.length });
      }

      const safeBytes = new Uint8Array(outBytes);
      const blob = new Blob([safeBytes], { type: 'application/pdf' });
      const file = new File([blob], filename, { type: 'application/pdf' });
      const result: GeneratedPdfResult = {
        key: rangeKey,
        blob,
        file,
        filename,
        pageCount: pages.length,
        method,
      };
      setGeneratedPdf(result);
      return result;
    } catch {
      setErrorMsg(
        isHe
          ? 'אירעה שגיאה ביצירת קובץ ה-PDF. נסה טווח קטן יותר.'
          : 'Failed to create the PDF file. Try a smaller page range.'
      );
      return null;
    } finally {
      setIsBuilding(false);
      setBuildMode(null);
    }
  };

  const shareInMemoryPdf = (result: GeneratedPdfResult): void => {
    navigator
      .share({
        files: [result.file],
        title: result.filename,
      })
      .then(() => {
        setStatusInfo({
          messageHe: `קובץ ה-PDF (${result.pageCount} עמודים) נשלח לתפריט ההדפסה / השיתוף מבלי להישמר במכשיר.`,
          messageEn: `Sent the ${result.pageCount}-page PDF directly to Print / Share without saving it to storage.`,
        });
      })
      .catch((err) => {
        const name = getErrorName(err);
        if (name === 'AbortError') return;
        // Transient user gesture expired after building a large PDF: keep it in memory
        // so the very next tap launches Share / Print synchronously inside the click gesture.
        if (name === 'NotAllowedError') {
          setStatusInfo({
            messageHe: `ה-PDF מוכן בזיכרון (${result.pageCount} עמודים). הקש שוב על "הדפסה" כדי לשלוח אותו מיידית למדפסת.`,
            messageEn: `PDF ready in memory (${result.pageCount} pages). Tap Print again to send it straight to the printer.`,
          });
          return;
        }
        setErrorMsg(
          isHe
            ? 'הדפדפן לא אפשר שליחה ישירה להדפסה. ניתן לשמור את ה-PDF בלחיצה על "שמירת PDF".'
            : 'This browser blocked direct sharing to Print. Use Save PDF if you need to open it manually.'
        );
      });
  };

  const handlePrintNow = () => {
    clearFeedback();

    // Keep mobile navigator.share synchronous when the PDF is already cached in memory
    // so the browser preserves transient user activation.
    if (cachedPdf && isMobile && canSharePdfFile(cachedPdf.file)) {
      shareInMemoryPdf(cachedPdf);
      return;
    }

    void (async () => {
      const result = await generatePdf();
      if (!result) return;

      // Desktop: print the real standalone PDF directly via a same-origin hidden iframe
      // (zero file saved to Downloads, exact multi-page PDF sent to the OS print dialog).
      if (!isMobile) {
        const outcome = await printPdfBlobInIframe(result.blob);
        if (outcome === 'printed') {
          setStatusInfo({
            messageHe: `חלון ההדפסה נפתח עם קובץ PDF בן ${result.pageCount} עמודים (ללא שמירה באחסון).`,
            messageEn: `Print dialog opened with the ${result.pageCount}-page PDF (nothing saved to storage).`,
          });
          return;
        }
      }

      // Mobile (Android / Samsung Internet / iOS Safari): hand the in-memory PDF directly
      // to the system Print / Share sheet without dumping a file into Downloads.
      if (canSharePdfFile(result.file)) {
        shareInMemoryPdf(result);
        return;
      }

      // Neither PDF iframe print nor file sharing is supported in this browser.
      // Never auto-download or fall back to window.print() on the live app UI.
      setStatusInfo({
        messageHe: `ה-PDF מוכן בזיכרון (${result.pageCount} עמודים). דפדפן זה לא תומך בהדפסה ישירה של קובץ PDF — לחץ על "שמירת PDF" כדי לפתוח ולהדפיס.`,
        messageEn: `PDF ready (${result.pageCount} pages). This browser does not support direct PDF printing — tap Save PDF to open and print it.`,
      });
    })();
  };

  const handleSavePdf = async () => {
    const result = await generatePdf();
    if (!result) return;
    triggerBlobDownload(result.blob, result.filename);
    setStatusInfo({
      messageHe: (
        <>
          נשמר קובץ PDF נקי עם {result.pageCount} עמודים נפרדים:{' '}
          <bdi className="font-mono-num font-semibold" dir="ltr">
            {result.filename}
          </bdi>
          .
        </>
      ),
      messageEn: (
        <>
          Saved a clean {result.pageCount}-page PDF:{' '}
          <bdi className="font-mono-num font-semibold" dir="ltr">
            {result.filename}
          </bdi>
          .
        </>
      ),
    });
  };

  const countLabel =
    parsedRange.pages.length > 0
      ? isHe
        ? `${parsedRange.pages.length} עמודים נפרדים ב-PDF`
        : `${parsedRange.pages.length} separate PDF page${parsedRange.pages.length === 1 ? '' : 's'}`
      : '';

  const actionsDisabled = isBuilding || Boolean(parsedRange.error) || parsedRange.pages.length === 0;
  const printButtonLabel = cachedPdf && isMobile && canSharePdfFile(cachedPdf.file)
    ? isHe
      ? 'שלח להדפסה'
      : 'Print Now'
    : isHe
      ? 'הדפסה'
      : 'Print';

  return (
    <ModalDialog
      open={open}
      onClose={() => !isBuilding && onClose()}
      title={isHe ? 'הדפסת טווח עמודים' : 'Print Page Range'}
    >
      <div className="space-y-4 text-sm" data-testid="print-book-modal">
        <div className="space-y-1">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <bdi>{bookTitle}</bdi> · {isHe ? `${totalPages} עמודים` : `${totalPages} pages`}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {isHe
              ? 'בונה PDF נקי בזיכרון (עמוד נפרד לכל דף, ללא סרגלי ניווט) ושולח אותו מיידית להדפסה ללא שמירה במכשיר.'
              : 'Builds a clean multi-page PDF in memory (no nav bars or cropping) and sends it straight to Print without saving it.'}
          </p>
        </div>

        <div className="space-y-2">
          {(
            [
              { id: 'current', label: isHe ? `עמוד נוכחי (${currentPage})` : `Current page (${currentPage})` },
              { id: 'range', label: isHe ? 'טווח עמודים מותאם (לדוגמה: 1-3)' : 'Custom page range (e.g. 1-3)' },
              { id: 'all', label: isHe ? `כל העמודים (${totalPages})` : `All pages (${totalPages})` },
            ] as const
          ).map((opt) => (
            <label
              key={opt.id}
              className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors"
              style={{
                borderColor: scope === opt.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                backgroundColor: scope === opt.id ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <input
                type="radio"
                name="atlas-print-scope"
                checked={scope === opt.id}
                onChange={() => {
                  setScope(opt.id);
                  clearFeedback();
                }}
                disabled={isBuilding}
                className="accent-[var(--accent-primary)]"
              />
              <span className="font-medium text-xs sm:text-sm">{opt.label}</span>
            </label>
          ))}
        </div>

        {scope === 'range' && (
          <div className="space-y-1.5">
            <input
              type="text"
              dir="ltr"
              value={rangeInput}
              disabled={isBuilding}
              onChange={(e) => {
                setRangeInput(e.target.value);
                clearFeedback();
              }}
              placeholder={isHe ? 'לדוגמה: 1-3 או 1, 5-7' : 'e.g. 1-3 or 1, 5-7'}
              data-testid="print-range-input"
              className="glass-input w-full px-3.5 py-2.5 text-sm font-mono-num"
            />
            {countLabel && !parsedRange.error && (
              <p className="text-xs font-medium" style={{ color: 'var(--accent-primary)' }}>
                {countLabel} (<bdi dir="ltr">{formatPageRangeSummary(parsedRange.pages)}</bdi>)
              </p>
            )}
          </div>
        )}

        {(errorMsg || (scope === 'range' && parsedRange.error && rangeInput.trim().length > 0)) && (
          <p className="text-xs text-red-500 font-medium">
            {errorMsg || parsedRange.error}
          </p>
        )}

        {statusInfo && !errorMsg && (
          <div
            className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed bg-emerald-500/15 border-emerald-400/45"
            data-testid="print-status-msg"
            style={{ color: 'var(--text-primary)' }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span className="break-words">{isHe ? statusInfo.messageHe : statusInfo.messageEn}</span>
          </div>
        )}

        {isBuilding && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {buildMode === 'lossless'
                  ? isHe
                    ? `מכין ${progress.total} עמודים להדפסה...`
                    : `Preparing ${progress.total} pages for print...`
                  : isHe
                    ? `מכין עמוד ${progress.done} מתוך ${progress.total}...`
                    : `Building page ${progress.done} of ${progress.total}...`}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--fill-tertiary)]">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${
                    buildMode === 'lossless'
                      ? 65
                      : progress.total > 0
                        ? Math.round((progress.done / progress.total) * 100)
                        : 0
                  }%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isBuilding}
            onClick={onClose}
            className="glass-tile rounded-full px-4 h-10 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-40"
          >
            {isHe ? 'סגירה' : 'Close'}
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={() => void handleSavePdf()}
            data-testid="print-download-pdf"
            className="glass-tile rounded-full px-4 h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>{isHe ? 'שמירת PDF' : 'Save PDF'}</span>
          </button>

          <button
            type="button"
            disabled={actionsDisabled}
            onClick={handlePrintNow}
            data-testid="print-range-confirm"
            className="glass-tile-primary rounded-full px-5 h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-4 h-4" />
            <span>{printButtonLabel}</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
