import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ArrowLeft, ArrowRight, ExternalLink, ZoomIn, ZoomOut } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { disposePdfDocument, loadPdfFromUrl } from '../../services/pdfService';
import { isSafeHttpUrl } from '../../services/referenceIsolation';
import {
  buildReferenceKey,
  clampHelperScale,
  loadReferenceState,
  saveReferenceState,
  stepWebZoom,
} from '../../services/referenceState';
import { stepPdfScale } from '../../services/readerUtils';
import { PdfVirtualCanvas, type ZoomMode } from './PdfVirtualCanvas';

interface BuiltinPdfViewerProps {
  url: string;
  title: string;
  isExternalWeb?: boolean;
  onClose: () => void;
}

export const BuiltinPdfViewer: React.FC<BuiltinPdfViewerProps> = ({
  url,
  title,
  isExternalWeb = false,
  onClose,
}) => {
  const { preferences, copy, resolvedWallpaperUrl, activeTheme } = useWorkspace();
  useBodyScrollLock(true);

  const refKey = useMemo(
    () =>
      buildReferenceKey({
        kind: isExternalWeb
          ? url.toLowerCase().includes('tiktek')
            ? 'tiktek'
            : 'web'
          : 'builtin',
        url,
      }),
    [isExternalWeb, url]
  );

  const initialSaved = useMemo(() => loadReferenceState(refKey), [refKey]);

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedInitialPage, setSavedInitialPage] = useState(initialSaved.page);
  const [currentPage, setCurrentPage] = useState(initialSaved.page);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(initialSaved.zoomMode);
  const [customScale, setCustomScale] = useState(initialSaved.customScale);
  const [webZoom, setWebZoom] = useState(initialSaved.webZoom);
  const canPersistPageRef = useRef(false);
  const showReaderWallpaper = Boolean(preferences.showWallpaperInReader && resolvedWallpaperUrl);

  // Sync saved state whenever switching URLs
  useEffect(() => {
    const saved = loadReferenceState(refKey);
    canPersistPageRef.current = false;
    setSavedInitialPage(saved.page);
    setCurrentPage(saved.page);
    setZoomMode(saved.zoomMode);
    setCustomScale(saved.customScale);
    setWebZoom(saved.webZoom);
  }, [refKey]);

  useEffect(() => {
    if (isExternalWeb) return;
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    canPersistPageRef.current = false;
    setLoadError(null);
    setPdf(null);

    loadPdfFromUrl(url)
      .then((loaded) => {
        if (cancelled) {
          void disposePdfDocument(loaded);
          return;
        }
        doc = loaded;
        setPdf(loaded);
        window.setTimeout(() => {
          if (!cancelled) canPersistPageRef.current = true;
        }, 250);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load reference PDF:', err);
          setLoadError(
            preferences.language === 'he'
              ? 'לא ניתן לטעון את המסמך כרגע.'
              : 'Unable to load this document right now.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (doc) void disposePdfDocument(doc);
    };
  }, [url, isExternalWeb, preferences.language]);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      setCurrentPage(nextPage);
      if (canPersistPageRef.current) {
        saveReferenceState(refKey, { page: nextPage });
      }
    },
    [refKey]
  );

  const handleZoomChange = useCallback(
    (nextMode: ZoomMode, nextScale?: number) => {
      const clampedScale = nextScale !== undefined ? clampHelperScale(nextScale) : customScale;
      setZoomMode(nextMode);
      if (nextScale !== undefined) {
        setCustomScale(clampedScale);
      }
      saveReferenceState(refKey, { zoomMode: nextMode, customScale: clampedScale });
    },
    [refKey, customScale]
  );

  const handleWebZoom = useCallback(
    (nextZoom: number) => {
      setWebZoom(nextZoom);
      saveReferenceState(refKey, { webZoom: nextZoom });
    },
    [refKey]
  );

  const safeWebUrl = isExternalWeb && isSafeHttpUrl(url) ? url : '';
  const isHe = preferences.language === 'he';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col daf-anim-fade"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <header
        className="glass-bar lg-bar-tint h-14 shrink-0 border-x-0 border-t-0 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 safe-pt"
      >
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold min-h-[38px] cursor-pointer shrink-0"
          >
            {isHe ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <ArrowLeft className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{copy.backToLibrary}</span>
          </button>
          <h1 className="font-display text-sm font-bold truncate">{title}</h1>
        </div>

        {isExternalWeb && safeWebUrl ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="inline-flex items-center gap-0.5 rounded-full border p-0.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => handleWebZoom(stepWebZoom(webZoom, -0.15))}
                aria-label={copy.zoomOut}
                title={copy.zoomOut}
                className="min-w-[30px] min-h-[30px] rounded-full flex items-center justify-center hover:opacity-75 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleWebZoom(1)}
                title={isHe ? 'איפוס זום ל-100%' : 'Reset zoom to 100%'}
                className="px-1.5 min-h-[30px] text-[11px] font-mono-num font-semibold tabular-nums cursor-pointer hover:opacity-75"
                dir="ltr"
              >
                {Math.round(webZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => handleWebZoom(stepWebZoom(webZoom, 0.15))}
                aria-label={copy.zoomIn}
                title={copy.zoomIn}
                className="min-w-[30px] min-h-[30px] rounded-full flex items-center justify-center hover:opacity-75 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
            <a
              href={safeWebUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold shrink-0 min-h-[36px]"
              style={{ color: 'var(--accent-primary)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copy.tiktekOpenExternal}</span>
            </a>
          </div>
        ) : (
          pdf && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-mono-num px-2 tabular-nums" dir="ltr" style={{ color: 'var(--text-secondary)' }}>
                {currentPage} / {pdf.numPages}
              </span>
              <button
                type="button"
                onClick={() => handleZoomChange('custom', stepPdfScale(customScale, -1))}
                aria-label={copy.zoomOut}
                className="lg-glass-orb min-w-[36px] min-h-[36px] cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange('fit-width', 1)}
                title={isHe ? 'איפוס התאמה לרוחב' : 'Reset to fit width'}
                className="hidden sm:inline-flex items-center px-2 min-h-[34px] rounded-full text-[11px] font-mono-num font-semibold tabular-nums cursor-pointer hover:opacity-80"
                style={{ color: 'var(--text-secondary)' }}
                dir="ltr"
              >
                {zoomMode === 'fit-width' ? '100%' : `${Math.round(customScale * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange('custom', stepPdfScale(customScale, 1))}
                aria-label={copy.zoomIn}
                className="lg-glass-orb min-w-[36px] min-h-[36px] cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )
        )}
      </header>

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {!isExternalWeb && showReaderWallpaper && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            <img
              src={resolvedWallpaperUrl}
              alt=""
              decoding="async"
              className="w-full h-full object-cover"
              style={{
                transform: 'scale(1.03)',
                opacity: activeTheme.tokens.isDark ? 0.55 : 0.45,
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backgroundColor: activeTheme.tokens.isDark
                  ? 'rgba(4, 8, 20, 0.34)'
                  : 'rgba(241, 245, 249, 0.38)',
              }}
            />
          </div>
        )}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
        {isExternalWeb && safeWebUrl ? (
          <div dir="ltr" className="relative flex-1 min-h-0 w-full overflow-auto bg-white">
            <div
              style={
                webZoom === 1
                  ? { width: '100%', height: '100%' }
                  : {
                      width: `${100 / webZoom}%`,
                      height: `${100 / webZoom}%`,
                      transform: `scale(${webZoom})`,
                      transformOrigin: 'top left',
                    }
              }
            >
              <iframe
                title={title}
                src={safeWebUrl}
                className="w-full h-full border-0 bg-white block"
                referrerPolicy="no-referrer-when-downgrade"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              />
            </div>
          </div>
        ) : pdf ? (
          <PdfVirtualCanvas
            key={refKey}
            pdf={pdf}
            initialPage={savedInitialPage}
            zoomMode={zoomMode}
            customScale={customScale}
            paperFilter={preferences.paperFilter}
            transparentBackdrop={showReaderWallpaper}
            annotations={[]}
            annotationMode="select"
            activeAreaColor="amber"
            searchQuery=""
            onCurrentPageChange={handlePageChange}
            onTextSelection={() => undefined}
            onAreaHighlightCreate={() => undefined}
            onSelectAnnotation={() => undefined}
            onPinchZoom={(nextScale) => handleZoomChange('custom', nextScale)}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-sm" style={{ color: 'var(--text-muted)' }}>
            {loadError || (isHe ? 'טוען מסמך…' : 'Loading document…')}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
