import { blurByDepth, type DepthBlurJob } from '../ai/depthMaps';
import type { DepthBlurReply } from './depthBlur.worker';

type OnLevel = (done: number, total: number) => void;

function runInWorker(job: DepthBlurJob, onLevel?: OnLevel): Promise<Uint8ClampedArray<ArrayBuffer>> {
  const worker = new Worker(new URL('./depthBlur.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Uint8ClampedArray<ArrayBuffer>>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<DepthBlurReply>) => {
      if ('pixels' in data) resolve(data.pixels);
      else onLevel?.(data.done, data.total);
    };
    worker.onerror = (event) => reject(new Error(event.message || 'The depth blur worker failed'));
    // Copied, not transferred: the caller still needs its pixels, also when this fails.
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

/** Blurs `job.rgba` by depth in a worker, or here when workers are unavailable. */
export async function runDepthBlur(job: DepthBlurJob, onLevel?: OnLevel): Promise<Uint8ClampedArray<ArrayBuffer>> {
  if (typeof Worker !== 'undefined') {
    try {
      return await runInWorker(job, onLevel);
    } catch (error) {
      console.warn('[ai] The depth blur worker failed; running on the page instead.', error);
    }
  }
  return blurByDepth(job, onLevel);
}
