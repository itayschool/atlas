import React from 'react';
import { CheckCircle2, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { usePWAUpdate } from '../../hooks/usePWAUpdate';
import { formatLastCheckedLabel } from '../../services/pwaUpdateLogic';

/**
 * Settings row allowing installed WebAPK / PWA users to check for and apply
 * app updates directly in place without uninstalling or losing any local library data.
 */
export const PWAUpdateRow: React.FC = () => {
  const { preferences, pushToast } = useWorkspace();
  const {
    status,
    needRefresh,
    lastCheckedAt,
    checkForUpdate,
    applyUpdate,
    forceRefreshShell,
  } = usePWAUpdate();
  const isHe = preferences.language === 'he';
  const isBusy = status === 'checking' || status === 'applying';
  const checkedLabel = formatLastCheckedLabel(lastCheckedAt, preferences.language);

  const handleCheck = async () => {
    const result = await checkForUpdate();
    if (result === 'update-available') {
      pushToast(
        isHe ? 'נמצא עדכון חדש ל-Atlas!' : 'A new Atlas update is ready!',
        'success'
      );
    } else if (result === 'up-to-date') {
      pushToast(
        isHe ? 'האפליקציה כבר מעודכנת לגרסה האחרונה' : 'Atlas is already up to date',
        'info'
      );
    } else if (result === 'offline') {
      pushToast(
        isHe ? 'אין חיבור לאינטרנט לבדיקת עדכונים' : 'No internet connection to check for updates',
        'error'
      );
    } else if (result === 'error') {
      pushToast(
        isHe ? 'בדיקת העדכון נכשלה, נסה שוב' : 'Update check failed — please try again',
        'error'
      );
    }
  };

  let statusLine = isHe
    ? 'עדכון במקום ללא הסרת האפליקציה — הספרים וההערות נשמרים'
    : 'Updates in place without reinstalling — your library stays safe';

  if (needRefresh) {
    statusLine = isHe
      ? 'עדכון חדש הורד ומוכן להפעלה עכשיו'
      : 'A new update is downloaded and ready to apply';
  } else if (status === 'checking') {
    statusLine = isHe ? 'בודק אם קיימת גרסה חדשה…' : 'Checking for a newer version…';
  } else if (status === 'applying') {
    statusLine = isHe ? 'מחיל עדכון ומפעיל מחדש…' : 'Applying update and restarting…';
  } else if (status === 'offline') {
    statusLine = isHe
      ? 'אין חיבור לאינטרנט — האפליקציה תבדוק אוטומטית בחיבור מחדש'
      : 'Offline — will check automatically when back online';
  } else if (status === 'up-to-date') {
    statusLine = isHe
      ? `האפליקציה מעודכנת${checkedLabel ? ` · ${checkedLabel}` : ''}`
      : `Up to date${checkedLabel ? ` · ${checkedLabel}` : ''}`;
  } else if (status === 'unsupported') {
    statusLine = isHe
      ? 'דפדפן זה אינו תומך בעדכוני Service Worker'
      : 'Service Worker updates are not supported in this browser';
  } else if (status === 'error') {
    statusLine = isHe
      ? 'לא ניתן לבדוק עדכונים כרגע'
      : 'Could not check for updates right now';
  }

  return (
    <div
      className="lg-grouped-row !flex-col !items-stretch sm:!flex-row sm:!items-center gap-3"
      data-testid="pwa-update-row"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[14.5px] font-medium">
            {isHe ? 'עדכוני אפליקציה (ללא הסרה)' : 'App Updates (No Reinstall)'}
          </span>
          {needRefresh && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Sparkles className="w-3 h-3" />
              {isHe ? 'חדש' : 'New'}
            </span>
          )}
        </div>
        <span
          className="text-xs flex items-center gap-1.5 mt-0.5"
          style={{ color: 'var(--text-muted)' }}
        >
          {status === 'up-to-date' && !needRefresh && (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
          )}
          {status === 'offline' && !needRefresh && (
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{statusLine}</span>
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {needRefresh ? (
          <button
            type="button"
            onClick={() => void applyUpdate()}
            disabled={status === 'applying'}
            className="glass-tile-primary rounded-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[38px] disabled:opacity-65"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${status === 'applying' ? 'animate-spin' : ''}`} />
            <span>
              {status === 'applying'
                ? isHe
                  ? 'מעדכן…'
                  : 'Updating…'
                : isHe
                  ? 'עדכון והפעלה מחדש'
                  : 'Update & Restart'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleCheck()}
            disabled={isBusy}
            data-testid="pwa-check-update-btn"
            className="glass-tile rounded-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[38px] disabled:opacity-65"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`}
              style={{ color: 'var(--accent-primary)' }}
            />
            <span>
              {status === 'checking'
                ? isHe
                  ? 'בודק…'
                  : 'Checking…'
                : isHe
                  ? 'בדיקת עדכונים'
                  : 'Check for Updates'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void forceRefreshShell()}
          disabled={isBusy}
          data-testid="pwa-force-refresh-btn"
          className="glass-tile rounded-full inline-flex items-center justify-center px-3 py-2 text-[11.5px] font-medium whitespace-nowrap cursor-pointer min-h-[38px] disabled:opacity-65"
          style={{ color: 'var(--text-secondary)' }}
          title={
            isHe
              ? 'מנקה רק את מטמון הקבצים וטוען גרסה חדשה מהשרת בלי למחוק ספרים או הערות'
              : 'Clears cached app files and reloads the latest version without touching your library'
          }
        >
          {isHe ? 'רענון גרסה' : 'Force Refresh'}
        </button>
      </div>
    </div>
  );
};
