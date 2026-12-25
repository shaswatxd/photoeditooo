/** Lets the user stop an AI command: the running engine is dropped and the command ends unfinished. */

/** The user stopped the AI command. */
export class AiCancelled extends Error {
  constructor() {
    super('The AI command was cancelled');
  }
}

const listeners = new Set<() => void>();

/** Calls `listener` when the user stops AI. Returns a function that ends this. */
export function onAiCancel(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

let cancels = 0;

/** Notes this moment; the returned check throws AiCancelled once the user has stopped AI since. For work that waits its turn. */
export function cancelCheck(): () => void {
  const before = cancels;
  return () => {
    if (cancels !== before) throw new AiCancelled();
  };
}

export function cancelAi(): void {
  cancels++;
  for (const listener of [...listeners]) listener();
}

/** Runs `work`, and rejects with AiCancelled as soon as the user stops AI. */
export function untilCancelled<T>(work: Promise<T>, onCancel?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = onAiCancel(() => {
      stop();
      onCancel?.();
      reject(new AiCancelled());
    });
    work.then(resolve, reject).finally(stop);
  });
}

/**
 * Makes a stopped command never answer. The user knows they stopped it, and its callers would
 * otherwise report a failure, such as "No subject found".
 */
export function silentWhenCancelled<A extends unknown[], R>(command: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return (...args) =>
    command(...args).catch((error: unknown) => {
      if (error instanceof AiCancelled) return new Promise<R>(() => undefined);
      throw error;
    });
}
