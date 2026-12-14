# Research: Warp Grid Transform & On-Canvas Perspective Handles

## Current State
- `src/core/transform/perspective.ts` + `perspectiveLayer.ts` implement 4-corner homography perspective warping with bilinear alpha-weighted sampling and `applyPerspectiveToLayer(layer, quad)`.
- Perspective is currently only exposed via `PerspectiveModal.tsx` (a small 240px modal preview), not on-canvas over the live document.
- `TransformState` in `src/types/editor.ts` already defines `mode?: 'free' | 'skew' | 'distort' | 'perspective'`, and `useEditorStore.ts`, `CanvasRenderer.tsx`, `OverlayCanvas.tsx`, `DocumentViewport.tsx`, and `ToolOptionsBar.tsx` implement full on-canvas Free Transform.

## Architecture
- Extend `TransformState` with `'warp'` mode, `quad?: Quad`, `warpGrid?: WarpGrid`, `warpPreset?: WarpPreset`, `warpBend?: number`, and `previewSnapshot?: HTMLCanvasElement | null`.
- Build a pure TypeScript bicubic Catmull-Rom mesh warp engine (`warpGrid.ts` + `warpLayer.ts`) using triangle rasterization with barycentric inverse mapping and alpha-weighted bilinear sampling (zero seams, handles arbitrary folds/curves, supports presets: Arc, Arch, Bulge, Flag, Wave, Twist, and configurable 2×2 / 3×3 / 4×4 grids).
- Render live 60fps previews in `CanvasRenderer.tsx`, true perspective subdivision / curved warp mesh overlays in `OverlayCanvas.tsx`, interactive handle dragging in `DocumentViewport.tsx`, and mode/preset/bend controls in `ToolOptionsBar.tsx` + `MenuBar.tsx` + `CommandPalette.tsx`.
