/**
 * Yields to the browser so a long synchronous loop does not block painting.
 *
 * `MessageChannel` is used instead of `setTimeout` because it is a macrotask
 * that runs before timers are throttled (and it keeps working under fake-timer
 * based tests, where `setTimeout` queues would never drain on their own).
 */
export function yieldToMainThread(): Promise<void> {
  return new Promise<void>((resolve) => {
    const MessageChannelCtor = (globalThis as { MessageChannel?: typeof MessageChannel })
      .MessageChannel;
    if (typeof MessageChannelCtor === 'function') {
      try {
        const channel = new MessageChannelCtor();
        channel.port1.onmessage = () => {
          channel.port1.close();
          resolve();
        };
        channel.port2.postMessage(0);
        return;
      } catch {
        // Fall through to the timer path below.
      }
    }
    setTimeout(resolve, 0);
  });
}
