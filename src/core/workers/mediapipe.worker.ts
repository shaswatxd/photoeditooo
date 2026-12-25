/** Runs the MediaPipe models off the main thread. Handles one job at a time. */
import * as vision from '@mediapipe/tasks-vision';
import {
  createMediaPipeTasks,
  runtimeFiles,
  type MediaPipeTasks,
  type NormalizedPoint,
  type OnStage,
  type SegmentEngine,
} from '../ai/mediaPipeTasks';
import { loadCachedModelBuffer, prefetchEngine } from '../ai/modelCache';

export type MediaPipeJob =
  | { task: 'segment'; engine: SegmentEngine }
  | { task: 'skin' }
  | { task: 'faces' }
  | { task: 'points'; points: NormalizedPoint[] };

export interface MediaPipeRequest {
  job: MediaPipeJob;
  image: ImageBitmap;
  /** Absolute URL of the app root. */
  base: string;
}

export type MediaPipeReply =
  | { type: 'stage'; stage: Parameters<OnStage>[0] }
  | { type: 'download'; loaded: number; total: number | null }
  | { type: 'downloaded' }
  | { type: 'done'; result: unknown }
  /** `download`: the model could not be fetched, so trying again on the page is no use. */
  | { type: 'error'; error: string; download: boolean };

// MediaPipe clears this global after each model it starts, and a module that is
// imported again does not run again: keep it, or only the first model would load.
let moduleFactory: unknown;
Object.defineProperty(self, 'ModuleFactory', {
  get: () => moduleFactory,
  set: (value: unknown) => {
    if (value) moduleFactory = value;
  },
});

const post = (reply: MediaPipeReply) => self.postMessage(reply);
let tasks: MediaPipeTasks | null = null;

class DownloadError extends Error {}

function start(base: string): MediaPipeTasks {
  // MediaPipe reads every image through WebGL, also when a model runs on the CPU.
  if (!new OffscreenCanvas(1, 1).getContext('webgl2')) throw new Error('No WebGL in workers');
  const onDownload = (loaded: number, total: number | null) => post({ type: 'download', loaded, total });
  const asDownload = <T>(work: Promise<T>): Promise<T> =>
    work
      .catch((error: unknown) => {
        throw new DownloadError(String(error));
      })
      .finally(() => post({ type: 'downloaded' }));
  return createMediaPipeTasks({
    loadVision: async () => vision,
    async loadRuntime() {
      const files = runtimeFiles(base, true);
      await asDownload(prefetchEngine(files.wasmBinaryPath, onDownload));
      return files;
    },
    // Building a model's shaders holds up the graphics chip, and with it the whole
    // page, for seconds. Off the main thread the CPU is quick enough.
    delegates: ['CPU', 'GPU'],
    loadModel: (file) => asDownload(loadCachedModelBuffer(`${base}/models/${file}`, onDownload)),
  });
}

function run(job: MediaPipeJob, image: ImageBitmap, base: string): Promise<unknown> {
  tasks ??= start(base);
  const onStage: OnStage = (stage) => post({ type: 'stage', stage });
  switch (job.task) {
    case 'segment':
      return tasks.segment(image, job.engine, onStage);
    case 'skin':
      return tasks.skin(image, onStage);
    case 'faces':
      return tasks.faces(image, onStage);
    case 'points':
      return tasks.points(image, job.points, onStage);
  }
}

self.onmessage = async ({ data: { job, image, base } }: MessageEvent<MediaPipeRequest>) => {
  try {
    post({ type: 'done', result: await run(job, image, base) });
  } catch (error) {
    post({
      type: 'error',
      error: error instanceof Error ? error.message : String(error),
      download: error instanceof DownloadError,
    });
  } finally {
    image.close();
  }
};
