/** Downloads the engine and models of the subject tools ahead, so the first use starts at once. */
import { prefersSmallDownloads } from '../gpu/webgpuSupport';
import { mediaPipeAvailable, modelUrl, segmentEngineUrl } from './MediaPipeSegmenter';
import { loadCachedModelBuffer, prefetchEngine } from './modelCache';

const FILES = ['selfie_segmenter.tflite', 'blaze_face_short_range.tflite', 'magic_touch.tflite'];
let started = false;

/** About 10 MB, once per device. Skipped on phones and on slow or data-saver connections. */
export async function warmUpAi(): Promise<void> {
  if (started || prefersSmallDownloads() || !mediaPipeAvailable()) return;
  started = true;
  try {
    await prefetchEngine(segmentEngineUrl());
    for (const file of FILES) await loadCachedModelBuffer(modelUrl(file));
  } catch {
    // Offline: the tools download what they need, with progress, when they are used.
    started = false;
  }
}
