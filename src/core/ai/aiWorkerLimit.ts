import { untilCancelled } from './aiCancel';

/** Longest one AI job may take without an answer. Slow computers need well under a minute. */
export const AI_JOB_LIMIT_MS = 120_000;

/** Fails a worker job that never answers, or that the user stops, so its command ends. `stop` drops the worker. */
export function limitAiJob<T>(job: Promise<T>, stop: () => void, ms = AI_JOB_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      stop();
      reject(new Error('The AI engine stopped answering'));
    }, ms);
  });
  return untilCancelled(Promise.race([job, limit]), stop).finally(() => clearTimeout(timer));
}
