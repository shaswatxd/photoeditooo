/// <reference lib="webworker" />
/**
 * Turns a HEIC photo into a PNG off the main thread.
 *
 * heic2any's libheif build compiles functions with `new Function` when it starts, which
 * the page's Content-Security-Policy forbids, so on the page it never starts and the
 * file never opens. A worker loaded from its own URL is governed by the CSP sent with
 * that URL (vercel.json gives this file one that allows it), and libheif's own worker,
 * which heic2any starts from here, inherits it. The page keeps its strict policy.
 */
import './heicWorkerShim';
import heic2any from 'heic2any';

export interface HeicWorkerRequest {
  id: number;
  blob: Blob;
}

export type HeicWorkerResponse =
  | { id: number; png: Blob; extraImages: number }
  | { id: number; error: string };

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return String(error);
}

workerScope.onmessage = async (event: MessageEvent<HeicWorkerRequest>) => {
  const { id, blob } = event.data;
  try {
    const result = await heic2any({ blob, toType: 'image/png', multiple: true });
    const list = Array.isArray(result) ? result : [result];
    if (list.length === 0) throw new Error('This HEIC file has no image in it.');
    const response: HeicWorkerResponse = { id, png: list[0], extraImages: list.length - 1 };
    workerScope.postMessage(response);
  } catch (error) {
    const response: HeicWorkerResponse = { id, error: describe(error) };
    workerScope.postMessage(response);
  }
};
