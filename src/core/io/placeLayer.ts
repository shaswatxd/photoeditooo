import { Layer } from '../Layer';

/** Size and position that show a whole image centred on the canvas, never upscaled. */
export function fitWithin(width: number, height: number, canvasWidth: number, canvasHeight: number) {
  const scale = Math.min(1, canvasWidth / width, canvasHeight / height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { width: w, height: h, x: Math.round((canvasWidth - w) / 2), y: Math.round((canvasHeight - h) / 2) };
}

/** Prepares an imported image for insertion into an existing document. */
export function placeLayerOnCanvas(layer: Layer, canvasWidth: number, canvasHeight: number): Layer {
  const box = fitWithin(layer.width, layer.height, canvasWidth, canvasHeight);
  if (box.width === layer.width && box.height === layer.height) {
    layer.x = box.x;
    layer.y = box.y;
    return layer;
  }
  const fitted = new Layer({ name: layer.name, ...box });
  fitted.ctx.imageSmoothingQuality = 'high';
  fitted.ctx.drawImage(layer.canvas, 0, 0, box.width, box.height);
  return fitted;
}
