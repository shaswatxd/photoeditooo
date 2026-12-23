import { useEffect, useRef, useState } from 'react';
import type { Layer } from '../../core/Layer';
import type { Point, ToolType } from '../../types/editor';

const PAINT_TOOLS: ToolType[] = [
  'brush', 'eraser', 'clone-stamp', 'history-brush', 'healing', 'dodge', 'burn', 'sponge', 'blur', 'sharpen', 'smudge',
];

/** True for a moment after the active tool's size changes. */
export function useSizePreview(tool: ToolType, size: number): boolean {
  const [shown, setShown] = useState(false);
  const last = useRef({ tool, size });
  useEffect(() => {
    const before = last.current;
    last.current = { tool, size };
    if (before.tool !== tool || before.size === size || !PAINT_TOOLS.includes(tool)) return;
    setShown(true);
    const timer = setTimeout(() => setShown(false), 900);
    return () => clearTimeout(timer);
  }, [tool, size]);
  return shown;
}

/** The brush outline, readable on light and dark. A tiny brush gets a cross so it can be found. */
export function drawBrushRing(ctx: CanvasRenderingContext2D, at: Point, radius: number, zoom: number): void {
  ctx.save();
  const trace = () => {
    ctx.beginPath();
    ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
    if (radius * zoom < 3) {
      const near = 5 / zoom, far = 10 / zoom;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(at.x + dx * near, at.y + dy * near);
        ctx.lineTo(at.x + dx * far, at.y + dy * far);
      }
    }
  };
  trace();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.lineWidth = 2.6 / zoom;
  ctx.stroke();
  trace();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2 / zoom;
  ctx.stroke();
  ctx.restore();
}

interface CloneOverlay {
  clone: { source: (Point & { docId: string }) | null; offset: Point | null; picking: boolean };
  docId: string;
  cursor: Point;
  painting: boolean;
  radius: number;
  zoom: number;
  aligned: boolean;
  /** Layer whose pixels are previewed in the brush; null shows only the source mark. */
  layer: Layer | null;
}

/** Marks where the clone stamp copies from and, before painting, shows the copy inside the brush. */
export function drawCloneSource(ctx: CanvasRenderingContext2D, o: CloneOverlay): void {
  const { source, offset, picking } = o.clone;
  if (!source || source.docId !== o.docId || picking) return;
  const fixed = offset && (o.aligned || o.painting) ? offset : null;
  const at = fixed ? { x: o.cursor.x + fixed.x, y: o.cursor.y + fixed.y } : source;

  if (o.layer && !o.painting) {
    const dx = Math.round(at.x - o.cursor.x), dy = Math.round(at.y - o.cursor.y);
    ctx.save();
    ctx.beginPath();
    ctx.arc(o.cursor.x, o.cursor.y, o.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.8;
    ctx.drawImage(o.layer.canvas, o.layer.x - dx, o.layer.y - dy);
    ctx.restore();
  }

  const arm = 7 / o.zoom;
  ctx.save();
  for (const [color, width] of [['rgba(0, 0, 0, 0.8)', 3.5], ['#ffffff', 1.5]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / o.zoom;
    ctx.beginPath();
    ctx.moveTo(at.x - arm, at.y);
    ctx.lineTo(at.x + arm, at.y);
    ctx.moveTo(at.x, at.y - arm);
    ctx.lineTo(at.x, at.y + arm);
    ctx.stroke();
  }
  ctx.restore();
}
