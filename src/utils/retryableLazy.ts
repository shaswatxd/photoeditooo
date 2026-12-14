import { createElement, lazy, type ComponentProps, type ComponentType } from 'react';

/**
 * React.lazy keeps the first download it starts, failed or not, so a window
 * whose code failed to download stayed broken until a reload. With this
 * version a window starts a new download when the user tries again: after a
 * failure, or after cancelling a download that was still running.
 *
 * Nothing restarts by itself: React renders a failed component again at once,
 * so an automatic restart would download in a loop.
 */
type LoadState = 'idle' | 'pending' | 'failed' | 'loaded';
const resetters = new Set<(includePending: boolean) => void>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function retryableLazy<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>
): ComponentType<ComponentProps<T>> {
  let state: LoadState = 'idle';
  const make = () =>
    lazy(() => {
      state = 'pending';
      return load().then(
        (mod) => {
          state = 'loaded';
          return mod;
        },
        (error: unknown) => {
          state = 'failed';
          throw error;
        }
      );
    });
  let current = make();
  resetters.add((includePending) => {
    if (state === 'failed' || (includePending && state === 'pending')) {
      state = 'idle';
      current = make();
    }
  });

  const Retryable = (props: ComponentProps<T>) => createElement(current, props);
  return Retryable;
}

/** Windows whose download failed start a new one when they next open. */
export function resetFailedLoads(): void {
  for (const reset of resetters) reset(false);
}

/** Also restarts downloads still running, for when the user cancels one. */
export function resetPendingLoads(): void {
  for (const reset of resetters) reset(true);
}
