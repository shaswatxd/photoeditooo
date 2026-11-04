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

## Milestone 3: Advanced Color Adjustments
- [ ] **Task 3.1**: Implement **Levels Dialog (`Ctrl+L`)**
  - [ ] Real-time 256-bin histogram calculation
  - [ ] Black, Gamma, and White point sliders with 60 FPS live preview
- [ ] **Task 3.2**: Implement **Curves Dialog (`Ctrl+M`)**
  - [ ] Interactive Bézier curve editor for RGB and R/G/B channels

## Milestone 4: Guides, Snapping & Layer Styles
- [ ] **Task 4.1**: Implement **Ruler Guides & Smart Snapping**
  - [ ] Drag guides out of horizontal and vertical rulers
  - [ ] Magnetic layer snapping to canvas edges and guides
- [ ] **Task 4.2**: Implement **Layer Styles / Blending Options**
  - [ ] Drop Shadow and Stroke layer effects
