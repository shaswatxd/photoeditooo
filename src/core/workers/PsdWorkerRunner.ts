import { readPsd, writePsd, type Psd, type Layer as AgPsdLayer } from 'ag-psd';
import type { PsdWorkerRequest, PsdWorkerResponse } from './psd.worker';

interface PendingPsdJob {
  resolve: (value: { psd?: Psd; buffer?: ArrayBuffer; durationMs: number }) => void;
  reject: (error: Error) => void;
}

/** Collects unique transferable ArrayBuffers from all imageData nodes in a PSD tree. */
export function collectPsdTransferBuffers(psd: Psd): ArrayBuffer[] {
  const seen = new Set<ArrayBuffer>();
  const add = (data?: { data?: ArrayBufferView }) => {
    const buf = data?.data?.buffer;
    if (buf instanceof ArrayBuffer && buf.byteLength > 0) {
      seen.add(buf);
    }
  };
  add(psd.imageData as { data?: ArrayBufferView } | undefined);

  const walk = (children?: AgPsdLayer[]) => {
    if (!children) return;
    for (const child of children) {
      add(child.imageData as { data?: ArrayBufferView } | undefined);
      add(child.mask?.imageData as { data?: ArrayBufferView } | undefined);
      if (child.children) walk(child.children);
    }
  };
  walk(psd.children);
  return Array.from(seen);
}

/** Clones transferable ArrayBuffers inside imageData nodes so the caller's tree stays intact on fallback. */
function clonePsdImageData(psd: Psd): Psd {
  const cloneData = <T extends { data?: ArrayBufferView } | undefined>(node: T): T => {
    if (!node?.data) return node;
    const src = node.data;
    const bytes = new Uint8Array(src.buffer, src.byteOffset, src.byteLength).slice();
    const Ctor = src.constructor as new (buf: ArrayBuffer) => ArrayBufferView;
    return { ...node, data: new Ctor(bytes.buffer) } as T;
  };
  const cloneLayers = (children?: AgPsdLayer[]): AgPsdLayer[] | undefined =>
    children?.map((child) => ({
      ...child,
      imageData: cloneData(child.imageData as { data?: ArrayBufferView } | undefined) as AgPsdLayer['imageData'],
      mask: child.mask
        ? {
            ...child.mask,
            imageData: cloneData(
              child.mask.imageData as { data?: ArrayBufferView } | undefined
            ) as NonNullable<AgPsdLayer['mask']>['imageData'],
          }
        : child.mask,
      children: cloneLayers(child.children),
    }));
  return {
    ...psd,
    imageData: cloneData(psd.imageData as { data?: ArrayBufferView } | undefined) as Psd['imageData'],
    children: cloneLayers(psd.children),
  };
}

/**
 * Offloads heavy PSD binary parse (RLE decompression) and binary encode
 * (`writePsd`) to a dedicated Web Worker with zero-copy Transferable buffers,
 * falling back synchronously when Web Workers are unavailable.
 */
export class PsdWorkerRunner {
  private worker: Worker | null = null;
  private workerUnavailable = false;
  private workerEnabled = true;
  private pending = new Map<string, PendingPsdJob>();
  private sequence = 0;

  public static isWorkerSupported(): boolean {
    return (
      typeof Worker !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    );
  }

  public setWorkerEnabled(enabled: boolean): void {
    this.workerEnabled = enabled;
    if (!enabled) this.terminate();
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const job of this.pending.values()) {
      job.reject(new Error('PSD worker terminated'));
    }
    this.pending.clear();
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (!this.workerEnabled || this.workerUnavailable || !PsdWorkerRunner.isWorkerSupported()) {
      return null;
    }

    try {
      const worker = new Worker(new URL('./psd.worker.ts', import.meta.url), {
        type: 'module',
        name: 'photoeditooo-psd-worker',
      });

      worker.onmessage = (event: MessageEvent<PsdWorkerResponse>) => {
        const res = event.data;
        const job = this.pending.get(res.id);
        if (!job) return;
        this.pending.delete(res.id);

        if ('error' in res) {
          job.reject(new Error(res.error));
          return;
        }
        if (res.type === 'parse') {
          job.resolve({ psd: res.psd, durationMs: res.durationMs });
        } else {
          job.resolve({ buffer: res.buffer, durationMs: res.durationMs });
        }
      };

      worker.onerror = (event) => {
        const err = new Error(event.message || 'PSD worker crashed');
        this.workerUnavailable = true;
        this.worker?.terminate();
        this.worker = null;
        for (const job of this.pending.values()) {
          job.reject(err);
        }
        this.pending.clear();
      };

      this.worker = worker;
      return worker;
    } catch {
      this.workerUnavailable = true;
      return null;
    }
  }

  public async parse(
    buffer: ArrayBuffer
  ): Promise<{ psd: Psd; durationMs: number; usedWorker: boolean }> {
    const worker = this.ensureWorker();
    if (!worker) {
      const startedAt = Date.now();
      const psd = readPsd(buffer, { skipThumbnail: true });
      return { psd, durationMs: Date.now() - startedAt, usedWorker: false };
    }

    // Copy input before transfer so caller's buffer is not unexpectedly neutered on retry
    const copy = buffer.slice(0);
    const id = `psd_parse_${++this.sequence}`;
    try {
      const result = await new Promise<{ psd?: Psd; durationMs: number }>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        const req: PsdWorkerRequest = { id, type: 'parse', buffer: copy };
        worker.postMessage(req, [copy]);
      });
      if (!result.psd) throw new Error('PSD worker returned empty document');
      return { psd: result.psd, durationMs: result.durationMs, usedWorker: true };
    } catch {
      // Fail over cleanly to synchronous parse
      const startedAt = Date.now();
      const psd = readPsd(buffer, { skipThumbnail: true });
      return { psd, durationMs: Date.now() - startedAt, usedWorker: false };
    }
  }

  public async encode(
    psd: Psd
  ): Promise<{ buffer: ArrayBuffer; durationMs: number; usedWorker: boolean }> {
    const worker = this.ensureWorker();
    if (!worker) {
      const startedAt = Date.now();
      const buffer = writePsd(psd);
      return { buffer, durationMs: Date.now() - startedAt, usedWorker: false };
    }

    const id = `psd_encode_${++this.sequence}`;
    // Clone imageData buffers before transferring so the caller's `psd` is never neutered if fallback runs.
    const workerPsd = clonePsdImageData(psd);
    const transfers = collectPsdTransferBuffers(workerPsd);
    try {
      const result = await new Promise<{ buffer?: ArrayBuffer; durationMs: number }>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        const req: PsdWorkerRequest = { id, type: 'encode', psd: workerPsd };
        worker.postMessage(req, transfers);
      });
      if (!result.buffer) throw new Error('PSD worker returned empty buffer');
      return { buffer: result.buffer, durationMs: result.durationMs, usedWorker: true };
    } catch {
      const startedAt = Date.now();
      const buffer = writePsd(psd);
      return { buffer, durationMs: Date.now() - startedAt, usedWorker: false };
    }
  }
}

export const psdWorkerRunner = new PsdWorkerRunner();
