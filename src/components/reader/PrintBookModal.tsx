import React, { useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Loader2, Printer } from 'lucide-react';
import { formatPageRangeSummary, parsePageRange } from '../../services/bookPrint';
import { printHtmlInRoot } from '../../services/printRoot';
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

function escapeAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState('');

  React.useEffect(() => {
    if (open) {
      setErrorMsg('');
      setProgress({ done: 0, total: 0 });
      setRangeInput(
        currentPage < totalPages ? `${currentPage}-${Math.min(totalPages, currentPage + 2)}` : `${currentPage}`
      );
    }
  }, [open, currentPage, totalPages]);

  const parsedRange = useMemo(() => {
    if (scope === 'current') return { pages: [Math.max(1, Math.min(totalPages, currentPage))] };
    if (scope === 'all') return { pages: Array.from({ length: totalPages }, (_, i) => i + 1) };
    return parsePageRange(rangeInput, totalPages);
  }, [scope, rangeInput, currentPage, totalPages]);

  const handlePrint = async () => {
    if (!pdf) {
      setErrorMsg(isHe ? 'המסמך עדיין נטען.' : 'Document is still loading.');
      return;
    }
    if (parsedRange.error || parsedRange.pages.length === 0) {
      setErrorMsg(parsedRange.error || (isHe ? 'טווח עמודים לא תקין' : 'Invalid page range'));
      return;
    }

    setErrorMsg('');
    setIsRendering(true);
    setProgress({ done: 0, total: parsedRange.pages.length });

    try {
      const chunks: string[] = [];
      for (let i = 0; i < parsedRange.pages.length; i++) {
        const pageNum = parsedRange.pages[i];
        const page = await pdf.getPage(pageNum);
        try {
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(viewport.width));
          canvas.height = Math.max(1, Math.round(viewport.height));
          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvas, canvasContext: ctx, viewport }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            chunks.push(
              `<div class="atlas-print-page"><img src="${dataUrl}" alt="${escapeAttr(`${bookTitle} - p.${pageNum}`)}" /></div>`
            );
          }
          canvas.width = 0;
          canvas.height = 0;
        } finally {
          page.cleanup();
        }
        setProgress({ done: i + 1, total: parsedRange.pages.length });
      }

      onClose();
      printHtmlInRoot(chunks.join('\n'), {
        title: `${bookTitle} (${formatPageRangeSummary(parsedRange.pages)})`,
        dir: 'ltr',
      });
    } catch {
      setErrorMsg(isHe ? 'אירעה שגיאה בהכנת העמודים להדפסה.' : 'Failed to prepare pages for printing.');
    } finally {
      setIsRendering(false);
    }
  };

  const countLabel =
    parsedRange.pages.length > 0
      ? isHe
        ? `${parsedRange.pages.length} עמודים להדפסה`
        : `${parsedRange.pages.length} page${parsedRange.pages.length === 1 ? '' : 's'} selected`
      : '';

  return (
    <ModalDialog
      open={open}
      onClose={() => !isRendering && onClose()}
      title={isHe ? 'הדפסת ספר / טווח עמודים' : 'Print Book / Page Range'}
    >
      <div className="space-y-4 text-sm" data-testid="print-book-modal">
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {bookTitle} · {isHe ? `${totalPages} עמודים` : `${totalPages} pages`}
        </div>

        <div className="space-y-2">
          {(
            [
              { id: 'current', label: isHe ? `עמוד נוכחי (${currentPage})` : `Current page (${currentPage})` },
              { id: 'range', label: isHe ? 'טווח עמודים מותאם (לדוגמה: 12-18)' : 'Custom page range (e.g. 12-18)' },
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
                  setErrorMsg('');
                }}
                disabled={isRendering}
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
              disabled={isRendering}
              onChange={(e) => {
                setRangeInput(e.target.value);
                setErrorMsg('');
              }}
              placeholder={isHe ? 'לדוגמה: 123-133 או 1, 5-7' : 'e.g. 123-133 or 1, 5-7'}
              data-testid="print-range-input"
              className="glass-input w-full px-3.5 py-2.5 text-sm font-mono-num"
            />
            {countLabel && !parsedRange.error && (
              <p className="text-xs font-medium" style={{ color: 'var(--accent-primary)' }}>
                {countLabel} ({formatPageRangeSummary(parsedRange.pages)})
              </p>
            )}
          </div>
        )}

        {(errorMsg || (scope === 'range' && parsedRange.error && rangeInput.trim().length > 0)) && (
          <p className="text-xs text-red-500 font-medium">
            {errorMsg || parsedRange.error}
          </p>
        )}

        {isRendering && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {isHe
                  ? `מכין עמוד ${progress.done} מתוך ${progress.total}...`
                  : `Preparing page ${progress.done} of ${progress.total}...`}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--fill-tertiary)]">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isRendering}
            onClick={onClose}
            className="glass-tile rounded-full px-4 h-10 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-40"
          >
            {isHe ? 'ביטול' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={isRendering || Boolean(parsedRange.error) || parsedRange.pages.length === 0}
            onClick={() => void handlePrint()}
            data-testid="print-range-confirm"
            className="glass-tile-primary rounded-full px-5 h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-4 h-4" />
            <span>{isHe ? 'הדפסה' : 'Print'}</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
