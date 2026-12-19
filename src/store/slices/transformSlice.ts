/**
 * Free transform actions: start, update, commit and cancel a transform of
 * layers or a selection. Split out of useEditorStore.ts; behaviour unchanged.
 */
import { TransformTarget, TransformMode } from '../../types/editor';
import { applyPerspectiveToLayer, perspectiveBlocker } from '../../core/transform/perspectiveLayer';
import { applyWarpGridToLayer } from '../../core/transform/warpLayer';
import { createWarpGrid } from '../../core/transform/warpGrid';
import type { Quad } from '../../core/transform/perspective';
import { createCanvas } from '../../utils/canvasHelper';
import { DEFAULT_TRANSFORM_STATE } from './defaults';
import type { EditorGet, EditorSet, EditorStore } from '../editorStoreTypes';

export type TransformSlice = Pick<
  EditorStore,
  | 'transformState'
  | 'startTransform'
  | 'startTransformSelection'
  | 'setTransformMode'
  | 'updateTransform'
  | 'commitTransform'
  | 'cancelTransform'
>;

export const createTransformSlice = (set: EditorSet, get: EditorGet): TransformSlice => {
  return {
    // Free Transform
    transformState: DEFAULT_TRANSFORM_STATE,

    startTransform: (targetOverride?: TransformTarget, modeOverride?: TransformMode) => {
      const state = get();
      if (!state.hasDocument) return;
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      const requestedMode: TransformMode = modeOverride ?? 'free';
      const isMeshMode = requestedMode === 'perspective' || requestedMode === 'warp';
      if (isMeshMode && perspectiveBlocker(activeLayer)) {
        return;
      }

      const hasSelection = state.selectionMask && state.selectionMask.hasSelection();
      const target: TransformTarget = isMeshMode
        ? 'layer'
        : targetOverride || (hasSelection ? 'selection-content' : 'layer');

      if (target === 'selection-content' && hasSelection) {
        const bounds = state.selectionMask.getBounds();
        if (!bounds) return;

        // Clip selection bounds to layer dimensions
        const selLeft = Math.max(activeLayer.x, bounds.x);
        const selTop = Math.max(activeLayer.y, bounds.y);
        const selRight = Math.min(activeLayer.x + activeLayer.width, bounds.x + bounds.width);
        const selBottom = Math.min(activeLayer.y + activeLayer.height, bounds.y + bounds.height);

        const selW = Math.max(1, selRight - selLeft);
        const selH = Math.max(1, selBottom - selTop);

        // Helper: build a path for the selection shape on a given context, offset from doc coords
        const buildSelectionPath = (pathCtx: CanvasRenderingContext2D, offsetX: number, offsetY: number) => {
          const sm = state.selectionMask;
          pathCtx.beginPath();
          if (sm.type === 'rect' || !sm.type) {
            pathCtx.rect(selLeft - offsetX, selTop - offsetY, selW, selH);
          } else {
            // Ellipse, lasso or pixel mask: lift only the selected shape.
            sm.tracePath(pathCtx, offsetX, offsetY);
          }
        };

        // 1. Extract floating content snapshot
        const floatingCanvas = createCanvas(selW, selH);
        const fCtx = floatingCanvas.getContext('2d');
        if (fCtx) {
          // Draw the layer pixels in the selection area
          fCtx.drawImage(
            activeLayer.canvas,
            selLeft - activeLayer.x,
            selTop - activeLayer.y,
            selW,
            selH,
            0,
            0,
            selW,
            selH
          );
          // Keep only the pixels inside the selection shape via destination-in
          fCtx.globalCompositeOperation = 'destination-in';
          fCtx.fillStyle = 'rgba(0,0,0,1)';
          buildSelectionPath(fCtx, selLeft, selTop);
          fCtx.fill();
        }

        // 2. Prepare original layer rest: copy full layer then punch out the selection
        const restCanvas = createCanvas(activeLayer.width, activeLayer.height);
        const rCtx = restCanvas.getContext('2d');
        if (rCtx) {
          rCtx.drawImage(activeLayer.canvas, 0, 0);
          // Erase the selection area by filling with destination-out
          rCtx.globalCompositeOperation = 'destination-out';
          rCtx.fillStyle = 'rgba(0,0,0,1)';
          buildSelectionPath(rCtx, activeLayer.x, activeLayer.y);
          rCtx.fill();
        }

        set({
          transformState: {
            active: true,
            target: 'selection-content',
            layerId: activeLayer.id,
            originalSnapshot: floatingCanvas,
            originalLayerRest: restCanvas,
            x: selLeft,
            y: selTop,
            width: selW,
            height: selH,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
          },
        });
        return;
      }

      if (target === 'selection-bounds' && hasSelection) {
        const bounds = state.selectionMask.getBounds();
        if (!bounds) return;
        set({
          transformState: {
            active: true,
            target: 'selection-bounds',
            layerId: activeLayer.id,
            originalSnapshot: null,
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
          },
        });
        return;
      }

      // Default: Whole layer transform
      const snapshot = createCanvas(activeLayer.width, activeLayer.height);
      const sCtx = snapshot.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(activeLayer.canvas, 0, 0);
      }

      const maxPreviewSide = 480;
      const longest = Math.max(activeLayer.width, activeLayer.height);
      let previewSnapshot: HTMLCanvasElement = snapshot;
      if (longest > maxPreviewSide) {
        const scale = maxPreviewSide / longest;
        const pw = Math.max(1, Math.round(activeLayer.width * scale));
        const ph = Math.max(1, Math.round(activeLayer.height * scale));
        const prev = createCanvas(pw, ph);
        const pCtx = prev.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(snapshot, 0, 0, pw, ph);
        }
        previewSnapshot = prev;
      }

      const initialQuad: Quad = [
        { x: activeLayer.x, y: activeLayer.y },
        { x: activeLayer.x + activeLayer.width, y: activeLayer.y },
        { x: activeLayer.x + activeLayer.width, y: activeLayer.y + activeLayer.height },
        { x: activeLayer.x, y: activeLayer.y + activeLayer.height },
      ];
      const initialWarp = createWarpGrid(
        activeLayer.width,
        activeLayer.height,
        3,
        3,
        activeLayer.x,
        activeLayer.y
      );

      set({
        transformState: {
          active: true,
          target: 'layer',
          layerId: activeLayer.id,
          originalSnapshot: snapshot,
          previewSnapshot,
          x: activeLayer.x,
          y: activeLayer.y,
          width: activeLayer.width,
          height: activeLayer.height,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          mode: requestedMode,
          quad: initialQuad,
          warpGrid: initialWarp,
          warpPreset: 'none',
          warpBend: 0.25,
        },
      });
    },

    startTransformSelection: () => {
      get().startTransform('selection-bounds');
    },

    setTransformMode: (mode: 'free' | 'perspective' | 'warp') => {
      const state = get();
      const ts = state.transformState;
      if (!ts.active || ts.target !== 'layer') return;
      const layer = state.layers.find((l) => l.id === ts.layerId);
      if (!layer) return;
      if ((mode === 'perspective' || mode === 'warp') && perspectiveBlocker(layer)) return;

      const quad: Quad = ts.quad ?? [
        { x: ts.x, y: ts.y },
        { x: ts.x + ts.width, y: ts.y },
        { x: ts.x + ts.width, y: ts.y + ts.height },
        { x: ts.x, y: ts.y + ts.height },
      ];
      const warpGrid = ts.warpGrid ?? createWarpGrid(ts.width, ts.height, 3, 3, ts.x, ts.y);

      set({
        transformState: {
          ...ts,
          mode,
          quad,
          warpGrid,
          warpPreset: ts.warpPreset ?? 'none',
          warpBend: ts.warpBend ?? 0.25,
        },
      });
    },

    updateTransform: (updates) => {
      set((state) => ({
        transformState: {
          ...state.transformState,
          ...updates,
        },
      }));
    },

    commitTransform: () => {
      const state = get();
      const { transformState } = state;
      if (!transformState.active) {
        set({ transformState: DEFAULT_TRANSFORM_STATE });
        return;
      }

      const layer = state.layers.find((l) => l.id === transformState.layerId);
      if (!layer || layer.locked) {
        set({ transformState: DEFAULT_TRANSFORM_STATE });
        return;
      }

      // Case 1: Transform Selection Bounds only (marching ants outline)
      if (transformState.target === 'selection-bounds') {
        const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
        const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));
        // The selection keeps its shape inside the new box.
        state.selectionMask.mapToRect(
          { x: transformState.x, y: transformState.y, width: nw, height: nh },
          state.document.width,
          state.document.height
        );
        set({
          transformState: DEFAULT_TRANSFORM_STATE,
          selectionMask: state.selectionMask,
        });
        state.pushHistory('Transform selection');
        return;
      }

      // Case 2: Transform Selection Content (float & stamp onto layer)
      if (transformState.target === 'selection-content') {
        if (!transformState.originalSnapshot || !transformState.originalLayerRest) {
          set({ transformState: DEFAULT_TRANSFORM_STATE });
          return;
        }

        const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
        const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));
        const rad = transformState.rotation;

        layer.clear();
        layer.ctx.drawImage(transformState.originalLayerRest, 0, 0);

        layer.ctx.save();
        const localX = transformState.x - layer.x;
        const localY = transformState.y - layer.y;
        const cx = localX + nw / 2;
        const cy = localY + nh / 2;
        const tanX = Math.tan(transformState.skewX || 0);
        const tanY = Math.tan(transformState.skewY || 0);
        layer.ctx.translate(cx, cy);
        if (rad) {
          layer.ctx.rotate(rad);
        }
        if (tanX || tanY) {
          layer.ctx.transform(1, tanY, tanX, 1, 0, 0);
        }
        layer.ctx.imageSmoothingEnabled = true;
        layer.ctx.imageSmoothingQuality = 'high';
        layer.ctx.drawImage(transformState.originalSnapshot, -nw / 2, -nh / 2, nw, nh);
        layer.ctx.restore();

        // Update selection mask to follow the new transformed bounds
        state.selectionMask.mapToRect(
          { x: Math.round(transformState.x), y: Math.round(transformState.y), width: nw, height: nh },
          state.document.width,
          state.document.height
        );

        set({
          transformState: DEFAULT_TRANSFORM_STATE,
          layers: [...state.layers],
          selectionMask: state.selectionMask,
        });
        state.pushHistory(`Transform selection (${layer.name})`);
        return;
      }

      // Case 3: Transform Whole Layer
      if (!transformState.originalSnapshot) {
        set({ transformState: DEFAULT_TRANSFORM_STATE });
        return;
      }

      // Case 3a: On-canvas Perspective Transform
      if (transformState.mode === 'perspective' && transformState.quad) {
        const localQuad = transformState.quad.map((p) => ({
          x: p.x - layer.x,
          y: p.y - layer.y,
        })) as Quad;
        applyPerspectiveToLayer(layer, localQuad);
        set({
          transformState: DEFAULT_TRANSFORM_STATE,
          layers: [...state.layers],
        });
        state.pushHistory(`Perspective ${layer.name}`);
        return;
      }

      // Case 3b: On-canvas Warp Grid Transform
      if (transformState.mode === 'warp' && transformState.warpGrid) {
        const localGrid = {
          cols: transformState.warpGrid.cols,
          rows: transformState.warpGrid.rows,
          points: transformState.warpGrid.points.map((p) => ({
            x: p.x - layer.x,
            y: p.y - layer.y,
          })),
        };
        applyWarpGridToLayer(layer, localGrid);
        set({
          transformState: DEFAULT_TRANSFORM_STATE,
          layers: [...state.layers],
        });
        state.pushHistory(`Warp ${layer.name}`);
        return;
      }

      const rad = transformState.rotation || 0;
      const tanX = Math.tan(transformState.skewX || 0);
      const tanY = Math.tan(transformState.skewY || 0);
      const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
      const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));
      // Smart Objects always resample from their immutable full-resolution source canvas.
      const drawSource =
        layer.type === 'smart-object' && layer.smartSourceCanvas && layer.smartSourceCanvas.width > 0
          ? layer.smartSourceCanvas
          : transformState.originalSnapshot;

      if (Math.abs(rad) < 0.001 && Math.abs(tanX) < 0.001 && Math.abs(tanY) < 0.001) {
        const newCanvas = createCanvas(nw, nh);
        const nCtx = newCanvas.getContext('2d');
        if (nCtx) {
          nCtx.imageSmoothingEnabled = true;
          nCtx.imageSmoothingQuality = 'high';
          nCtx.drawImage(drawSource, 0, 0, nw, nh);
        }
        layer.canvas = newCanvas;
        layer.ctx = nCtx!;
        layer.width = nw;
        layer.height = nh;
        layer.x = Math.round(transformState.x);
        layer.y = Math.round(transformState.y);
      } else {
        const corners = [
          [-nw / 2, -nh / 2],
          [nw / 2, -nh / 2],
          [nw / 2, nh / 2],
          [-nw / 2, nh / 2],
        ];
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;

        for (const [ccx, ccy] of corners) {
          const kx = ccx + tanX * ccy;
          const ky = ccy + tanY * ccx;
          const rx = kx * cos - ky * sin;
          const ry = kx * sin + ky * cos;
          if (rx < minX) minX = rx;
          if (rx > maxX) maxX = rx;
          if (ry < minY) minY = ry;
          if (ry > maxY) maxY = ry;
        }

        const bbW = Math.max(1, Math.ceil(maxX - minX));
        const bbH = Math.max(1, Math.ceil(maxY - minY));
        const newCanvas = createCanvas(bbW, bbH);
        const nCtx = newCanvas.getContext('2d');
        if (nCtx) {
          nCtx.imageSmoothingEnabled = true;
          nCtx.imageSmoothingQuality = 'high';
          nCtx.translate(bbW / 2, bbH / 2);
          if (rad) nCtx.rotate(rad);
          if (tanX || tanY) nCtx.transform(1, tanY, tanX, 1, 0, 0);
          nCtx.drawImage(drawSource, -nw / 2, -nh / 2, nw, nh);
        }
        const centerX = transformState.x + nw / 2;
        const centerY = transformState.y + nh / 2;
        layer.canvas = newCanvas;
        layer.ctx = nCtx!;
        layer.width = bbW;
        layer.height = bbH;
        layer.x = Math.round(centerX - bbW / 2);
        layer.y = Math.round(centerY - bbH / 2);
      }

      layer.invalidateRenderCache();
      set({
        transformState: DEFAULT_TRANSFORM_STATE,
        layers: [...state.layers],
      });
      state.pushHistory(`Transform ${layer.name}`);
    },

    cancelTransform: () => {
      set({ transformState: DEFAULT_TRANSFORM_STATE });
    },
  };
};
