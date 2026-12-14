/**
 * Runs the MI-GAN inpainting model off the main thread, so the editor stays usable
 * while it works. Takes a 512×512 image and mask, returns the filled 512×512 image.
 * The model session stays loaded between requests, so only the first one sends
 * the model and pays for starting it.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

// Served from our own origin: the CSP blocks the runtime's default CDN.
ort.env.wasm.wasmPaths = { wasm: wasmUrl };
// Threads need cross-origin isolation, which the site does not turn on.
ort.env.wasm.numThreads = 1;

export interface MiganRequest {
  /** Sent with the first request only; later requests reuse the loaded session. */
  model?: Uint8Array;
  /** Planar RGB, 3×512×512. */
  image: Uint8Array;
  /** 512×512; 255 keeps a pixel, 0 fills it. */
  mask: Uint8Array;
}

export type MiganResponse = { ok: true; image: Uint8Array } | { ok: false; error: string };

let session: ort.InferenceSession | null = null;

self.onmessage = async (event: MessageEvent<MiganRequest>) => {
  const { model, image, mask } = event.data;
  let reply: MiganResponse;
  try {
    if (!session) {
      if (!model) throw new Error('The AI model is not loaded');
      session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    }
    const out = await session.run({
      image: new ort.Tensor('uint8', image, [1, 3, 512, 512]),
      mask: new ort.Tensor('uint8', mask, [1, 1, 512, 512]),
    });
    reply = { ok: true, image: new Uint8Array(out[session.outputNames[0]].data as Uint8Array) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply, reply.ok ? [reply.image.buffer] : []);
};
