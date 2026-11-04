# Photoeditooo — Master Roadmap & Feature Specification

## Vision
Transform **`photoeditooo`** into the premier zero-server, high-performance in-browser raster graphics workstation—matching and exceeding Photopea with native HiDPI rendering, instant offline capabilities, and professional Adobe Photoshop workflow parity.

---

## Architecture Foundations
- **Platform**: React 18, TypeScript, TailwindCSS, HTML5 Canvas 2D + Web Workers.
- **State Engine**: Zustand with atomic action dispatches and 25-level snapshot history manager.
- **Rendering**: True HiDPI `window.devicePixelRatio` backbuffers, double-buffered offscreen compositing, 12 blend modes.
- **Storage & I/O**: Local in-browser privacy, ag-psd PSD read/write, JSON project serialization, zero server transmission.

---

## Phased Feature Roadmap

### Phase 1: High-Impact Power Tools (Selection & Transform)
- **Task 1.1**: **Magic Wand Selection Tool (`W`)**
  - Contiguous / non-contiguous color-range flood fill into `SelectionMask`.
  - Configurable tolerance slider (0-100) and anti-alias edge smoothing.
- **Task 1.2**: **Interactive Free Transform (`Ctrl+T`)**
  - Interactive canvas bounding box with 8 scale handles + rotation pivot.
  - Shift-to-constrain aspect ratio, Alt-to-scale-from-center, Enter to apply, Escape to cancel.
- **Task 1.3**: **Photoshop-Style 2D Spectrum Color Picker Modal**
  - Full 2D Saturation-Value box + Hue spectrum bar.
  - RGB, HSL, Hex inputs, Current vs New color comparator.

### Phase 2: Photo Retouching & Healing
- **Task 2.1**: **Spot Healing Brush Tool (`J`)**
  - Seamless blemish / scratch removal on documents and portraits.
  - Boundary-sampling patch synthesis algorithm for texture-aware inpainting.
- **Task 2.2**: **Dodge, Burn & Sponge Tools (`O`)**
  - Selective exposure manipulation: Shadows/Midtones/Highlights exposure with soft brush profile.

### Phase 3: Pro Color Grading & Tone Controls
- **Task 3.1**: **Levels Adjustment Dialog (`Ctrl+L`)**
  - 256-bin real-time luminance histogram.
  - Black point, White point, and Midtone Gamma sliders with 60 FPS live preview.
- **Task 3.2**: **Curves Adjustment Dialog (`Ctrl+M`)**
  - Interactive Bézier curve editor for composite RGB and individual Red/Green/Blue color channels.

### Phase 4: Precision Guides & Layout
- **Task 4.1**: **Ruler Guides & Smart Snapping**
  - Drag guide lines directly from horizontal/vertical rulers.
  - Magnetic snapping to canvas edges, center axes, and custom guides.
- **Task 4.2**: **Layer Styles / Blending Options**
  - Drop Shadow (distance, blur, angle, opacity) and Outline Stroke effects.

---

## Success Criteria & Quality Gates
1. **Zero Degradation**: All 54+ existing tests continue to pass at 100%.
2. **HiDPI Sharpness**: Every new overlay, handle, and guide must render with `devicePixelRatio` crispness.
3. **Memory Safety**: Operations must respect `clampDimensions` and avoid unbounded heap allocations.
4. **Cross-Platform**: Tested on Desktop, iPad/Tablet, and Mobile viewports.
