/// <reference lib="webworker" />
/**
 * heic2any expects a page: it keeps its decoder on `window` and makes the PNG with
 * `document.createElement('canvas')`. This gives it both inside a worker, backed by
 * OffscreenCanvas. It must be imported before heic2any.
 */
interface CanvasWithToBlob extends OffscreenCanvas {
  toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

const scope = self as unknown as Record<string, unknown>;

if (typeof scope.window === 'undefined') scope.window = scope;

if (typeof scope.document === 'undefined') {
  scope.document = {
    createElement(tag: string): CanvasWithToBlob | null {
      if (tag !== 'canvas') return null;
      const canvas = new OffscreenCanvas(1, 1) as CanvasWithToBlob;
      canvas.toBlob = (callback, type, quality) => {
        canvas.convertToBlob({ type, quality }).then(callback, () => callback(null));
      };
      return canvas;
    },
  };
}
