/**
 * Registers the service worker and reports two moments to the app: the first
 * time it is ready to work offline, and when a newer version is waiting.
 */

let waitingWorker: ServiceWorker | null = null;
const updateListeners = new Set<() => void>();

function setWaiting(worker: ServiceWorker | null): void {
  waitingWorker = worker;
  updateListeners.forEach((fn) => fn());
}

export function subscribeToUpdate(listener: () => void): () => void {
  updateListeners.add(listener);
  return () => updateListeners.delete(listener);
}

export function isUpdateWaiting(): boolean {
  return waitingWorker !== null;
}

/** Switches to the waiting version and reloads once it has taken over. */
export function applyUpdate(): boolean {
  const worker = waitingWorker;
  if (!worker || typeof navigator === 'undefined' || !navigator.serviceWorker) return false;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  worker.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

const trackedWorkers = new WeakSet<ServiceWorker>();
let offlineReadyNotified = false;

export function registerServiceWorker(onOfflineReady: () => void): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
  const container = navigator.serviceWorker;
  // With no worker yet, this visit is the one that makes the app work offline.
  const firstInstall = !container.controller;

  const track = (worker: ServiceWorker) => {
    if (trackedWorkers.has(worker)) return;
    trackedWorkers.add(worker);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && container.controller) setWaiting(worker);
      if (worker.state === 'activated' && firstInstall && !offlineReadyNotified) {
        offlineReadyNotified = true;
        onOfflineReady();
      }
    });
  };

  container
    .register('/sw.js')
    .then((registration) => {
      if (registration.waiting && container.controller) setWaiting(registration.waiting);
      if (registration.installing) track(registration.installing);
      registration.addEventListener('updatefound', () => {
        if (registration.installing) track(registration.installing);
      });
    })
    .catch(() => undefined);
}
