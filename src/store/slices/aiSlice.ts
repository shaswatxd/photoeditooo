/**
 * AI actions: select subject, remove or blur the background, remove objects and
 * blur faces. Split out of useEditorStore.ts; behaviour unchanged.
 */
import { Layer } from '../../core/Layer';
import { SelectionMask } from '../../core/SelectionMask';
import { growMask, strokeMask } from '../../core/removalMask';
import { Point, type SelectionMode } from '../../types/editor';
import { estimateLayerDepth } from '../../core/ai/DepthEstimator';
import { blurAmountMap, depthBlur, normalizeDepth, resizeMap } from '../../core/ai/depthMaps';
import type { SubjectMatte } from '../../core/ai/SubjectMatte';
import { retouchPortrait } from '../../core/filters/portraitRetouch';
import { SmartSegmentation } from '../../core/ai/SmartSegmentation';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../core/ai/layerGuards';
import {
  computeSubjectMatte,
  computeObjectMatteAt,
  computePeopleMatte,
  computeSkyMatte,
  computeSkinMask,
  applySubjectMatte,
  matteToDocumentMask,
  detectSubjectFaces,
} from '../../core/ai/SubjectMatte';
import { runWithProgress } from '../useProgressStore';
import { aiInpaint, canRunAiInpaint, holeFingerprint } from '../../core/ai/AiInpaint';
import { ExpandCancelled, fillByWindows, MAX_EXPAND_PIXELS } from '../../core/ai/generativeExpand';
import { Compositor } from '../../core/Compositor';
import { reframeLayers, shiftGuides } from '../../core/canvasReframe';
import { createCanvas } from '../../utils/canvasHelper';
import type { EditorGet, EditorSet, EditorStore, ObjectRemoval } from '../editorStoreTypes';

/** Fingerprint of a layer's hole pixels, reading only the hole's box. */
function removalFingerprint(layer: Layer, hole: Uint8Array, box: ObjectRemoval['box']): number {
  const data = layer.ctx.getImageData(box.x, box.y, box.width, box.height).data;
  return holeFingerprint(data, hole, layer.width, box);
}

export type AiSlice = Pick<
  EditorStore,
  | 'selectSubject'
  | 'selectObjectAt'
  | 'selectSky'
  | 'selectPeople'
  | 'applyDepthBlur'
  | 'applyPortraitRetouch'
  | 'generativeExpand'
  | 'removeBackground'
  | 'contentAwareFill'
  | 'removeObjectArea'
  | 'commitRemovalHistory'
  | 'retryRemovalWithAi'
  | 'blurBackground'
  | 'replaceBackground'
  | 'blurFaces'
  | 'createMaskFromSubject'
>;

