import React, { Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { useContainerLayout } from './hooks/useContainerLayout';
import { CINEMA_EASE } from './components/glass/LiquidGlass';
import { CommandPalette } from './components/common/CommandPalette';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { PWAUpdateBanner } from './components/common/PWAUpdateBanner';
import { ShortcutsModal } from './components/common/ShortcutsModal';
import { SplashScreen } from './components/common/SplashScreen';
import { ToastHost } from './components/common/ToastHost';
import { installPullToRefreshGuard } from './services/pullToRefreshGuard';
import { installPinchZoomGuard } from './services/pinchZoomGuard';
import { getLiquidCapsuleDataUrl } from './services/liquidGlassMaps';
import {
  isProbablyTouchDevice,
  resolveEffectivePerformanceMode,
  shouldEnableSvgRefraction,
} from './services/performanceConfig';
import { NavigationRail } from './components/layout/NavigationRail';
import { TopBar } from './components/layout/TopBar';
import { LibraryView } from './components/library/LibraryView';
import { BuiltinPdfViewer } from './components/reader/BuiltinPdfViewer';
import { ReaderWorkspace } from './components/reader/ReaderWorkspace';

const SettingsView = React.lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const FloatingCalculatorWindow = React.lazy(() =>
  import('./components/calculator/FloatingCalculatorWindow').then((m) => ({
    default: m.FloatingCalculatorWindow,
  }))
);

const AppShell: React.FC = () => {
  const {
    route,
    activeTheme,
    preferences,
    resolvedWallpaperUrl,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    splashPreviewNonce,
    builtinRefModal,
    setBuiltinRefModal,
    books,
    isLoadingLibrary,
    openBookReader,
  } = useWorkspace();
  const shellRef = useRef<HTMLDivElement>(null);
  const layout = useContainerLayout(shellRef);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const autoOpenedRef = useRef(false);
  const [splashActive, setSplashActive] = useState<boolean>(() => {
    if (!preferences.splashEnabled || preferences.simpleMode) return false;
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('autostart') !== '1';
    }
    return true;
  });
  const [deferredFxReady, setDeferredFxReady] = useState<boolean>(() => !splashActive);

  const isReader = route.view === 'reader';

  useEffect(() => installPullToRefreshGuard(), []);
  useEffect(() => installPinchZoomGuard(), []);
  useEffect(() => {
    if (deferredFxReady) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setDeferredFxReady(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [deferredFxReady]);

  useEffect(() => {
    if (autoOpenedRef.current || isLoadingLibrary || !preferences.autoOpenLastBook) return;
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      autoOpenedRef.current = true;
      return;
    }
    const activeBooks = books.filter((b) => b.deletedAt === null && typeof b.id === 'number');
    if (activeBooks.length === 0) return;
    const latest = [...activeBooks].sort((a, b) => (b.lastOpenedAtMs || 0) - (a.lastOpenedAtMs || 0))[0];
    if (latest && typeof latest.id === 'number' && route.view === 'library') {
      autoOpenedRef.current = true;
      openBookReader(latest.id);
    }
  }, [books, isLoadingLibrary, preferences.autoOpenLastBook, openBookReader, route.view]);

  return (
    <div
      ref={shellRef}
      className={`relative w-full ${
        isReader ? 'h-dvh overflow-hidden' : 'min-h-dvh min-h-[100lvh]'
      } flex flex-col transition-colors duration-300 ${
        resolvedWallpaperUrl && !preferences.simpleMode ? 'has-wallpaper' : ''
      }`}
      style={{
        backgroundColor:
          resolvedWallpaperUrl && !preferences.simpleMode ? 'transparent' : 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Hidden SVG filter defs mounted after splash first paint & skipped on mobile balanced/battery modes */}
      {deferredFxReady &&
        shouldEnableSvgRefraction({
          glassType: preferences.glassType,
          liquidGlassEnabled: preferences.liquidGlassEnabled,
          simpleMode: preferences.simpleMode,
          performanceMode: resolveEffectivePerformanceMode(
            preferences.performanceMode,
            isProbablyTouchDevice()
          ),
          isTouchDevice: isProbablyTouchDevice(),
        }) && (
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
      >
        <defs>
          {/* Liquid Refraction: Snell's Law capsule/rim lensing + subtle RGB chromatic dispersion */}
          <filter
            id="liquid-glass-refraction"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={getLiquidCapsuleDataUrl()}
              result="lensMap"
              preserveAspectRatio="none"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensMap"
              scale="30"
              xChannelSelector="R"
              yChannelSelector="G"
              result="dispR"
            />
            <feColorMatrix
              in="dispR"
              type="matrix"
              values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="chanR"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensMap"
              scale="26"
              xChannelSelector="R"
              yChannelSelector="G"
              result="dispG"
            />
            <feColorMatrix
              in="dispG"
              type="matrix"
              values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="chanG"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensMap"
              scale="22"
              xChannelSelector="R"
              yChannelSelector="G"
              result="dispB"
            />
            <feColorMatrix
              in="dispB"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
              result="chanB"
            />
            <feComposite in="chanR" in2="chanG" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="chanRG" />
            <feComposite in="chanRG" in2="chanB" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" />
          </filter>
        </defs>
      </svg>
      )}
      {/* Crisp single-layer wallpaper (completely hidden in Simple Mode for lightweight rendering) */}
      <div
        className="atlas-edge-bg z-0"
        aria-hidden="true"
      >
        {resolvedWallpaperUrl && !preferences.simpleMode ? (
          <img
            key={resolvedWallpaperUrl}
            src={
              resolvedWallpaperUrl.startsWith('data:') || resolvedWallpaperUrl.startsWith('blob:')
                ? resolvedWallpaperUrl
                : encodeURI(resolvedWallpaperUrl)
            }
            alt=""
            decoding="async"
            draggable={false}
            className="w-full h-full object-cover object-center transition-opacity duration-300"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: preferences.simpleMode
                ? 'var(--bg-canvas)'
                : `radial-gradient(circle at 18% 12%, var(--mesh-a), transparent 46%),
                 radial-gradient(circle at 82% 24%, var(--mesh-b), transparent 42%),
                 var(--bg-canvas)`,
            }}
          />
        )}

        {activeTheme.tokens.isDark && resolvedWallpaperUrl && !preferences.simpleMode && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,8,20,0.18) 0%, rgba(4,8,20,0.04) 40%, rgba(4,8,20,0.34) 100%)',
            }}
          />
        )}
      </div>

      {/* Main Content Layer (completely hidden & non-interactive while splash screen is covering) */}
      <div
        className={`relative z-10 flex-1 flex flex-col min-h-0 transition-opacity duration-200 ${
          splashActive ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
        }`}
        aria-hidden={splashActive || undefined}
      >
        <OfflineIndicator />

        {isReader ? (
          <ReaderWorkspace bookId={route.bookId} />
        ) : (
          <>
            <TopBar onOpenDrawer={() => setDrawerOpen(true)} />

            <NavigationRail
              isNarrow={layout.isNarrowViewport}
              drawerOpen={drawerOpen}
              onCloseDrawer={() => setDrawerOpen(false)}
            />

            <main className="relative z-0 flex-1 flex flex-col overflow-x-clip">
              <AnimatePresence mode="wait">
                {route.view === 'library' && (
                  <motion.div
                    key="view-library"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: CINEMA_EASE }}
                    className="flex-1 flex flex-col"
                  >
                    <LibraryView
                      onOpenBuiltinReference={(_catalogId, url, title) =>
                        setBuiltinRefModal({ url, title })
                      }
                    />
                  </motion.div>
                )}

                {route.view === 'settings' && (
                  <motion.div
                    key="view-settings"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: CINEMA_EASE }}
                    className="flex-1 flex flex-col pb-28 lg:pb-14 settings-page-pad"
                    style={{ paddingTop: 'calc(5rem + var(--topbar-offset-px, 20px))' }}
                  >
                    <Suspense fallback={null}>
                      <SettingsView
                        initialTab={route.tab}
                        onOpenShortcuts={() => setShortcutsModalOpen(true)}
                      />
                    </Suspense>
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </>
        )}
      </div>

      {builtinRefModal && (
        <BuiltinPdfViewer
          url={builtinRefModal.url}
          title={builtinRefModal.title}
          isExternalWeb={builtinRefModal.isExternalWeb}
          onClose={() => setBuiltinRefModal(null)}
        />
      )}

      {/* Independent Persistent Floating Scientific Calculator */}
      <Suspense fallback={null}>
        <FloatingCalculatorWindow />
      </Suspense>

      <CommandPalette />
      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />
      <SplashScreen
        enabled={preferences.splashEnabled && !preferences.simpleMode}
        durationMs={preferences.splashDurationMs}
        styleId={preferences.splashStyle}
        previewNonce={splashPreviewNonce}
        reduceMotion={preferences.reduceMotion}
        wallpaperUrl={resolvedWallpaperUrl}
        onActiveChange={setSplashActive}
      />
      <PWAUpdateBanner />
      <ToastHost />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
};

export default App;
