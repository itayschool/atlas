import { useEffect, useState } from 'react';
import {
  applyPWAUpdate,
  checkForPWAUpdate,
  dismissPWAUpdateBanner,
  forceRefreshAppShell,
  getPWAUpdateSnapshot,
  subscribePWAUpdate,
} from '../services/pwaUpdateStore';

export function usePWAUpdate() {
  const [snapshot, setSnapshot] = useState(getPWAUpdateSnapshot);

  useEffect(() => {
    setSnapshot(getPWAUpdateSnapshot());
    return subscribePWAUpdate(() => {
      setSnapshot(getPWAUpdateSnapshot());
    });
  }, []);

  return {
    ...snapshot,
    checkForUpdate: checkForPWAUpdate,
    applyUpdate: applyPWAUpdate,
    dismissBanner: dismissPWAUpdateBanner,
    forceRefreshShell: forceRefreshAppShell,
  };
}