export const createAiSlice = (set: EditorSet, get: EditorGet): AiSlice => {
  /** Runs a whole-layer matte and makes it the selection (combined by `mode`). */
  const selectFromMatte = async (
    label: string,
    done: string,
    historyName: string,
    mode: SelectionMode,
    compute: (layer: Layer, onProgress: (pct: number, detail: string) => void) => Promise<SubjectMatte | null>
  ): Promise<'selected' | 'none' | 'unavailable'> => {
    const state = get();
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer || !canInspectLayerForAi(activeLayer) || state.aiBusy) return 'none';
    set({ aiBusy: true });
    try {
      return await runWithProgress(
        { label, detail: 'Starting on-device AI…', percent: 8, completeDetail: done },
        async ({ report, reportAndYield }) => {
          let matte: SubjectMatte | null;
          try {
            matte = await compute(activeLayer, (pct, detail) => report(pct, detail));
          } catch {
            return 'unavailable' as const;
          }
          if (!matte) return 'none' as const;
          await reportAndYield(94, 'Building selection…');
          const current = get();
          const { width: dw, height: dh } = current.document;
          const { mask, hasPixels } = matteToDocumentMask(matte, activeLayer.x, activeLayer.y, dw, dh);
          if (!hasPixels) return 'none' as const;
          const draft = new SelectionMask();
          draft.syncFromMaskData(mask, dw, dh);
          current.selectionMask.combine(draft, mode, dw, dh);
          set({ selectionMask: current.selectionMask, isDirty: true });
          get().pushHistory(historyName);
          return 'selected' as const;
        }
      );
    } finally {
      set({ aiBusy: false });
    }
  };

  /** The layer, if it still holds the pixels that removal left. */
  const liveRemovalLayer = (removal: ObjectRemoval) => {
    const layer = get().layers.find((l) => l.id === removal.layerId);
    if (!layer || !canMutateRasterLayerForAi(layer)) return null;
    if (layer.width * layer.height !== removal.hole.length) return null;
    return removalFingerprint(layer, removal.hole, removal.box) === removal.fingerprint ? layer : null;
  };

  return {
    selectSubject: async () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (
        !activeLayer ||
        !canInspectLayerForAi(activeLayer) ||
        activeLayer.width <= 0 ||
        activeLayer.height <= 0 ||
        !state.document
      ) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Selecting Subject',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Subject selected',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) => report(pct, detail));
              if (matte) {
                await reportAndYield(94, 'Building selection mask…');
                const { mask, hasPixels } = matteToDocumentMask(
                  matte,
                  activeLayer.x,
                  activeLayer.y,
                  state.document.width,
                  state.document.height
                );
                if (hasPixels) {
                  const current = get();
                  current.selectionMask.syncFromMaskData(
                    mask,
                    current.document.width,
                    current.document.height
                  );
                  set({ selectionMask: current.selectionMask, isDirty: true });
                  get().pushHistory('Select subject');
                  return true;
                }
              }
              // The models ran and found no clear subject: the classic pass
              // would only guess, so report it instead.
              return false;
            } catch {
              // Model unavailable (offline / old browser) — use the saliency pass.
            }

            await reportAndYield(72, 'Running fallback subject detection…');
            const res = SmartSegmentation.selectSubject(
              activeLayer,
              state.document.width,
              state.document.height
            );
            if (!res || res.bounds.width === 0 || res.bounds.height === 0) {
              return false;
            }

            report(95, 'Applying selection…');
            state.selectionMask.syncFromMaskData(res.maskData, state.document.width, state.document.height);
            set({ selectionMask: state.selectionMask, isDirty: true });
            get().pushHistory('Select subject');
            return true;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    selectObjectAt: async (docX, docY, mode) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canInspectLayerForAi(activeLayer) || state.aiBusy) return 'none';
      const lx = Math.floor(docX - activeLayer.x);
      const ly = Math.floor(docY - activeLayer.y);

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Selecting Object',
            detail: 'Starting on-device AI…',
            percent: 8,
            completeDetail: 'Object selected',
          },
          async ({ report, reportAndYield }) => {
            let matte;
            try {
              matte = await computeObjectMatteAt(activeLayer, lx, ly, (pct, detail) => report(pct, detail));
            } catch {
              return 'unavailable' as const;
            }
            if (!matte) return 'none' as const;
            await reportAndYield(94, 'Building selection…');
            const current = get();
            const { width: dw, height: dh } = current.document;
            const { mask, hasPixels } = matteToDocumentMask(matte, activeLayer.x, activeLayer.y, dw, dh);
            if (!hasPixels) return 'none' as const;
            const draft = new SelectionMask();
            draft.syncFromMaskData(mask, dw, dh);
            current.selectionMask.combine(draft, mode, dw, dh);
            set({ selectionMask: current.selectionMask, isDirty: true });
            get().pushHistory('Object select');
            return 'selected' as const;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    selectSky: (mode = 'new') =>
      selectFromMatte('Selecting sky', 'Sky selected', 'Select sky', mode, computeSkyMatte),

    selectPeople: (mode = 'new') =>
      selectFromMatte('Selecting people', 'People selected', 'Select people', mode, computePeopleMatte),

    applyDepthBlur: async (focus, radius) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!layer || !canMutateRasterLayerForAi(layer) || state.aiBusy) return 'unavailable';
      set({ aiBusy: true });
      try {
        return await runWithProgress(
          { label: 'Depth blur', detail: 'Starting on-device AI…', percent: 8, completeDetail: 'Depth blur applied' },
          async ({ report, reportAndYield }) => {
            let depth;
            try {
              depth = await estimateLayerDepth(layer, (pct, detail) => report(Math.min(60, pct), detail));
            } catch {
              return 'unavailable' as const;
            }
            await reportAndYield(65, 'Blurring by distance…');
            const { width, height } = layer;
            const near = resizeMap(normalizeDepth(depth.raw), depth.width, depth.height, width, height);
            const amount = blurAmountMap(near, 1 - focus);
            const img = layer.ctx.getImageData(0, 0, width, height);
            const out = depthBlur(img.data, width, height, amount, radius, (done, total) =>
              report(65 + Math.round((done / total) * 30), 'Blurring by distance…')
            );
            const mask = get().selectionMask;
            if (mask.hasSelection()) {
              // Only change pixels inside the selection.
              for (let y = 0; y < height; y++)
                for (let x = 0; x < width; x++) {
                  if (mask.isInside(x + layer.x, y + layer.y)) continue;
                  const o = (y * width + x) * 4;
                  out[o] = img.data[o];
                  out[o + 1] = img.data[o + 1];
                  out[o + 2] = img.data[o + 2];
                  out[o + 3] = img.data[o + 3];
                }
            }
            img.data.set(out);
            layer.ctx.putImageData(img, 0, 0);
            layer.invalidateRenderCache();
            set({ layers: [...get().layers], isDirty: true });
            get().pushHistory('Depth blur');
            return 'applied' as const;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    generativeExpand: async (plan) => {
      const state = get();
      if (!state.hasDocument || state.aiBusy) return 'unavailable';
      if (!canRunAiInpaint()) return 'unavailable';
      if (plan.width * plan.height > MAX_EXPAND_PIXELS) return 'too-large';
      const { width: oldW, height: oldH } = state.document;
      let cancelled = false;
      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Generative expand',
            detail: 'Loading on-device AI…',
            percent: 5,
            completeDetail: `Expanded to ${plan.width} × ${plan.height} px`,
            cancellable: true,
            onCancel: () => {
              cancelled = true;
            },
          },
          async ({ report }) => {
            const flat = createCanvas(oldW, oldH);
            const flatCtx = flat.getContext('2d');
            if (!flatCtx) return 'unavailable' as const;
            Compositor.compositeLayers(state.layers, flatCtx, oldW, oldH, true);
            const work = createCanvas(plan.width, plan.height);
            const workCtx = work.getContext('2d', { willReadFrequently: true });
            if (!workCtx) return 'unavailable' as const;
            workCtx.drawImage(flat, plan.dx, plan.dy);
            const hole = new Uint8Array(plan.width * plan.height);
            for (let y = 0; y < plan.height; y++)
              for (let x = 0; x < plan.width; x++) {
                const inside = x >= plan.dx && x < plan.dx + oldW && y >= plan.dy && y < plan.dy + oldH;
                if (!inside) hole[y * plan.width + x] = 1;
              }
            try {
              await fillByWindows(
                work,
                hole,
                (f) => report(8 + Math.round(f * 88), `Painting the new edges… ${Math.round(f * 100)}%`),
                () => cancelled
              );
            } catch (error) {
              if (error instanceof ExpandCancelled) return 'cancelled' as const;
              return 'unavailable' as const;
            }

            // The new layer holds only the painted border; the photo's own layers stay on top.
            workCtx.clearRect(plan.dx, plan.dy, oldW, oldH);
            const border = new Layer({ name: 'Generative expand', width: plan.width, height: plan.height });
            border.ctx.drawImage(work, 0, 0);

            const current = get();
            const guidesBefore = current.guides;
            reframeLayers(current.layers, oldW, oldH, plan.width, plan.height, plan.dx, plan.dy);
            current.selectionMask.clear();
            set({
              document: { ...current.document, width: plan.width, height: plan.height },
              layers: [border, ...current.layers],
              guides: shiftGuides(guidesBefore, plan.dx, plan.dy, plan.width, plan.height),
              selectionMask: current.selectionMask,
              isDirty: true,
            });
            get().pushHistory('Generative expand', { guidesBefore });
            get().fitToScreen();
            return 'expanded' as const;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    applyPortraitRetouch: async (settings) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!layer || !canMutateRasterLayerForAi(layer) || state.aiBusy) return 'unavailable';
      set({ aiBusy: true });
      try {
        return await runWithProgress(
          { label: 'Portrait retouch', detail: 'Starting on-device AI…', percent: 8, completeDetail: 'Portrait retouched' },
          async ({ report, reportAndYield }) => {
            let skin;
            try {
              skin = await computeSkinMask(layer, (pct, detail) => report(Math.min(70, pct), detail));
            } catch {
              return 'unavailable' as const;
            }
            if (!skin) return 'no-skin' as const;
            await reportAndYield(75, 'Retouching skin…');
            const { width, height } = layer;
            const mask = get().selectionMask;
            if (mask.hasSelection()) {
              skin = new Float32Array(skin);
              for (let y = 0; y < height; y++)
                for (let x = 0; x < width; x++) if (!mask.isInside(x + layer.x, y + layer.y)) skin[y * width + x] = 0;
            }
            const img = layer.ctx.getImageData(0, 0, width, height);
            img.data.set(retouchPortrait(img.data, width, height, skin, settings));
            layer.ctx.putImageData(img, 0, 0);
            layer.invalidateRenderCache();
            set({ layers: [...get().layers], isDirty: true });
            get().pushHistory('Portrait retouch');
            return 'applied' as const;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    removeBackground: async () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Removing Background',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Background removed',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) => report(pct, detail));
              if (matte) {
                await reportAndYield(94, 'Removing background pixels…');
                if (applySubjectMatte(activeLayer, matte)) {
                  set({ layers: [...get().layers], isDirty: true });
                  get().pushHistory('Remove background');
                  return true;
                }
              }
              // The models ran and found no clear subject: the classic pass
              // would only guess, so report it instead.
              return false;
            } catch {
              // Model unavailable (offline / old browser) — use the saliency pass.
            }

            await reportAndYield(72, 'Running fallback background removal…');
            const success = SmartSegmentation.removeBackground(
              activeLayer,
              state.document.width,
              state.document.height
            );
            if (success) {
              report(96, 'Updating layer…');
              set({ layers: [...state.layers], isDirty: true });
              get().pushHistory('Remove background');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    contentAwareFill: () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (
        !activeLayer ||
        !canMutateRasterLayerForAi(activeLayer) ||
        !state.document ||
        !state.selectionMask.hasSelection()
      ) {
        return false;
      }

      const maskData = state.selectionMask.getMaskData(state.document.width, state.document.height);
      const success = SmartSegmentation.contentAwareFill(
        activeLayer,
        maskData,
        state.document.width,
        state.document.height
      );
      if (success) {
        set({ layers: [...state.layers], isDirty: true });
        get().pushHistory('Content-aware fill');
      }
      return success;
    },

    removeObjectArea: (points: Point[], options) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      const stroke = options?.strokeRadius !== undefined;
      if (!layer || !canMutateRasterLayerForAi(layer) || points.length < (stroke ? 1 : 3)) return false;
      const { width: W, height: H } = state.document;
      let mask: Uint8Array | Uint8ClampedArray;
      if (stroke) {
        mask = strokeMask(points, options!.strokeRadius!, W, H);
      } else {
        const loop = new SelectionMask();
        loop.setLasso(points);
        mask = loop.getMaskData(W, H);
      }
      // Grow the area a little so the object's soft edge and shadow fringe go too.
      const grown = growMask(mask, W, H, Math.max(0, Math.min(40, Math.round(options?.expand ?? 4))));
      if (!grown) return false;
      const success = SmartSegmentation.contentAwareFill(layer, grown, W, H);
      if (success) {
        layer.invalidateRenderCache();
        const hole = new Uint8Array(layer.width * layer.height);
        let bx0 = layer.width,
          by0 = layer.height,
          bx1 = -1,
          by1 = -1;
        for (let y = 0; y < layer.height; y++)
          for (let x = 0; x < layer.width; x++) {
            const dx = x + layer.x,
              dy = y + layer.y;
            if (dx >= 0 && dy >= 0 && dx < W && dy < H && grown[dy * W + dx]) {
              hole[y * layer.width + x] = 1;
              if (x < bx0) bx0 = x;
              if (x > bx1) bx1 = x;
              if (y < by0) by0 = y;
              if (y > by1) by1 = y;
            }
          }
        const box = { x: bx0, y: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
        set({
          layers: [...state.layers],
          isDirty: true,
          lastRemoval: { layerId: layer.id, hole, box, fingerprint: removalFingerprint(layer, hole, box) },
        });
        if (!options?.deferHistory) get().pushHistory('Remove object');
      }
      return success;
    },

    commitRemovalHistory: (removal) => {
      if (liveRemovalLayer(removal)) get().pushHistory('Remove object');
    },

    retryRemovalWithAi: async (removal) => {
      const last = removal ?? get().lastRemoval;
      if (!last || get().aiBusy) return false;
      // The layer must still hold that removal: undo or later painting changes it.
      const target = () => liveRemovalLayer(last);
      const layer = target();
      if (!layer) return false;
      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Remove object with AI',
            detail: 'Preparing…',
            percent: null,
            completeDetail: 'Object removed',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(5, 'Preparing…');
            const result = await aiInpaint(layer.canvas, last.hole);
            const current = target();
            if (!result || !current) return false;
            current.ctx.putImageData(result.pixels, result.box.x, result.box.y);
            current.invalidateRenderCache();
            // A newer removal may have come in meanwhile: keep that one retryable.
            set({
              layers: [...get().layers],
              isDirty: true,
              ...(get().lastRemoval === last ? { lastRemoval: null } : {}),
            });
            get().pushHistory('Remove object with AI');
            return true;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    blurBackground: async (radius = 8) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Blurring background',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Background bokeh applied',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) => report(pct, detail));
              if (matte) {
                const { mask, hasPixels } = matteToDocumentMask(
                  matte,
                  activeLayer.x,
                  activeLayer.y,
                  state.document.width,
                  state.document.height
                );
                if (hasPixels) {
                  await reportAndYield(90, 'Applying portrait bokeh blur…');
                  const success = SmartSegmentation.blurBackground(
                    activeLayer,
                    state.document.width,
                    state.document.height,
                    radius,
                    mask
                  );
                  if (success) {
                    set({ layers: [...get().layers], isDirty: true });
                    get().pushHistory('Blur background (AI)');
                  }
                  return success;
                }
              }
              return false;
            } catch {
              // Model unavailable — fall back to heuristic pass.
            }

            await reportAndYield(70, 'Applying portrait bokeh blur…');
            const success = SmartSegmentation.blurBackground(
              activeLayer,
              state.document.width,
              state.document.height,
              radius
            );
            if (success) {
              set({ layers: [...get().layers], isDirty: true });
              get().pushHistory('Blur background (AI)');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    replaceBackground: async (r = 240, g = 240, b = 240) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Replacing background',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Studio backdrop applied',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) => report(pct, detail));
              if (matte) {
                const { mask, hasPixels } = matteToDocumentMask(
                  matte,
                  activeLayer.x,
                  activeLayer.y,
                  state.document.width,
                  state.document.height
                );
                if (hasPixels) {
                  await reportAndYield(92, 'Compositing studio backdrop…');
                  const success = SmartSegmentation.replaceBackground(
                    activeLayer,
                    state.document.width,
                    state.document.height,
                    r,
                    g,
                    b,
                    mask
                  );
                  if (success) {
                    set({ layers: [...get().layers], isDirty: true });
                    get().pushHistory('Replace background (AI)');
                  }
                  return success;
                }
              }
              return false;
            } catch {
              // Model unavailable — fall back to heuristic pass.
            }

            await reportAndYield(70, 'Compositing studio backdrop…');
            const success = SmartSegmentation.replaceBackground(
              activeLayer,
              state.document.width,
              state.document.height,
              r,
              g,
              b
            );
            if (success) {
              set({ layers: [...get().layers], isDirty: true });
              get().pushHistory('Replace background (AI)');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    blurFaces: async (radius = 12) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Blurring faces',
            detail: 'Starting on-device face detection…',
            percent: 10,
            completeDetail: 'Faces blurred',
          },
          async ({ report, reportAndYield }) => {
            try {
              const faces = await detectSubjectFaces(activeLayer, (pct, detail) => report(pct, detail));
              if (faces.length === 0) {
                return false;
              }
              await reportAndYield(
                88,
                `Blurring ${faces.length} detected face${faces.length > 1 ? 's' : ''}…`
              );
              if (SmartSegmentation.blurFaceRegions(activeLayer, faces, radius)) {
                set({ layers: [...get().layers], isDirty: true });
                get().pushHistory('Privacy face blur (AI)');
                return true;
              }
              return false;
            } catch {
              // Face detector WASM unavailable — fall back to heuristic skin clustering.
            }

            await reportAndYield(70, 'Running fallback face detection…');
            const success = SmartSegmentation.blurFaces(activeLayer, radius);
            if (success) {
              set({ layers: [...get().layers], isDirty: true });
              get().pushHistory('Privacy face blur');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    createMaskFromSubject: async () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked || !canInspectLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Masking the subject',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Layer mask created',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) => report(pct, detail));
              if (matte) {
                const { mask, hasPixels } = matteToDocumentMask(
                  matte,
                  activeLayer.x,
                  activeLayer.y,
                  state.document.width,
                  state.document.height
                );
                if (hasPixels) {
                  await reportAndYield(92, 'Generating layer mask…');
                  const success = SmartSegmentation.createMaskFromSubject(
                    activeLayer,
                    state.document.width,
                    state.document.height,
                    mask
                  );
                  if (success) {
                    set({ layers: [...get().layers], isDirty: true });
                    get().pushHistory('Subject to layer mask');
                  }
                  return success;
                }
              }
              return false;
            } catch {
              // Model unavailable — fall back to heuristic pass.
            }

            await reportAndYield(70, 'Generating layer mask…');
            const success = SmartSegmentation.createMaskFromSubject(
              activeLayer,
              state.document.width,
              state.document.height
            );
            if (success) {
              set({ layers: [...get().layers], isDirty: true });
              get().pushHistory('Subject to layer mask');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },
  };
};
