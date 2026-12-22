import {
  applyJobToPixels,
  ImageJob,
  ImageJobRequest,
  ImageJobResponse,
} from './filterJob';
import { GPU_FILTERS, runGpuFilter } from '../gpu/gpuFilters';

interface PendingJob {
  resolve: (result: { pixels: Uint8ClampedArray; durationMs: number }) => void;
  reject: (error: Error) => void;
}

export interface FilterRunResult {
  pixels: Uint8ClampedArray;
  durationMs: number;
  usedWorker: boolean;
  /** True when the graphics chip did the work. */
  usedGpu?: boolean;
}

/**
 * Runs full-resolution image filters off the main thread when Web Workers are
 * available, with a synchronous fallback so the feature never disappears on
 * browsers or embeddings without worker support.
 */
export class FilterRunner {
  private worker: Worker | null = null;
  private workerUnavailable = false;
  private workerEnabled = true;
  private pending = new Map<string, PendingJob>();
  private sequence = 0;

  public static isWorkerSupported(): boolean {
    return (
      typeof Worker !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    );
  }

  public isUsingWorker(): boolean {
    return this.worker !== null;
  }

  public isWorkerEnabled(): boolean {
    return this.workerEnabled;
  }

  /**
   * Settings → Performance. Disabling terminates the worker so the next job
   * runs synchronously on the main thread.
   */
  public setWorkerEnabled(enabled: boolean): void {
    if (this.workerEnabled === enabled) return;
    this.workerEnabled = enabled;
    if (!enabled) this.cancel();
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (!this.workerEnabled || this.workerUnavailable || !FilterRunner.isWorkerSupported()) {
      return null;
    }

    try {
      const worker = new Worker(new URL('./imageFilter.worker.ts', import.meta.url), {
        type: 'module',
        name: 'photoeditooo-image-filters',
      });

      worker.onmessage = (event: MessageEvent<ImageJobResponse>) => {
        const response = event.data;
        const job = this.pending.get(response.id);
        if (!job) return;
        this.pending.delete(response.id);

        if ('error' in response) {
          job.reject(new Error(response.error));
          return;
        }
        job.resolve({
          pixels: new Uint8ClampedArray(response.buffer),
          durationMs: response.durationMs,
        });
      };

      worker.onerror = (event) => {
        // A broken worker must not break editing: fail over to the sync path.
        const error = new Error(event.message || 'Image worker crashed');
        this.workerUnavailable = true;
        this.worker?.terminate();
        this.worker = null;
        this.failAll(error);
      };

      this.worker = worker;
      return worker;
    } catch {
      this.workerUnavailable = true;
      return null;
    }
  }

  private failAll(error: Error): void {
    for (const job of this.pending.values()) {
      job.reject(error);
    }
    this.pending.clear();
  }

  private runSync(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
    job: ImageJob
  ): FilterRunResult {
    const startedAt = Date.now();
    const copy = pixels.slice();
    applyJobToPixels(copy, width, height, job);
    return { pixels: copy, durationMs: Date.now() - startedAt, usedWorker: false };
  }

  /**
   * Applies a filter to an RGBA buffer. The input is not mutated; the returned
   * pixels are a new buffer.
   */
  public async run(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
    job: ImageJob
  ): Promise<FilterRunResult> {
    if (job.kind === 'filter' && GPU_FILTERS.has(job.filter)) {
      const startedAt = Date.now();
      const out = await runGpuFilter(pixels, width, height, job.filter, job.params);
      if (out) return { pixels: out, durationMs: Date.now() - startedAt, usedWorker: false, usedGpu: true };
    }
    const worker = this.ensureWorker();
    if (!worker) {
      return this.runSync(pixels, width, height, job);
    }

    const id = `job_${++this.sequence}_${Date.now()}`;
    const buffer = pixels.slice().buffer;
    const request: ImageJobRequest = { id, width, height, buffer, job };

    try {
      const result = await new Promise<{ pixels: Uint8ClampedArray; durationMs: number }>(
        (resolve, reject) => {
          this.pending.set(id, { resolve, reject });
          try {
            worker.postMessage(request, [buffer]);
          } catch (err: unknown) {
            this.pending.delete(id);
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        }
      );
      return { ...result, usedWorker: true };
    } catch (err) {
      if (this.workerUnavailable) {
        // Worker died mid-flight; still honour the user's request.
        return this.runSync(pixels, width, height, job);
      }
      throw err;
    }
  }

  /** Terminates the worker and rejects any in-flight jobs. */
  public cancel(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.failAll(new Error('Filter cancelled'));
  }

  public dispose(): void {
    this.cancel();
  }
}

/** Shared runner for the whole editor (one worker, reused across dialogs). */
export const filterRunner = new FilterRunner();
