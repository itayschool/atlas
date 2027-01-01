export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
}

const listeners = new Set<() => void>();
let initialized = false;

const state: PWAInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
};

function notify() {
  listeners.forEach((fn) => fn());
}

/**
 * Attaches beforeinstallprompt & appinstalled listeners immediately at app boot
 * (before Settings or Sidebar ever mount) so Chromium's one-time install event is never missed.
 */
export function initPWAInstallCapture(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  state.isInstalled = isStandalone;

  const ua = window.navigator.userAgent.toLowerCase();
  state.isIOS = /iphone|ipad|ipod/.test(ua);

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    state.deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    state.isInstalled = true;
    state.deferredPrompt = null;
    notify();
  });
}

export function getPWAInstallSnapshot(): PWAInstallSnapshot {
  return state;
}

export function subscribePWAInstall(listener: () => void): () => void {
  initPWAInstallCapture();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function triggerNativePWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const promptEvent = state.deferredPrompt;
  if (!promptEvent) return 'unavailable';

  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      state.isInstalled = true;
      state.deferredPrompt = null;
      notify();
      return 'accepted';
    }
    state.deferredPrompt = null;
    notify();
    return 'dismissed';
  } catch {
    state.deferredPrompt = null;
    notify();
    return 'unavailable';
  }
}
