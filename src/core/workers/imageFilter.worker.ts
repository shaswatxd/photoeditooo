/// <reference lib="webworker" />
import { runFilterRequest, ImageJobRequest, ImageJobResponse } from './filterJob';

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<ImageJobRequest>) => {
  const request = event.data;
  try {
    const result = runFilterRequest(request);
    const response: ImageJobResponse = result;
    workerScope.postMessage(response, [result.buffer]);
  } catch (err: unknown) {
    const response: ImageJobResponse = {
      id: request.id,
      error: err instanceof Error && err.message ? err.message : 'Image processing failed',
    };
    workerScope.postMessage(response);
  }
};
