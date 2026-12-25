/** Blurs one image by depth off the main thread. */
import { blurByDepth, type DepthBlurJob } from '../ai/depthMaps';

export type DepthBlurReply = { done: number; total: number } | { pixels: Uint8ClampedArray<ArrayBuffer> };

self.onmessage = ({ data }: MessageEvent<DepthBlurJob>) => {
  const pixels = blurByDepth(data, (done, total) => self.postMessage({ done, total } satisfies DepthBlurReply));
  self.postMessage({ pixels } satisfies DepthBlurReply, { transfer: [pixels.buffer] });
};
