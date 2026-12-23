import type { Rect } from '../../types/editor';

/** Dims everything outside the crop box and draws its grid, corners and edge grips. */
export function drawCropBox(ctx: CanvasRenderingContext2D, box: Rect, zoom: number, dragging: boolean): void {
  const px = 1 / zoom;
  const { x, y, width: w, height: h } = box;
  ctx.save();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.rect(-1e5, -1e5, 2e5, 2e5);
  ctx.rect(x, y, w, h);
  ctx.fill('evenodd');

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = px;
  ctx.beginPath();
  for (const part of [1 / 3, 2 / 3]) {
    ctx.moveTo(x + w * part, y);
    ctx.lineTo(x + w * part, y + h);
    ctx.moveTo(x, y + h * part);
    ctx.lineTo(x + w, y + h * part);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.strokeRect(x, y, w, h);

  // Grips sit on the line; a dark rim keeps them visible on a white photo.
  const arm = Math.min(18 * px, w / 3, h / 3);
  const grips = () => {
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [
      [x, y, 1, 1],
      [x + w, y, -1, 1],
      [x + w, y + h, -1, -1],
      [x, y + h, 1, -1],
    ]) {
      ctx.moveTo(cx + dx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * arm);
    }
    if (w * zoom > 90) {
      for (const cy of [y, y + h]) {
        ctx.moveTo(x + w / 2 - arm / 2, cy);
        ctx.lineTo(x + w / 2 + arm / 2, cy);
      }
    }
    if (h * zoom > 90) {
      for (const cx of [x, x + w]) {
        ctx.moveTo(cx, y + h / 2 - arm / 2);
        ctx.lineTo(cx, y + h / 2 + arm / 2);
      }
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 6 * px;
  grips();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5 * px;
  grips();

  if (dragging) {
    const label = `${Math.round(w)} × ${Math.round(h)}`;
    ctx.font = `600 ${12 * px}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pill = ctx.measureText(label).width + 16 * px;
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(x + w / 2 - pill / 2, cy - 11 * px, pill, 22 * px);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w / 2, cy);
  }
  ctx.restore();
}
