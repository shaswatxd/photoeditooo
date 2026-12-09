---
status: complete
id: 261209-mvw
slug: adjustment-layer-caching-and-dirty-regio
date: 2026-12-09
---

# Summary: Adjustment Layer Caching & Dirty-Region Brush Repaints

## What Was Built
1. **Adjustment Layer Prefix Caching (`src/core/Compositor.ts`)**
   - Added a bounded LRU cache (`MAX_ADJUSTMENT_CACHE_ENTRIES = 4`, `MAX_ADJUSTMENT_CACHE_PIXELS = 64_000_000`) storing intermediate full-document composites after top-level adjustment layers.
   - Top-down cache scan blits the highest valid intermediate adjustment composite (full canvas or `dirtyRect` slice) and skips recomputing all layers and adjustments below it.
   - Added `Compositor.clearAdjustmentCache()` and `Compositor.getAdjustmentCacheStats()`.

2. **Dirty-Region Viewport Repaints (`src/core/Layer.ts`, `src/core/Compositor.ts`, `src/components/viewport/CanvasRenderer.tsx`)**
   - Added `Layer.viewportDirtyRegion`, `consumeViewportDirtyRegion()`, and `clearViewportDirtyRegion()` separate from history `dirtyRegion`, preserved across `settlePixelWrites()` and invalidated on direct `invalidateRenderCache()`.
   - Fixed fractional `dirtyRect` right/bottom edge rounding via `Compositor.normalizeDirtyRect()`, added `outerGlow` padding and safe `clippingMask` base lookup during culling, and clipped group offscreen buffer clears/blits to `dirtyRect`.
   - Wired `CanvasRenderer.tsx` to detect pixel-only brush frames, compute the style-padded document-space union `dirtyRect`, and run bounded `Compositor.compositeLayers(..., true, dirtyRect)` + bounded channel-solo post-processing.

3. **Tests & Docs**
   - Added 6 unit tests in `tests/engine/adjustment_layer_cache.test.ts`.
   - Updated `docs/ROADMAP.md` and `docs/PERFORMANCE.md`.

## Verification
- `npm test`: 122/122 test files, 748/748 tests passed.
- `npm run lint`: passed with 0 warnings.
- `npm run build`: `tsc && vite build` passed cleanly.
