import React, { useState } from 'react';
import { Download, MonitorSmartphone, Share, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean; primary?: boolean }> = ({
  compact = false,
  primary = false,
}) => {
  const { copy, preferences, pushToast } = useWorkspace();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  useBodyScrollLock(showGuide);

  const isHe = preferences.language === 'he';

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        pushToast(
          isHe ? 'Atlas הותקנה כאפליקציה!' : 'Atlas installed successfully!',
          'success'
        );
        return;
      }
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`${
          primary ? 'glass-tile-primary' : 'glass-tile'
        } rounded-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
          compact ? 'w-full justify-start' : ''
        }`}
        aria-label={copy.installApp}
      >
        <Download
          className="w-4 h-4 shrink-0"
          style={primary ? undefined : { color: 'var(--accent-primary)' }}
        />
        <span>{copy.installApp}</span>
      </button>

      {showGuide && (
        <div
          className="lg-modal-scrim fixed inset-0 z-[70] flex items-start justify-center bg-black/55 backdrop-blur-xl pt-6 sm:pt-12 p-4 daf-anim-fade overscroll-contain pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
          onWheel={(e) => e.stopPropagation()}
        >
          <div
            className="lg-popover rounded-[28px] w-full max-w-md p-5 daf-anim-pop space-y-4"
            style={{ color: 'var(--text-primary)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="glass-icon-well w-9 h-9 flex items-center justify-center shrink-0">
                  {isIOS ? <Share className="w-4 h-4" /> : <MonitorSmartphone className="w-4 h-4" />}
                </span>
                <h3 id="pwa-install-title" className="text-base font-bold">
                  {isIOS
                    ? copy.iosInstallTitle
                    : isHe
                      ? 'התקנת Atlas כאפליקציה'
                      : 'Install Atlas as an App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="glass-tile rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer"
                aria-label={copy.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <p
                className="text-sm leading-relaxed whitespace-pre-line"
                style={{ color: 'var(--text-secondary)' }}
              >
                {copy.iosInstallSteps}
              </p>
            ) : (
              <div className="space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                <p>
                  {isHe
                    ? 'כדי להתקין את Atlas על המחשב או הנייד לגישה מהירה גם ללא חיבור לאינטרנט:'
                    : 'To install Atlas for quick launch and full offline access:'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[13px]">
                  <li>
                    {isHe
                      ? 'ב-Chrome או Edge: לחץ על סמל ההתקנה בשורת הכתובת למעלה (בצד ימין/שמאל).'
                      : 'In Chrome or Edge: click the Install icon at the end of the address bar above.'}
                  </li>
                  <li>
                    {isHe
                      ? 'אפשר גם לפתוח את תפריט הדפדפן (⋮) ולבחור "התקנת Atlas" או "הוספה למסך הבית".'
                      : 'Or open the browser menu (⋮) and choose "Install Atlas" or "Add to Home Screen".'}
                  </li>
                  <li>
                    {isHe
                      ? 'ב-Safari (Mac / iPad / iPhone): לחץ על Share ובחר "Add to Dock" או "הוספה למסך הבית".'
                      : 'In Safari (Mac / iPad / iPhone): tap Share and choose "Add to Dock" or "Add to Home Screen".'}
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="glass-tile-primary rounded-full w-full py-2.5 text-sm font-semibold min-h-[42px] cursor-pointer"
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
