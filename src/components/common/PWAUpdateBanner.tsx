import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { usePWAUpdate } from '../../hooks/usePWAUpdate';
import { CINEMA_EASE } from '../glass/LiquidGlass';

/**
 * Floating Liquid Glass notification shown whenever a newer version of Atlas
 * has finished downloading in the background and is ready to activate in place
 * (without uninstalling or reinstalling the WebAPK).
 */
export const PWAUpdateBanner: React.FC = () => {
  const { preferences } = useWorkspace();
  const { needRefresh, bannerDismissed, status, applyUpdate, dismissBanner } = usePWAUpdate();
  const isHe = preferences.language === 'he';
  const visible = needRefresh && !bannerDismissed;
  const isApplying = status === 'applying';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          data-testid="pwa-update-banner"
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: 0.28, ease: CINEMA_EASE }}
          className="fixed bottom-20 lg:bottom-6 start-4 end-4 sm:start-auto sm:end-6 sm:max-w-[380px] z-[65] pointer-events-auto"
        >
          <div className="lg-popover rounded-[22px] p-3.5 shadow-xl flex items-center gap-3">
            <span
              className="glass-icon-well w-9 h-9 flex items-center justify-center shrink-0"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Sparkles className="w-4 h-4" />
            </span>

            <div className="min-w-0 flex-1">
              <div
                className="text-[13.5px] font-bold leading-snug"
                style={{ color: 'var(--text-primary)' }}
              >
                {isHe ? 'עדכון חדש זמין ל-Atlas' : 'New Atlas update ready'}
              </div>
              <div
                className="text-[11.5px] leading-snug truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {isHe
                  ? 'מעדכן במקום ללא הסרה — הספרים נשמרים'
                  : 'Updates in place — your library stays safe'}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void applyUpdate()}
                disabled={isApplying}
                className="glass-tile-primary rounded-full px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-65 min-h-[34px] whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isApplying ? 'animate-spin' : ''}`} />
                <span>
                  {isApplying
                    ? isHe
                      ? 'מעדכן…'
                      : 'Updating…'
                    : isHe
                      ? 'עדכן'
                      : 'Update'}
                </span>
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                className="glass-tile rounded-full w-8 h-8 flex items-center justify-center cursor-pointer"
                aria-label={isHe ? 'סגירה' : 'Dismiss'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
