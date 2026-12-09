---
status: complete
id: 261209-n3o
slug: warp-grid-transform-and-on-canvas-perspe
date: 2026-12-09
---

# Summary: Warp Grid Transform & On-Canvas Perspective Handles

## What Was Built
1. **Warp Grid Engine (`src/core/transform/warpGrid.ts`, `src/core/transform/warpLayer.ts`)**
   - Smooth bicubic Catmull-Rom surface evaluation (`evaluateWarpSurface`) over configurable NxM control grids (2×2, 3×3, 4×4).
   - Seam-free triangle rasterization with barycentric inverse mapping and alpha-weighted bilinear pixel sampling (`warpGridPixels`), plus `applyWarpGridToLayer` (warping both layer pixels and layer masks).
   - Built-in presets: Custom, Arc, Arch, Bulge, Flag, Wave, Twist with live bend control.

2. **On-Canvas Perspective & Warp Transform (`src/types/editor.ts`, `src/store/useEditorStore.ts`, `CanvasRenderer.tsx`, `OverlayCanvas.tsx`, `DocumentViewport.tsx`, `ToolOptionsBar.tsx`, `MenuBar.tsx`, `CommandPalette.tsx`)**
   - Extended `TransformState` with `'warp'` mode, `quad`, `warpGrid`, `warpPreset`, `warpBend`, and downscaled `previewSnapshot` for 60fps interactive dragging.
   - Added `setTransformMode('free' | 'perspective' | 'warp')` so users can switch live inside Transform mode or launch directly from `Edit > Transform` or Command Palette.
   - Rendered live warped previews on canvas, 3×3 perspective subdivision grids + 4 draggable corner handles (with Shift symmetric taper and convexity guard), and smooth curved warp meshes + draggable control nodes.

3. **Tests & Docs**
   - Added 6 unit tests in `tests/engine/warp_grid_transform.test.ts`.
   - Updated `docs/ROADMAP.md` and `.planning/STATE.md`.

## Verification
- `npm test`: 123/123 test files, 754/754 tests passed.
- `npm run lint`: passed with 0 warnings.
- `npm run build`: `tsc && vite build` passed cleanly.
