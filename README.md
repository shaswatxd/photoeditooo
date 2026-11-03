# photoeditooo 🎨

> High-performance, client-side, in-browser photo & graphic editor workstation.

[![Deploy with Vercel](https://vercel.com/button)](https://photoeditooo.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Build & Test](https://img.shields.io/badge/Tests-35%20passing-brightgreen.svg)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6.svg)]()

**Live Application:** [https://photoeditooo.vercel.app](https://photoeditooo.vercel.app)

---

## ✨ Key Features

### 🖼️ Multi-Layer Raster Engine
- **Independent Canvas Buffers**: Each layer maintains its own dedicated HTML5 Offscreen Canvas buffer with customizable dimensions and position coordinates.
- **Photoshop Blend Modes**: Full hardware-accelerated blend modes (`normal`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color-dodge`, `color-burn`, `difference`, `exclusion`).
- **Layer Operations**: Real-time opacity (0–100%), visibility toggles, lock/unlock protection, layer duplication, layer deletion, merge down, and drag-and-drop z-index reordering.
- **Live Thumbnails**: Real-time layer raster miniature preview canvases in the layer panel.

### 🖌️ Interactive Drawing & Retouching
- **Brush Tool (`B`)**: Smooth quadratic Bézier curve interpolation with dynamic size, opacity, and hardness calibration.
- **Eraser Tool (`E`)**: Non-destructive alpha eraser with size adjustments.
- **Clone Stamp (`S`)**: Source-point sampling (`Alt + Click`) with live aligned offset cloning.
- **Paint Bucket (`G`)**: Optimized 4-way breadth-first search (BFS) flood fill with custom color tolerance using flat `Int32Array` buffers.
- **Vector Shapes (`U`)**: Clean geometric rendering of Rectangles, Ellipses, and Straight Lines with fill and stroke customization.
- **Typography (`T`)**: Scalable text rendering with font family, size, and color controls.
- **Eyedropper (`I`)**: Real-time pixel color inspection and swatch selection.

### ✂️ Precision Selection & Cropping
- **Marquee Tools (`M`)**: Rectangular and Elliptical selection masks with animated marching ants overlays.
- **Polygonal Lasso (`L`)**: Freehand lasso path tracing with real-time feedback and ray-casting point-in-polygon clipping.
- **Crop Tool (`C`)**: Rule-of-thirds grid overlay with aspect ratio presets (`Freeform`, `1:1 Square`, `16:9`, `4:3`) and single-key commit (`Enter`).

### 🎛️ Pixel Adjustments & Convolution Filters
- **Color Adjustments**: Real-time Brightness, Contrast, Hue rotation (-180° to +180°), and Saturation.
- **Instant Tonal Filters**: Invert (`Ctrl+I`), Desaturate / Grayscale (`Ctrl+Shift+U`).
- **Convolution Engine**: 3×3 matrix kernels for Gaussian Blur, Sharpening, Edge Detection (Sobel/Laplacian), and Emboss.

### 📁 Universal Import & Export (PSD Support)
- **Adobe Photoshop PSD**: Native bidirectional parsing and exporting of multi-layer PSD files via `ag-psd`.
- **Standard Image Formats**: Export clean transparent PNGs, mat-backed JPEGs, and modern WEBPs.
- **Project Serialization**: Save and resume `.photoeditooo` project bundles containing all layers, dimensions, and metadata.
- **Drag & Drop**: Seamlessly drag and drop any supported image or PSD directly into the workspace.

### 📱 Responsive Workstation & Touch Navigation
- **Desktop & Mobile Ready**: Clean collapsible slide-out drawer for tools and panels on mobile screens.
- **Native Touch Gestures**: Two-finger pinch-to-zoom and two-finger pan with automatic tool stroke suppression.
- **Interactive Rulers & Pixel Grid**: Document-anchored rulers with real-time coordinate tracking and toggleable alignment grid.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action | Shortcut | Action |
| :--- | :--- | :--- | :--- |
| `V` | Move / Transform Tool | `Ctrl + Z` | Undo |
| `M` | Marquee Selection | `Ctrl + Y` / `Ctrl+Shift+Z` | Redo |
| `L` | Lasso Selection | `Ctrl + D` | Deselect |
| `C` | Crop Tool (`Enter` to apply) | `Ctrl + J` | Duplicate Layer |
| `I` | Eyedropper | `Ctrl + E` | Merge Down Layer |
| `B` | Brush Tool | `Ctrl + I` | Invert Layer |
| `S` | Clone Stamp (`Alt+Click` source) | `Ctrl + Shift + U` | Desaturate |
| `E` | Eraser Tool | `Ctrl + +` / `Ctrl + -` | Zoom In / Out |
| `G` | Paint Bucket Tool | `Ctrl + 1` / `Ctrl + 0` | Fit 100% |
| `T` | Type Tool | `Space + Drag` | Pan Canvas |
| `U` | Shape Tool | `X` | Swap Colors |
| `H` | Hand Tool | `D` | Reset Colors (Black/White) |

---

## 🛡️ Security & Privacy

`photoeditooo` adheres to strict client-side data isolation standards:

- **100% Local In-Memory Processing**: Images never leave the client's browser. No cloud uploads, telemetry, or server storage.
- **Strict Content Security Policy (CSP)**: Hardened headers with `frame-ancestors 'none'` to block clickjacking, nosniff MIME protection, and restrictive permissions policy.
- For vulnerability reports, see [SECURITY.md](SECURITY.md).

---

## 🛠️ Tech Stack

- **Framework**: React 18, TypeScript, Vite
- **Styling**: Tailwind CSS
- **State Management**: Zustand
- **PSD Engine**: `ag-psd`
- **Icons**: Lucide React
- **Testing**: Vitest (35 unit tests)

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
