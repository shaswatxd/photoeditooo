import { useCallback, useEffect, useState } from 'react';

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

/**
 * Tracks browser PWA installability (`beforeinstallprompt`) and online/offline state.
 */
export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isRunningStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsInstalled(true);
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isOnline,
    promptInstall,
  };
}
