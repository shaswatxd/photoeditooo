# Plan: Adjustment Layer Caching & Dirty-Region Brush Repaints

## Task 1: Adjustment Layer Caching & Dirty-Rect Hardening in `Compositor.ts`
- Add `normalizeDirtyRect(dirtyRect, docWidth, docHeight)` fixing fractional right/bottom edge rounding.
- Clip `targetCtx` and `renderGroup` offscreen buffer operations to the normalized integer `dirtyRect`.
- Fix fast-cull in `renderSequence` to include `outerGlow` padding and avoid breaking `clippingMask` layers above a culled base layer.
- Implement bounded LRU adjustment prefix cache (`adjustmentCache`, max 4 entries / 64 MP budget) with `buildPrefixKey`, top-down hit scan, full/dirty-rect blit, and `clearAdjustmentCache()`.

## Task 2: Per-Frame Viewport Dirty Tracking in `Layer.ts`
- Add `viewportDirtyRegion: Rect | null` and `viewportDirtyFull: boolean` to `Layer`.
- Update `markPixelsDirty` to union into `viewportDirtyRegion` (unless `viewportDirtyFull` is set).
- Update `invalidateRenderCache(fromSettle = false)` so direct invalidations mark `viewportDirtyFull = true`, while `settlePixelWrites()` preserves `viewportDirtyRegion`.
- Add `consumeViewportDirtyRegion(): Rect | null` and `clearViewportDirtyRegion(): void`.

## Task 3: Dirty-Region Viewport Repaints in `CanvasRenderer.tsx`
- Separate `structuralKey` (including `l.styles`) from per-layer `contentVersion` tracking.
- Detect dirty-region-eligible frames and compute clamped, style-padded union `dirtyRect`.
- Call `Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, true, dirtyRect)` for partial repaints and bound `isChannelSolo` to `dirtyRect`.
- Use `clearFirst = true` for normal full composites so `Compositor` adjustment caching is active.
- Always drain `clearViewportDirtyRegion()` after each paint.

## Task 4: Verification & Tests
- Add unit tests in `tests/engine/adjustment_layer_cache.test.ts` covering:
  - Stacked adjustment cache hits/misses, invalidation on below-layer edit, cache hit when editing above-layer, dirty-rect partial blit from adjustment cache, LRU eviction.
  - `Layer` per-frame `viewportDirtyRegion` accumulation, `settlePixelWrites` preservation, direct `invalidateRenderCache` fallback, `Compositor` fractional `dirtyRect` normalization & culling.
- Run `npm test`, `npm run lint`, and `npm run build`.
- Update `docs/ROADMAP.md` / `docs/PERFORMANCE.md` and `.planning/STATE.md` + `SUMMARY.md`.
