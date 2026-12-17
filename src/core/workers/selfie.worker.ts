/**
 * Runs the person segmentation model (MediaPipe's selfie segmenter, converted to
 * ONNX) on the CPU, off the main thread. Used when MediaPipe itself cannot run,
 * because it needs WebGL. Takes a 256×256 RGB image (0..1, channels last) and
 * returns the person confidence for each of its pixels.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

// Served from our own origin: the CSP blocks the runtime's default CDN.
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
// Threads need cross-origin isolation, which the site does not turn on.
ort.env.wasm.numThreads = 1;

export interface SelfieRequest {
  /** Sent with the first request only; later requests reuse the loaded session. */
  model?: Uint8Array;
  /** 1×256×256×3, values 0..1. */
  input: Float32Array;
}

export type SelfieResponse = { ok: true; confidence: Float32Array } | { ok: false; error: string };

let session: ort.InferenceSession | null = null;

self.onmessage = async (event: MessageEvent<SelfieRequest>) => {
  const { model, input } = event.data;
  let reply: SelfieResponse;
  try {
    if (!session) {
      if (!model) throw new Error('The AI model is not loaded');
      session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    }
    const out = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 256, 256, 3]),
    });
    reply = { ok: true, confidence: new Float32Array(out[session.outputNames[0]].data as Float32Array) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply, reply.ok ? [reply.confidence.buffer] : []);
};
