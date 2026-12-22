/**
 * Runs Depth Anything V2 Small (Apache-2.0, see public/models) off the main
 * thread. Takes a normalized planar RGB image and returns relative inverse
 * depth at the same size. The session stays loaded between requests.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

// Served from our own origin: the CSP blocks the runtime's default CDN.
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
// Threads need cross-origin isolation, which the site does not turn on.
ort.env.wasm.numThreads = 1;

export interface DepthRequest {
  /** Sent with the first request only; later requests reuse the loaded session. */
  model?: Uint8Array;
  /** Planar RGB, 3×height×width, ImageNet-normalized. */
  image: Float32Array;
  width: number;
  height: number;
}

export type DepthResponse = { ok: true; depth: Float32Array } | { ok: false; error: string };

let session: ort.InferenceSession | null = null;

self.onmessage = async (event: MessageEvent<DepthRequest>) => {
  const { model, image, width, height } = event.data;
  let reply: DepthResponse;
  try {
    if (!session) {
      if (!model) throw new Error('The AI model is not loaded');
      session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    }
    const out = await session.run({ pixel_values: new ort.Tensor('float32', image, [1, 3, height, width]) });
    reply = { ok: true, depth: new Float32Array(out[session.outputNames[0]].data as Float32Array) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply, reply.ok ? [reply.depth.buffer] : []);
};
