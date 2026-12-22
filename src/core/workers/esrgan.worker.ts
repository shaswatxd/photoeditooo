/**
 * Runs the Real-ESRGAN 4× upscaler (realesr-general-x4v3, BSD-3 licence, see
 * public/models) off the main thread. Takes one planar RGB tile in 0..1 and
 * returns it four times larger. The session stays loaded between tiles.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

// Served from our own origin: the CSP blocks the runtime's default CDN.
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
// Threads need cross-origin isolation, which the site does not turn on.
ort.env.wasm.numThreads = 1;

export interface EsrganRequest {
  /** Sent with the first request only; later requests reuse the loaded session. */
  model?: Uint8Array;
  /** Planar RGB, 3×height×width, values 0..1. */
  tile: Float32Array;
  width: number;
  height: number;
}

export type EsrganResponse = { ok: true; tile: Float32Array } | { ok: false; error: string };

let session: ort.InferenceSession | null = null;

self.onmessage = async (event: MessageEvent<EsrganRequest>) => {
  const { model, tile, width, height } = event.data;
  let reply: EsrganResponse;
  try {
    if (!session) {
      if (!model) throw new Error('The AI model is not loaded');
      session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    }
    const out = await session.run({ input: new ort.Tensor('float32', tile, [1, 3, height, width]) });
    reply = { ok: true, tile: new Float32Array(out[session.outputNames[0]].data as Float32Array) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply, reply.ok ? [reply.tile.buffer] : []);
};
