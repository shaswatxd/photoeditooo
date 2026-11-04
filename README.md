# photoeditooo 🎨

> High-performance, client-side, in-browser photo & graphic editor workstation.

[![Deploy with Vercel](https://vercel.com/button)](https://photoeditooo.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Build & Test](https://img.shields.io/badge/Tests-138%20passing-brightgreen.svg)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6.svg)]()

**Live Application:** [https://photoeditooo.vercel.app](https://photoeditooo.vercel.app)

---

## ✨ Key Features

### 🖼️ Multi-Layer Raster Engine
- **Independent Canvas Buffers**: Each layer maintains its own dedicated HTML5 Canvas 2D buffer with sub-pixel coordinate positioning, bounding-box union calculations, and adaptive memory reclamation.
- **Photoshop Blend Modes**: Hardware-accelerated 2D compositing blend modes (`normal`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color-dodge`, `color-burn`, `hard-light`, `soft-light`, `difference`, `exclusion`).
- **Layer Operations**: Real-time opacity (0–100%), visibility toggles, lock/unlock protection, layer duplication, layer deletion, appearance-preserving merge down with layer styles, and drag-and-drop z-index reordering.
- **Layer Styles**: Drop Shadow (color, blur, x/y offsets, opacity) and Outline Stroke (color, size, opacity) with cached convolution passes.
- **Live Thumbnails**: Real-time layer raster miniature preview canvases in the layer panel.

### 🖌️ Interactive Drawing & Retouching
- **Brush Tool (`B`)**: Smooth quadratic Bézier curve interpolation with dynamic size, opacity, and hardness calibration.
- **Eraser Tool (`E`)**: Non-destructive alpha eraser with size adjustments.
- **Clone Stamp (`S`)**: Source-point sampling (`Alt + Click`) with live aligned offset cloning.
- **Spot Healing Brush**: Seamless inpainting from surrounding texture boundaries with point-resampling.
- **Dodge & Burn Tools (`O`)**: Tonal retouching for Highlights, Midtones, and Shadows with customizable exposure.
- **Paint Bucket (`G`)**: Optimized 4-way breadth-first search (BFS) flood fill with custom color tolerance using flat `Int32Array` buffers.
- **Vector Shapes (`U`)**: Clean geometric rendering of Rectangles, Ellipses, and Straight Lines with fill and stroke customization.
- **Typography (`T`)**: Scalable text rendering with font family, size, and color controls.
- **Eyedropper (`I`)**: Real-time pixel color inspection across all visible composite layers.

### ✂️ Precision Selection & Cropping
- **Marquee Tools (`M`)**: Rectangular and Elliptical selection masks with animated marching ants overlays.
- **Polygonal Lasso (`L`)**: Freehand lasso path tracing with real-time feedback and ray-casting point-in-polygon clipping.
- **Magic Wand (`W`)**: Contiguous and non-contiguous color region selection with bounded memory traversal.
- **Destructive Crop Tool (`C`)**: Rule-of-thirds grid overlay with aspect ratio presets (`Freeform`, `1:1 Square`, `16:9`, `4:3`) and canvas trimming.

### 🎛️ Pixel Adjustments & Convolution Filters
- **Color Adjustments**: Real-time Brightness, Contrast, Hue rotation (-180° to +180°), and Saturation.
- **Pro Tonal Curves & Levels**: Interactive 3-point histogram input/output levels mapping and multi-point cubic Bézier tone curves.
- **Instant Tonal Filters**: Invert (`Ctrl+I`), Desaturate / Grayscale (`Ctrl+Shift+U`).
- **Convolution Engine**: 3×3 matrix kernels for Gaussian Blur, Sharpening, Edge Detection (Sobel/Laplacian), and Emboss.

### 📁 Universal Import & Export (PSD Support)
- **Adobe Photoshop PSD**: Native bidirectional parsing and exporting of multi-layer PSD files via `ag-psd`.
- **PSD Interoperability Capability Matrix**:
  | Feature | Status | Notes |
  | :--- | :--- | :--- |
  | Multi-Layer Structure | ✅ Supported | Full layer tree with coordinates, dimensions & names |
  | Layer Opacity | ✅ Supported | Full 0.0 to 1.0 (including 0 opacity preserved) |
  | Blend Modes | ✅ Supported | Bidirectional mapping between Canvas 2D and Photoshop blend modes |
  | Group Hierarchy | ✅ Supported | Recursive extraction and visual flattening of PSD group contents |
  | Layer Raster Pixels | ✅ Supported | High-fidelity RGBA canvas pixel buffers |
  | Live Editable Text | ⏳ Unsupported | Text layers are rasterized into pixel layers upon PSD import |
  | Vector Smart Objects | ⏳ Unsupported | Embedded smart objects rasterized to standard pixel layers |
  | PSD Layer Effects Import | ⏳ Unsupported | Photoshop layer effect structs are not parsed; in-app styles export as raster |
  | Adjustment Layers | ⏳ Unsupported | Adjustment layers flattened into underlying raster canvases |
- **Standard Image Formats**: Export clean transparent PNGs, mat-backed JPEGs, and modern WEBPs via `canvas.toBlob` and `URL.createObjectURL` (zero Base64 memory bloat).
- **Project Serialization**: Save and resume `.photoeditooo` project bundles containing all layers, dimensions, styles, and metadata with schema validation.
- **Drag & Drop**: Seamlessly drag and drop any supported image or PSD directly into the workspace.

### 📱 Responsive Workstation & Touch Navigation
- **Desktop, Tablet & Mobile Ready**: Adaptive 3-tier breakpoint menubar (`< 520px` compact phone, `520–767px` large phone, `>= 768px` desktop) with collapsible slide-out drawer for tools and panels.
- **Native Touch Gestures**: Two-finger pinch-to-zoom and two-finger pan with automatic tool stroke suppression.
- **Interactive Rulers & Pixel Grid**: Document-anchored rulers with real-time coordinate tracking and toggleable alignment grid.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action | Shortcut | Action |
| :--- | :--- | :--- | :--- |
| `V` | Move / Transform Tool | `Ctrl + Z` | Undo |
| `M` | Marquee Selection | `Ctrl + Y` / `Ctrl+Shift+Z` | Redo |
| `L` | Lasso Selection | `Ctrl + D` | Deselect |
| `W` | Magic Wand Tool | `Ctrl + J` | Duplicate Layer |
| `C` | Crop Tool (`Enter` to apply) | `Ctrl + E` | Merge Down Layer |
| `I` | Eyedropper | `Ctrl + I` | Invert Layer |
| `B` | Brush Tool | `Ctrl + Shift + U` | Desaturate |
| `S` | Clone Stamp (`Alt+Click` source) | `Ctrl + +` / `Ctrl + -` | Zoom In / Out |
| `E` | Eraser Tool | `Ctrl + 1` / `Ctrl + 0` | Fit 100% |
| `G` | Paint Bucket Tool | `Space + Drag` | Pan Canvas |
| `T` | Type Tool | `X` | Swap Colors |
| `U` | Shape Tool | `D` | Reset Colors (Black/White) |
| `H` | Hand Tool | `Z` | Zoom Tool |

---

## 🛡️ Security & Privacy

`photoeditooo` adheres to strict client-side data isolation standards:

- **100% Local In-Memory Processing**: Images never leave the client's browser. Zero cloud uploads, telemetry, analytics, or server storage.
- **Strict Content Security Policy (CSP)**: Hardened headers with `frame-ancestors 'none'`, script execution locked strictly to `'self'`, and restrictive browser permissions policy.
- For vulnerability reports, see [SECURITY.md](SECURITY.md).

---

## 🛠️ Tech Stack & Architecture

- **Framework**: React 18, TypeScript, Vite
- **Styling**: Tailwind CSS
- **State Management**: Zustand
- **Graphics Engine**: HTML5 Canvas 2D with adaptive history memory budget (192MB cap)
- **Performance Roadmap**: Multi-threaded Web Workers and WebAssembly compute kernels for large convolution filters
- **PSD Engine**: `ag-psd`
- **Icons**: Lucide React
- **Testing**: Vitest (138 unit tests across 26 test suites)

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm or pnpm

### Installation

```bash
# Clone the repository
git clone https://github.com/shaswatxd/photoeditooo.git
cd photoeditooo

# Install dependencies
npm install

# Start local development server
npm run dev
```

### Build & Test

```bash
# Run unit tests
npm test

# Build production bundle
npm run build

# Preview production build
npm run preview
```

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
