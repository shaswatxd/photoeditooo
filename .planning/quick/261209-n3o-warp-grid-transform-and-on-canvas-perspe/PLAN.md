# Plan: Warp Grid Transform & On-Canvas Perspective Handles

## Task 1: Warp Grid Engine (`src/core/transform/warpGrid.ts` & `warpLayer.ts`)
- Implement `createWarpGrid`, `applyWarpPreset`, `evaluateWarpSurface` (bicubic Catmull-Rom), `warpGridBounds`, `warpGridPixels` (triangle barycentric inverse map + alpha-weighted bilinear sampling), and `applyWarpGridToLayer`.

## Task 2: Store & Transform State (`src/types/editor.ts`, `src/store/useEditorStore.ts`)
- Extend `TransformState` with `'warp'` mode, `quad`, `warpGrid`, `warpPreset`, `warpBend`, and `previewSnapshot`.
- Update `startTransform(targetOverride?, modeOverride?)`, add `setTransformMode(mode)`, and handle `'perspective'` and `'warp'` commits in `commitTransform()`.

## Task 3: Live Viewport Rendering, Overlays & On-Canvas Handles
- `CanvasRenderer.tsx`: live warped preview for `'perspective'` and `'warp'` modes using downscaled `previewSnapshot` for 60fps dragging.
- `OverlayCanvas.tsx`: draw perspective 3×3 homography grid + 4 corner handles; draw curved warp mesh + `(rows+1)×(cols+1)` control handles.
- `DocumentViewport.tsx`: hit-test and drag perspective corners (with convexity guard + Shift symmetric taper), warp control points, and whole-mesh move.
- `ToolOptionsBar.tsx`, `MenuBar.tsx`, `CommandPalette.tsx`: Free / Perspective / Warp mode switcher, Warp presets + bend + grid size controls, and menu/command entries.

## Task 4: Verification & Tests
- Add unit tests in `tests/engine/warp_grid_transform.test.ts` covering warp grid math, presets, identity preservation, mask warping, store perspective/warp lifecycle, and commit/cancel.
- Run `npm test`, `npm run lint`, and `npm run build`.
- Update `docs/ROADMAP.md`, `.planning/STATE.md`, and `SUMMARY.md`.
