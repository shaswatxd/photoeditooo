/** Longest one AI job may take without an answer. Slow computers need well under a minute. */
export const AI_JOB_LIMIT_MS = 120_000;

/** Fails a worker job that never answers, so its command ends instead of showing progress forever. */
export function limitAiJob<T>(job: Promise<T>, onTimeout: () => void, ms = AI_JOB_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new Error('The AI engine stopped answering'));
    }, ms);
  });
  return Promise.race([job, limit]).finally(() => clearTimeout(timer));
}
