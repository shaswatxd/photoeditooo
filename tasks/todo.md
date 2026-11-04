# Photoeditooo Feature Implementation Task List

## Milestone 1: Essential Selection & Transform Upgrades (Completed)
- [x] **Task 1.1**: Implement **Magic Wand Tool (`W`)**
  - [x] Add `MagicWandTool` core engine class in `src/core/tools/MagicWandTool.ts`
  - [x] Add tolerance slider (0-100) and contiguous toggle in `ToolOptionsBar.tsx`
  - [x] Wire magic wand flood selection into `SelectionMask`
  - [x] Unit tests for color tolerance matching and contiguous flood boundaries
- [x] **Task 1.2**: Implement **Free Transform (`Ctrl+T`)**
  - [x] Add interactive 8-handle bounding box in `OverlayCanvas.tsx`
  - [x] Support live scaling, rotation, and translation with Shift aspect lock
  - [x] Add Enter to commit and Escape to cancel
  - [x] Unit tests for transform matrix calculation
- [x] **Task 1.3**: Implement **Photoshop-Style 2D Spectrum Color Picker Modal**
  - [x] Create `ColorPickerModal.tsx` with 2D Saturation/Value plane and Hue slider
  - [x] Add Hex, RGB, and HSL live inputs
  - [x] Wire click on foreground/background swatches to open picker modal

## Milestone 2: Photo Retouch & Healing (Completed)
- [x] **Task 2.1**: Implement **Spot Healing Brush Tool (`J`)**
  - [x] Create `HealingBrushTool.ts` with texture-preserving boundary inpainting
  - [x] Add reticle preview and size slider
- [x] **Task 2.2**: Implement **Dodge & Burn Tools (`O`)**
  - [x] Create `DodgeBurnTool.ts` with Range selection (Shadows, Midtones, Highlights)
  - [x] Support exposure intensity and smooth radial falloff

## Milestone 3: Advanced Color Adjustments (Completed)
- [x] **Task 3.1**: Implement **Levels Dialog (`Ctrl+L`)**
  - [x] Real-time 256-bin histogram calculation (`computeHistogram`, R/G/B/Luminance)
  - [x] Black, Gamma, and White point sliders with 60 FPS live active layer preview
  - [x] Auto levels contrast detection & output level clipping
- [x] **Task 3.2**: Implement **Curves Dialog (`Ctrl+M`)**
  - [x] Interactive 256x256 spline curve editor for composite RGB and individual R, G, B channels
  - [x] Monotonic cubic spline LUT interpolation with 60 FPS live layer preview
  - [x] Reset, cancel rollback, and Enter/Escape keyboard navigation

## Milestone 4: Guides, Snapping & Layer Styles (Completed)
- [x] **Task 4.1**: Implement **Ruler Guides & Smart Snapping**
  - [x] Drag guides directly out of horizontal and vertical rulers
  - [x] HiDPI dashed cyan overlay rendering in `OverlayCanvas.tsx`
  - [x] Magnetic layer snapping to canvas edges (0, W, H), center axes, and custom guides in `TransformTool.ts`
  - [x] Clear Guides and Snap to Guides toggle in View menu
- [x] **Task 4.2**: Implement **Layer Styles / Blending Options**
  - [x] Drop Shadow (color, blur, offset X/Y, opacity) and Outline Stroke (color, size, opacity) in `LayerStylesModal.tsx`
  - [x] Real-time hardware-accelerated canvas compositing in `Compositor.ts`
  - [x] Double-click layer item, layer context menu, and `fx` toolbar trigger
- [x] **Task 4.3**: Production Hardening & Polish
  - [x] React ErrorBoundary with recovery options
  - [x] Toast notification container for file I/O operations
  - [x] Brush size hotkeys `[` / `]` and Redo `Ctrl+Shift+Z`
  - [x] Brush dab distance interpolation & Clone Stamp canvas edge clamping
  - [x] 17 Vitest test suites (97 tests passed, 100% green)
