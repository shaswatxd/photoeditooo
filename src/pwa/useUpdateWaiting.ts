import { useSyncExternalStore } from 'react';
import { isUpdateWaiting, subscribeToUpdate } from './serviceWorkerClient';

/** True once a newer version has downloaded and waits for a reload. */
export function useUpdateWaiting(): boolean {
  return useSyncExternalStore(subscribeToUpdate, isUpdateWaiting, () => false);
}
