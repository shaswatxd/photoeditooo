# Research: Adjustment Layer Caching & Dirty-Region Viewport Repaints

## Current State

1. **Compositor (`src/core/Compositor.ts`)**
   - `compositeLayers(layers, targetCtx, docWidth, docHeight, clearFirst, dirtyRect)` already accepts `dirtyRect?: Rect | null`, clips to it, culls layers outside it, and bounds adjustment layer `getImageData`/`putImageData` to it.
   - However, **zero callers** pass `dirtyRect`.
   - `dirtyRect` rounding currently computes `Math.ceil(dirtyRect.width)` instead of `Math.ceil(dirtyRect.x + dirtyRect.width) - rx`, which can drop 1px on the right/bottom edge for fractional coordinates.
   - Adjustment layers recompute `getImageData` -> `Adjustments.applyAdjustmentData` -> mask/opacity blend -> `putImageData` on every composite, even when nothing at or below the adjustment layer changed.

2. **Layer (`src/core/Layer.ts`)**
   - All painting tools (`BrushTool`, `EraserTool`, `CloneStampTool`, `HealingBrushTool`, `DodgeBurnTool`, `BlurSharpenTool`) already call `markPixelsDirty` / `markStamp` / `markSegment`.
   - `layer.dirtyRegion` accumulates across the whole stroke for `HistoryManager` and is only cleared when history is pushed. It cannot be cleared per-frame without breaking undo patches.

3. **CanvasRenderer (`src/components/viewport/CanvasRenderer.tsx`)**
   - Maintains a full-document `compositeCacheRef` canvas keyed on `compositeKey`.
   - On every brush move frame, `layer.contentVersion` increments, invalidating `compositeKey`, causing a full `clearRect(0, 0, doc.width, doc.height)` + full `Compositor.compositeLayers(..., false)`.

## Design Decisions

1. **Adjustment Layer Prefix Cache (`Compositor.ts`)**
   - Cache the composite canvas snapshot immediately after each top-level (`depth === 0`) adjustment layer when `clearFirst === true`.
   - Key: document dimensions + ordered prefix signature of all visible layers at or below the adjustment layer (including group children, `contentVersion`, geometry, opacity, blendMode, masks, clipping, filters, styles, adjustment params).
   - Bounded LRU (max 4 cached adjustment canvases, max 64 MP total pixel budget) with canvas release (`width = 0; height = 0`) on eviction.
   - On composite: scan top-down for the highest visible adjustment layer with a cache hit. Blit full canvas (or `dirtyRect` slice when `dirtyRect` is set) and skip all layers at or below it.
   - Expose `Compositor.clearAdjustmentCache(layer?)` and `Compositor.getAdjustmentCacheStats()` for testing/cleanup.

2. **Per-Frame Viewport Dirty Region (`Layer.ts` + `CanvasRenderer.tsx`)**
   - Add `viewportDirtyRegion` + `viewportDirtyFull` to `Layer`, updated alongside `dirtyRegion` in `markPixelsDirty`, and preserved across `settlePixelWrites()` while invalidated by direct `invalidateRenderCache()` calls.
   - In `CanvasRenderer.paint()`, split `compositeKey` into `structuralKey` and per-layer `contentVersion` map.
   - When only `contentVersion` changed on layers with valid `viewportDirtyRegion` (and no enabled smart filters / global-alpha styles like `innerShadow`/`bevelEmboss`), compute the document-space union `dirtyRect` (with style padding + 2px AA margin).
   - If `dirtyRect` area < 65% of document area, call `Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, true, dirtyRect)` and bound channel-solo post-processing to `dirtyRect`.
   - Always fall back to full composite (`clearFirst = true`) otherwise, ensuring zero stale artifacts.
