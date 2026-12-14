/// <reference lib="webworker" />
import { readPsd, writePsd, type Psd, type Layer as AgPsdLayer } from 'ag-psd';

export type PsdWorkerRequest =
  | { id: string; type: 'parse'; buffer: ArrayBuffer }
  | { id: string; type: 'encode'; psd: Psd };

export type PsdWorkerResponse =
  | { id: string; type: 'parse'; psd: Psd; durationMs: number }
  | { id: string; type: 'encode'; buffer: ArrayBuffer; durationMs: number }
  | { id: string; error: string };

function collectImageDataBuffers(psd: Psd): ArrayBuffer[] {
  const seen = new Set<ArrayBuffer>();

  const add = (data?: { data?: Uint8ClampedArray | Uint8Array | Uint16Array | Float32Array }) => {
    const buf = data?.data?.buffer;
    if (buf instanceof ArrayBuffer && buf.byteLength > 0) {
      seen.add(buf);
    }
  };

  add(psd.imageData as { data?: Uint8ClampedArray } | undefined);

  const walk = (children?: AgPsdLayer[]) => {
    if (!children) return;
    for (const child of children) {
      add(child.imageData as { data?: Uint8ClampedArray } | undefined);
      add(child.mask?.imageData as { data?: Uint8ClampedArray } | undefined);
      if (child.children) walk(child.children);
    }
  };

  walk(psd.children);
  return Array.from(seen);
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<PsdWorkerRequest>) => {
  const req = event.data;
  const startedAt = Date.now();

  try {
    if (req.type === 'parse') {
      const psd = readPsd(req.buffer, { skipThumbnail: true, useImageData: true });
      const transfers = collectImageDataBuffers(psd);
      const response: PsdWorkerResponse = {
        id: req.id,
        type: 'parse',
        psd,
        durationMs: Date.now() - startedAt,
      };
      workerScope.postMessage(response, transfers);
      return;
    }

    if (req.type === 'encode') {
      const buffer = writePsd(req.psd);
      const response: PsdWorkerResponse = {
        id: req.id,
        type: 'encode',
        buffer,
        durationMs: Date.now() - startedAt,
      };
      workerScope.postMessage(response, [buffer]);
    }
  } catch (err: unknown) {
    const response: PsdWorkerResponse = {
      id: req.id,
      error: err instanceof Error ? err.message : 'PSD worker operation failed',
    };
    workerScope.postMessage(response);
  }
};
