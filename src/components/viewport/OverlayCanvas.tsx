import React, { useRef, useEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Point, Rect } from '../../types/editor';
import { evaluateWarpSurface } from '../../core/transform/warpGrid';
import { PenTool } from '../../core/tools/PenTool';
import { getCustomShape } from '../../utils/customShapes';
import { useCloneSourceStore } from '../../store/useCloneSourceStore';
import { toolSize } from '../../utils/brushSize';
import { drawCropBox } from './cropOverlay';
import { drawBrushRing, drawCloneSource, useSizePreview } from './brushOverlay';

interface OverlayCanvasProps {
  cursorPos: Point | null;
  cropRect: Rect | null;
  /** How far the selection outline is being dragged. */
  selectionOffset: Point | null;
  /** What a Quick selection stroke has picked so far. */
  strokePreview: HTMLCanvasElement | null;
  dragSelectionRect: Rect | null;
  lassoPoints?: Point[];
  startPoint?: Point | null;
  gradientLine?: { start: Point; end: Point } | null;
}

export const OverlayCanvas: React.FC<OverlayCanvasProps> = ({
  cursorPos,
  cropRect,
  selectionOffset,
  strokePreview,
  dragSelectionRect,
  lassoPoints = [],
  startPoint = null,
  gradientLine = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { activeTool, toolOptions, zoom, pan, selectionMask, transformState, guides, activeSmartGuides, quickMaskMode, quickMaskCanvas, paths, activePathId, document: doc, beforeAfterMode, beforeAfterSplit, activeLayerId } = useEditorStore();
  const cloneSource = useCloneSourceStore();
  const sizePreview = useSizePreview(activeTool, toolSize(activeTool, toolOptions));
  // The selection mask is changed in place, so its reference never tells the
  // draw loop that a selection appeared (Select subject, magic wand, Select
  // all from a menu). This flag does, and the outline shows with every tool.
  const selectionShown = selectionMask.hasSelection();

  const stateRef = useRef({
    cursorPos,
    cropRect,
    selectionOffset,
    strokePreview,
    dragSelectionRect,
    lassoPoints,
    startPoint,
    gradientLine,
    activeTool,
    toolOptions,
    zoom,
    pan,
    selectionMask,
    transformState,
    guides,
    activeSmartGuides,
    quickMaskMode,
    quickMaskCanvas,
    paths,
    activePathId,
    doc,
    beforeAfterMode,
    beforeAfterSplit,
    activeLayerId,
    cloneSource,
    sizePreview,
  });

  useEffect(() => {
    stateRef.current = {
      cursorPos,
      cropRect,
      selectionOffset,
      strokePreview,
      dragSelectionRect,
      lassoPoints,
      startPoint,
      gradientLine,
      activeTool,
      toolOptions,
      zoom,
      pan,
      selectionMask,
      transformState,
      guides,
      activeSmartGuides,
      quickMaskMode,
      quickMaskCanvas,
      paths,
      activePathId,
      doc,
      beforeAfterMode,
      beforeAfterSplit,
      activeLayerId,
      cloneSource,
      sizePreview,
    };
  }, [cursorPos, cropRect, selectionOffset, strokePreview, dragSelectionRect, lassoPoints, startPoint, gradientLine, activeTool, toolOptions, zoom, pan, selectionMask, transformState, guides, activeSmartGuides, quickMaskMode, quickMaskCanvas, paths, activePathId, doc, beforeAfterMode, beforeAfterSplit, activeLayerId, cloneSource, sizePreview]);

  /** Counts size changes: a resized canvas is blank, so its handles must be drawn again. */
  const [resizes, setResizes] = useState(0);

  // Keep canvas buffer matching parent container size with HiDPI / Retina resolution
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    const updateSize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      const targetW = Math.max(1, Math.floor(w * dpr));
      const targetH = Math.max(1, Math.floor(h * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        setResizes((n) => n + 1);
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let animId: number | null = null;
    let offset = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const state = stateRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      // HiDPI crisp coordinate space scaling
      ctx.scale(dpr, dpr);

      ctx.translate(state.pan.x, state.pan.y);
      ctx.scale(state.zoom, state.zoom);

      const hasSelection = state.selectionMask.hasSelection();
      if (hasSelection) {
        offset = (offset + 0.35) % 8;
      }

      // 0. Draw Quick Mask Mode Ruby Red Translucent Overlay
      if (state.quickMaskMode && state.quickMaskCanvas) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.drawImage(state.quickMaskCanvas, 0, 0);
        ctx.restore();
      }

      // 1. Draw Active Selection (Marching Ants) - supports Rect, Ellipse, Lasso
      // Hide static marching ants during selection-content Free Transform
      if (hasSelection && (!state.transformState?.active || state.transformState?.target === 'selection-bounds')) {
        const mask = state.selectionMask;
        ctx.save();
        if (state.selectionOffset) ctx.translate(state.selectionOffset.x, state.selectionOffset.y);

        const drawSelectionPath = () => {
          ctx.beginPath();
          if (mask.type === 'ellipse' && mask.rect) {
            const cx = mask.rect.x + mask.rect.width / 2;
            const cy = mask.rect.y + mask.rect.height / 2;
            const rx = Math.max(0, mask.rect.width / 2);
            const ry = Math.max(0, mask.rect.height / 2);
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          } else if (mask.type === 'lasso' && mask.points.length > 2) {
            ctx.moveTo(mask.points[0].x, mask.points[0].y);
            for (let i = 1; i < mask.points.length; i++) {
              ctx.lineTo(mask.points[i].x, mask.points[i].y);
            }
            ctx.closePath();
          } else if (mask.rect) {
            ctx.rect(mask.rect.x, mask.rect.y, mask.rect.width, mask.rect.height);
          }
        };

        // A pixel mask (Select subject, magic wand, color range, inverted or
        // combined selections) shows its own outline, not its bounding box.
        const maskOutline = mask.type === 'mask' ? mask.getMaskOutlinePath() : null;
        const maskArea = mask.type === 'mask' ? mask.getMaskAreaPath() : null;

        // Subtle translucent selection fill for instant visual clarity
        ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
        if (maskArea && mask.rect) {
          ctx.translate(mask.rect.x, mask.rect.y);
          ctx.fill(maskArea);
          ctx.translate(-mask.rect.x, -mask.rect.y);
        } else if (!maskOutline) {
          drawSelectionPath();
          ctx.fill();
        }

        const strokeSelection = () => {
          if (maskOutline) ctx.stroke(maskOutline);
          else {
            drawSelectionPath();
            ctx.stroke();
          }
        };

        // High-contrast dual-stroke (Solid dark under-stroke + Animated bright marching ants)
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([]);
        strokeSelection();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        ctx.lineDashOffset = -offset / state.zoom;
        strokeSelection();

        ctx.restore();
      }

      if (state.strokePreview?.width) ctx.drawImage(state.strokePreview, 0, 0);

      // 2. Draw Live In-progress Selection / Shape Drag
      if (
        (state.activeTool === 'healing' ||
          (state.activeTool === 'remove-object' && state.toolOptions.removeObjectMode === 'brush')) &&
        state.lassoPoints &&
        state.lassoPoints.length >= 1
      ) {
        // The painted area: red for what will be removed, light for what will be healed.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
        for (let i = 1; i < state.lassoPoints.length; i++) {
          ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
        }
        if (state.lassoPoints.length === 1) ctx.lineTo(state.lassoPoints[0].x + 0.01, state.lassoPoints[0].y);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = toolSize(state.activeTool, state.toolOptions);
        ctx.strokeStyle = state.activeTool === 'healing' ? 'rgba(125, 211, 252, 0.4)' : 'rgba(239, 68, 68, 0.45)';
        ctx.stroke();
        ctx.restore();
      } else if (state.activeTool === 'remove-object' && state.lassoPoints && state.lassoPoints.length >= 2) {
        // The area to remove: a red tint inside the loop, outlined, so it reads as
        // "this goes" rather than as a selection.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
        for (let i = 1; i < state.lassoPoints.length; i++) {
          ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2 / state.zoom;
        ctx.stroke();
        ctx.restore();
      }

      if (state.activeTool === 'lasso' && state.lassoPoints && state.lassoPoints.length >= 1) {
        // Draw live lasso trail (supports freehand, polygonal rubber-band, and magnetic)
        const isPoly = state.toolOptions.lassoMode === 'polygonal';
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
        for (let i = 1; i < state.lassoPoints.length; i++) {
          ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
        }
        if (isPoly && state.cursorPos) {
          ctx.lineTo(state.cursorPos.x, state.cursorPos.y);
        }
        ctx.stroke();

        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        ctx.beginPath();
        ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
        for (let i = 1; i < state.lassoPoints.length; i++) {
          ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
        }
        if (isPoly && state.cursorPos) {
          ctx.lineTo(state.cursorPos.x, state.cursorPos.y);
        }
        ctx.stroke();

        if (isPoly) {
          ctx.setLineDash([]);
          const r = 3.5 / state.zoom;
          for (let i = 0; i < state.lassoPoints.length; i++) {
            const pt = state.lassoPoints[i];
            ctx.fillStyle = i === 0 ? '#10b981' : '#ffffff';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2 / state.zoom;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (state.activeTool === 'shape-line' && state.startPoint && state.cursorPos) {
        // Draw live line drag
        ctx.save();
        ctx.strokeStyle = state.toolOptions.shapeStrokeColor || '#3b82f6';
        ctx.lineWidth = Math.max(1, state.toolOptions.shapeStrokeWidth || 2) / state.zoom;
        ctx.beginPath();
        ctx.moveTo(state.startPoint.x, state.startPoint.y);
        ctx.lineTo(state.cursorPos.x, state.cursorPos.y);
        ctx.stroke();
        ctx.restore();
      } else if (state.dragSelectionRect) {
        const ds = state.dragSelectionRect;
        ctx.save();

        const isEllipse = state.activeTool === 'marquee-ellipse' || state.activeTool === 'shape-ellipse';
        const isCustom = state.activeTool === 'shape-custom';
        const normX = ds.width < 0 ? ds.x + ds.width : ds.x;
        const normY = ds.height < 0 ? ds.y + ds.height : ds.y;
        const normW = Math.abs(ds.width);
        const normH = Math.abs(ds.height);

        // 1. Translucent fill for crystal clear visibility against any background
        ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
        if (isCustom) {
          ctx.beginPath();
          const shape = getCustomShape(state.toolOptions.customShapeId);
          shape.draw(ctx, normX, normY, normW, normH);
          ctx.fill();
        } else if (isEllipse) {
          const cx = normX + normW / 2;
          const cy = normY + normH / 2;
          const rx = normW / 2;
          const ry = normH / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(normX, normY, normW, normH);
        }

        // 2. High-contrast solid dark outer outline
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([]);
        if (isCustom) {
          ctx.beginPath();
          const shape = getCustomShape(state.toolOptions.customShapeId);
          shape.draw(ctx, normX, normY, normW, normH);
          ctx.stroke();
        } else if (isEllipse) {
          const cx = normX + normW / 2;
          const cy = normY + normH / 2;
          const rx = normW / 2;
          const ry = normH / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(normX, normY, normW, normH);
        }

        // 3. Crisp vivid blue dashed inner stroke
        ctx.strokeStyle = '#38bdf8'; // crisp light sky blue
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        if (isCustom) {
          ctx.beginPath();
          const shape = getCustomShape(state.toolOptions.customShapeId);
          shape.draw(ctx, normX, normY, normW, normH);
          ctx.stroke();
        } else if (isEllipse) {
          const cx = normX + normW / 2;
          const cy = normY + normH / 2;
          const rx = normW / 2;
          const ry = normH / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(normX, normY, normW, normH);
        }

        // 4. Precision corner brackets (sharp & unmistakable bounds)
        if (!isEllipse && normW > 10 && normH > 10) {
          const tick = Math.min(8, normW / 4, normH / 4);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2 / state.zoom;
          ctx.setLineDash([]);
          // Top-left
          ctx.beginPath();
          ctx.moveTo(normX, normY + tick);
          ctx.lineTo(normX, normY);
          ctx.lineTo(normX + tick, normY);
          // Top-right
          ctx.moveTo(normX + normW - tick, normY);
          ctx.lineTo(normX + normW, normY);
          ctx.lineTo(normX + normW, normY + tick);
          // Bottom-left
          ctx.moveTo(normX, normY + normH - tick);
          ctx.lineTo(normX, normY + normH);
          ctx.lineTo(normX + tick, normY + normH);
          // Bottom-right
          ctx.moveTo(normX + normW - tick, normY + normH);
          ctx.lineTo(normX + normW, normY + normH);
          ctx.lineTo(normX + normW, normY + normH - tick);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 3. Draw Crop Overlay Box & Thirds Grid
      if (state.activeTool === 'crop' && state.cropRect) {
        drawCropBox(ctx, state.cropRect, state.zoom, state.startPoint !== null);
      }

      // 4. Draw Brush / Eraser / Clone Stamp / Healing / Dodge / Burn / Blur / Sharpen / Smudge Circle Cursor
      if (
        state.cursorPos &&
        (state.activeTool === 'brush' ||
          state.activeTool === 'eraser' ||
          state.activeTool === 'clone-stamp' ||
          state.activeTool === 'history-brush' ||
          state.activeTool === 'healing' ||
          state.activeTool === 'quick-selection' ||
          state.activeTool === 'dodge' ||
          state.activeTool === 'burn' ||
          state.activeTool === 'sponge' ||
          state.activeTool === 'blur' ||
          state.activeTool === 'sharpen' ||
          state.activeTool === 'smudge' ||
          (state.activeTool === 'remove-object' && state.toolOptions.removeObjectMode === 'brush'))
      ) {
        const size = toolSize(state.activeTool, state.toolOptions);
        if (state.activeTool === 'clone-stamp') {
          const { layers } = useEditorStore.getState();
          drawCloneSource(ctx, {
            clone: state.cloneSource,
            docId: state.doc.id,
            cursor: state.cursorPos,
            painting: state.startPoint !== null,
            radius: size / 2,
            zoom: state.zoom,
            aligned: state.toolOptions.cloneAligned ?? true,
            layer:
              (state.toolOptions.cloneSample ?? 'current') === 'current'
                ? layers.find((l) => l.id === state.activeLayerId) ?? null
                : null,
          });
        }
        drawBrushRing(ctx, state.cursorPos, size / 2, state.zoom);
      } else if (state.sizePreview) {
        // The size is being changed away from the canvas (a slider, or on a phone):
        // show it in the middle of the view.
        const view = canvas.getBoundingClientRect();
        drawBrushRing(
          ctx,
          { x: (view.width / 2 - state.pan.x) / state.zoom, y: (view.height / 2 - state.pan.y) / state.zoom },
          toolSize(state.activeTool, state.toolOptions) / 2,
          state.zoom
        );
      }

      // 4b. Draw Ruler Guides (Dashed Cyan Lines)
      if (state.guides && state.guides.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#00d2ff';
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);

        for (const guide of state.guides) {
          ctx.beginPath();
          if (guide.type === 'h') {
            ctx.moveTo(-10000, guide.pos);
            ctx.lineTo(20000, guide.pos);
          } else {
            ctx.moveTo(guide.pos, -10000);
            ctx.lineTo(guide.pos, 20000);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4c. Draw Dynamic Smart Alignment Guides & Pixel Distance Badges (Magenta #ec4899)
      if (state.activeSmartGuides && state.activeSmartGuides.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 1.2 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 2 / state.zoom]);

        for (const guide of state.activeSmartGuides) {
          ctx.beginPath();
          if (guide.type === 'h') {
            ctx.moveTo(-10000, guide.pos);
            ctx.lineTo(20000, guide.pos);
          } else {
            ctx.moveTo(guide.pos, -10000);
            ctx.lineTo(guide.pos, 20000);
          }
          ctx.stroke();

          // Figma-style pixel distance measurement badge
          if (
            guide.measureLabel &&
            guide.measureFrom !== undefined &&
            guide.measureTo !== undefined &&
            Math.abs(guide.measureTo - guide.measureFrom) > 2
          ) {
            ctx.save();
            ctx.setLineDash([]);
            ctx.strokeStyle = '#f43f5e';
            ctx.lineWidth = 1.5 / state.zoom;
            ctx.beginPath();
            if (guide.type === 'h') {
              ctx.moveTo(guide.measureFrom, guide.pos);
              ctx.lineTo(guide.measureTo, guide.pos);
            } else {
              ctx.moveTo(guide.pos, guide.measureFrom);
              ctx.lineTo(guide.pos, guide.measureTo);
            }
            ctx.stroke();

            const mid = (guide.measureFrom + guide.measureTo) / 2;
            const bx = guide.type === 'h' ? mid : guide.pos + 24 / state.zoom;
            const by = guide.type === 'h' ? guide.pos - 14 / state.zoom : mid;
            const bw = 42 / state.zoom;
            const bh = 16 / state.zoom;

            ctx.fillStyle = '#ec4899';
            ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);
            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.max(8, Math.round(9.5 / state.zoom))}px Inter, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(guide.measureLabel, bx, by);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 4d. Draw Brush Symmetry Axes Guidelines when active
      if (
        state.activeTool === 'brush' &&
        state.toolOptions.brushSymmetry &&
        state.toolOptions.brushSymmetry !== 'off' &&
        state.doc
      ) {
        const sym = state.toolOptions.brushSymmetry;
        const cx = state.doc.width / 2;
        const cy = state.doc.height / 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.75)';
        ctx.lineWidth = 1.2 / state.zoom;
        ctx.setLineDash([6 / state.zoom, 4 / state.zoom]);

        if (sym === 'vertical' || sym === 'quad') {
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, state.doc.height);
          ctx.stroke();
        }
        if (sym === 'horizontal' || sym === 'quad') {
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(state.doc.width, cy);
          ctx.stroke();
        }
        if (sym === 'radial-6') {
          const r = Math.hypot(cx, cy);
          for (let i = 0; i < 3; i++) {
            const angle = (i * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(cx - Math.cos(angle) * r, cy - Math.sin(angle) * r);
            ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 5. Draw Free Transform, On-Canvas Perspective, or Warp Grid Overlay
      if (state.transformState && state.transformState.active) {
        const ts = state.transformState;

        if (ts.mode === 'perspective' && ts.quad) {
          const [p0, p1, p2, p3] = ts.quad;
          ctx.save();

          // 3x3 perspective subdivision grid lines inside quad
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1 / state.zoom;
          ctx.setLineDash([]);
          for (let i = 1; i <= 2; i++) {
            const t = i / 3;
            const top = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t };
            const bot = { x: p3.x + (p2.x - p3.x) * t, y: p3.y + (p2.y - p3.y) * t };
            ctx.beginPath();
            ctx.moveTo(top.x, top.y);
            ctx.lineTo(bot.x, bot.y);
            ctx.stroke();

            const left = { x: p0.x + (p3.x - p0.x) * t, y: p0.y + (p3.y - p0.y) * t };
            const right = { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
            ctx.beginPath();
            ctx.moveTo(left.x, left.y);
            ctx.lineTo(right.x, right.y);
            ctx.stroke();
          }

          // Quad border (high-contrast black + dashed cyan)
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.6 / state.zoom;
          ctx.stroke();

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4 / state.zoom;
          ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
          ctx.stroke();
          ctx.setLineDash([]);

          // 4 draggable corner handles
          const handleR = 5.5 / state.zoom;
          for (const pt of ts.quad) {
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.8 / state.zoom;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, handleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        } else if (ts.mode === 'warp' && ts.warpGrid) {
          const grid = ts.warpGrid;
          const samples = 24;
          ctx.save();

          // Smooth curved horizontal grid lines
          for (let r = 0; r <= grid.rows; r++) {
            const v = r / grid.rows;
            const isBorder = r === 0 || r === grid.rows;
            ctx.beginPath();
            for (let s = 0; s <= samples; s++) {
              const pt = evaluateWarpSurface(grid, s / samples, v);
              if (s === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle = isBorder ? '#38bdf8' : 'rgba(56, 189, 248, 0.5)';
            ctx.lineWidth = (isBorder ? 1.5 : 1) / state.zoom;
            ctx.stroke();
          }

          // Smooth curved vertical grid lines
          for (let c = 0; c <= grid.cols; c++) {
            const u = c / grid.cols;
            const isBorder = c === 0 || c === grid.cols;
            ctx.beginPath();
            for (let s = 0; s <= samples; s++) {
              const pt = evaluateWarpSurface(grid, u, s / samples);
              if (s === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle = isBorder ? '#38bdf8' : 'rgba(56, 189, 248, 0.5)';
            ctx.lineWidth = (isBorder ? 1.5 : 1) / state.zoom;
            ctx.stroke();
          }

          // Control point handles (squares on corners, circles on edge/interior)
          const cornerHalf = 5 / state.zoom;
          const nodeR = 4.2 / state.zoom;
          for (let r = 0; r <= grid.rows; r++) {
            for (let c = 0; c <= grid.cols; c++) {
              const pt = grid.points[r * (grid.cols + 1) + c];
              const isCorner = (r === 0 || r === grid.rows) && (c === 0 || c === grid.cols);
              ctx.fillStyle = isCorner ? '#ffffff' : '#e0f2fe';
              ctx.strokeStyle = '#0284c7';
              ctx.lineWidth = 1.5 / state.zoom;
              if (isCorner) {
                ctx.fillRect(pt.x - cornerHalf, pt.y - cornerHalf, cornerHalf * 2, cornerHalf * 2);
                ctx.strokeRect(pt.x - cornerHalf, pt.y - cornerHalf, cornerHalf * 2, cornerHalf * 2);
              } else {
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
            }
          }
          ctx.restore();
        } else {
        const tw = ts.width * ts.scaleX;
        const th = ts.height * ts.scaleY;
        const cx = ts.x + tw / 2;
        const cy = ts.y + th / 2;
        const w2 = Math.abs(tw) / 2;
        const h2 = Math.abs(th) / 2;

        ctx.save();
        ctx.translate(cx, cy);
        if (ts.rotation) {
          ctx.rotate(ts.rotation);
        }

        // Bounding box border
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([]);
        ctx.strokeRect(-w2, -h2, w2 * 2, h2 * 2);

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        ctx.strokeRect(-w2, -h2, w2 * 2, h2 * 2);

        // Center crosshair
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([]);
        const chSize = 6 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(-chSize, 0);
        ctx.lineTo(chSize, 0);
        ctx.moveTo(0, -chSize);
        ctx.lineTo(0, chSize);
        ctx.stroke();

        // Rotation stem and handle
        const rotDist = 24 / state.zoom;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(0, -h2);
        ctx.lineTo(0, -h2 - rotDist);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.beginPath();
        ctx.arc(0, -h2 - rotDist, 4.5 / state.zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 8 handles (Corners & Middle edges)
        const handleHalf = 4.5 / state.zoom;
        const handlePoints = [
          { x: -w2, y: -h2 }, // NW
          { x: 0, y: -h2 },   // N
          { x: w2, y: -h2 },  // NE
          { x: w2, y: 0 },    // E
          { x: w2, y: h2 },   // SE
          { x: 0, y: h2 },    // S
          { x: -w2, y: h2 },  // SW
          { x: -w2, y: 0 },   // W
        ];

        for (const pt of handlePoints) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2 / state.zoom;
          ctx.fillRect(pt.x - handleHalf, pt.y - handleHalf, handleHalf * 2, handleHalf * 2);
          ctx.strokeRect(pt.x - handleHalf, pt.y - handleHalf, handleHalf * 2, handleHalf * 2);
        }

        // Live Dimension Tag
        const badgeW = 120 / state.zoom;
        const badgeH = 20 / state.zoom;
        const badgeY = h2 + 12 / state.zoom;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-badgeW / 2, badgeY, badgeW, badgeH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(-badgeW / 2, badgeY, badgeW, badgeH);

        ctx.fillStyle = '#ffffff';
        ctx.font = `${Math.max(9, Math.round(10 / state.zoom))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const displayW = Math.round(Math.abs(tw));
        const displayH = Math.round(Math.abs(th));
        const rotDeg = Math.round((ts.rotation * 180) / Math.PI);
        const label = rotDeg !== 0 ? `${displayW}×${displayH} (${rotDeg}°)` : `${displayW} × ${displayH} px`;
        ctx.fillText(label, 0, badgeY + badgeH / 2);

        ctx.restore();
        }
      }

      // 6. Draw Gradient Vector Line
      if (state.gradientLine) {
        const { start, end } = state.gradientLine;
        ctx.save();

        // High contrast dual-stroke vector line
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth = 3 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        // Start handle (white circle with black border)
        const handleR = 4 / state.zoom;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5 / state.zoom;

        ctx.beginPath();
        ctx.arc(start.x, start.y, handleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // End handle (white circle with black border)
        ctx.beginPath();
        ctx.arc(end.x, end.y, handleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // If radial gradient, draw faint preview radius guideline
        if (state.toolOptions.gradientType === 'radial') {
          const radius = Math.hypot(end.x - start.x, end.y - start.y);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 1 / state.zoom;
          ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
          ctx.beginPath();
          ctx.arc(start.x, start.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 7. Draw Vector Paths (Pen Tool & Active Path)
      const activePath = state.paths?.find((p) => p.id === state.activePathId);
      if (activePath && activePath.anchors.length > 0) {
        ctx.save();
        // High contrast vector path curve
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.8 / state.zoom;
        PenTool.tracePath(ctx, activePath.anchors, activePath.closed);
        ctx.stroke();

        // Draw anchors and tangent handles
        const anchorHalf = 3.5 / state.zoom;
        for (let i = 0; i < activePath.anchors.length; i++) {
          const a = activePath.anchors[i];

          // Tangent handles
          if (a.cp1 && (a.cp1.x !== a.x || a.cp1.y !== a.y)) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1 / state.zoom;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.cp1.x, a.cp1.y);
            ctx.stroke();

            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(a.cp1.x, a.cp1.y, 2.5 / state.zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          if (a.cp2 && (a.cp2.x !== a.x || a.cp2.y !== a.y)) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1 / state.zoom;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.cp2.x, a.cp2.y);
            ctx.stroke();

            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(a.cp2.x, a.cp2.y, 2.5 / state.zoom, 0, Math.PI * 2);
            ctx.fill();
          }

          // Anchor vertex square
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.5 / state.zoom;
          ctx.fillRect(a.x - anchorHalf, a.y - anchorHalf, anchorHalf * 2, anchorHalf * 2);
          ctx.strokeRect(a.x - anchorHalf, a.y - anchorHalf, anchorHalf * 2, anchorHalf * 2);
        }
        ctx.restore();
      }

      // 5. Draw Before / After Split Line and Draggable Handle
      if (state.beforeAfterMode === 'split' && state.doc) {
        const splitX = Math.round(state.doc.width * state.beforeAfterSplit);
        ctx.save();

        // Split Divider Line
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 / state.zoom;
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 4 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, state.doc.height);
        ctx.stroke();

        // Draggable Knob / Handle in Center
        const centerY = state.doc.height / 2;
        const radius = 14 / state.zoom;
        ctx.shadowBlur = 6 / state.zoom;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(splitX, centerY, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.stroke();

        // Arrow icons inside knob
        ctx.fillStyle = '#111111';
        ctx.font = `bold ${Math.max(8, Math.round(10 / state.zoom))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('◀ ▶', splitX, centerY);

        // "BEFORE" badge on left
        const badgeY = 24 / state.zoom;
        ctx.font = `bold ${Math.max(8, Math.round(10 / state.zoom))}px sans-serif`;

        const bText = 'BEFORE';
        const bWidth = ctx.measureText(bText).width + 12 / state.zoom;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(splitX - bWidth - 8 / state.zoom, badgeY - 10 / state.zoom, bWidth, 20 / state.zoom);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(bText, splitX - bWidth / 2 - 8 / state.zoom, badgeY);

        // "AFTER" badge on right
        const aText = 'AFTER';
        const aWidth = ctx.measureText(aText).width + 12 / state.zoom;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(splitX + 8 / state.zoom, badgeY - 10 / state.zoom, aWidth, 20 / state.zoom);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(aText, splitX + aWidth / 2 + 8 / state.zoom, badgeY);

        ctx.restore();
      }

      ctx.restore();

      // Only schedule next frame if animated marching ants selection is active and motion is allowed
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (hasSelection && !prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      } else {
        animId = null;
      }
    };

    render();

    return () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
      }
    };
  }, [cursorPos, cropRect, selectionOffset, strokePreview, dragSelectionRect, lassoPoints, startPoint, gradientLine, activeTool, toolOptions, zoom, pan, selectionMask, selectionShown, transformState, guides, activeSmartGuides, quickMaskMode, quickMaskCanvas, paths, activePathId, beforeAfterMode, beforeAfterSplit, doc, activeLayerId, cloneSource, sizePreview, resizes]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none touch-none z-10 w-full h-full"
    />
  );
};
