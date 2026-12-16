import { useCallback, useSyncExternalStore } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface LaunchParamsLike {
  files?: Array<{ getFile: () => Promise<File> }>;
}

interface LaunchQueueLike {
  setConsumer: (consumer: (params: LaunchParamsLike) => void | Promise<void>) => void;
}

declare global {
  interface Window {
    launchQueue?: LaunchQueueLike;
  }
}

/**
 * Registers a consumer for the PWA File Handling API (`window.launchQueue`),
 * so files opened via the OS "Open with PhotoEditooo" menu load directly.
 */
export function registerPwaFileLaunchConsumer(onFile: (file: File) => void | Promise<void>): boolean {
  if (typeof window === 'undefined' || !window.launchQueue?.setConsumer) return false;
  window.launchQueue.setConsumer(async (params) => {
    const handles = params?.files;
    if (!handles || handles.length === 0) return;
    for (const handle of handles) {
      try {
        const file = await handle.getFile();
        if (file) await onFile(file);
      } catch {
        // Ignore unreadable OS handles without breaking subsequent files.
      }
    }
  });
  return true;
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

/** iPhone and iPad Safari have no install prompt: the user adds the app from the Share menu. */
export function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export const IOS_INSTALL_HINT = 'On iPhone or iPad, tap Share, then Add to Home Screen.';

interface InstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isOnline: boolean;
}

// The browser fires `beforeinstallprompt` once, often before any component
// mounts, so it is caught here at load and shared by every caller.
let installState: InstallState = {
  deferredPrompt: null,
  isInstalled: isRunningStandalone(),
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
};
const installListeners = new Set<() => void>();

function setInstallState(patch: Partial<InstallState>): void {
  installState = { ...installState, ...patch };
  installListeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    setInstallState({ deferredPrompt: event as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => setInstallState({ deferredPrompt: null, isInstalled: true }));
  window.addEventListener('online', () => setInstallState({ isOnline: true }));
  window.addEventListener('offline', () => setInstallState({ isOnline: false }));
}

function subscribeInstall(listener: () => void): () => void {
  installListeners.add(listener);
  return () => installListeners.delete(listener);
}

/** Shows the browser's install dialog when it offers one. */
export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = installState.deferredPrompt;
  if (!prompt) return 'unavailable';
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    // A prompt can only be shown once.
    setInstallState(outcome === 'accepted' ? { deferredPrompt: null, isInstalled: true } : { deferredPrompt: null });
    return outcome;
  } catch {
    return 'unavailable';
  }
}

/**
 * Tracks browser PWA installability (`beforeinstallprompt`) and online/offline state.
 */
export function usePwaInstall() {
  const state = useSyncExternalStore(subscribeInstall, () => installState, () => installState);
  const canInstall = Boolean(state.deferredPrompt) && !state.isInstalled;
  return {
    canInstall,
    /** True on iPhone or iPad Safari, where installing is done from the Share menu. */
    showIosHint: !canInstall && !state.isInstalled && isIosSafari(),
    isInstalled: state.isInstalled,
    isOnline: state.isOnline,
    promptInstall: useCallback(() => promptPwaInstall(), []),
  };
}
