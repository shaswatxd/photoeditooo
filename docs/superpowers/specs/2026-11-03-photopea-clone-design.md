# Specification: Photopea Web Application Clone

**Date:** 2026-11-03  
**Status:** Approved  
**Stack:** React 18 / Vite / TypeScript / Tailwind CSS / Lucide Icons / Canvas2D Pipeline  

---

## 1. Overview & Objectives

The goal is to build a full-featured, high-fidelity browser-based image editor inspired directly by **Photopea** and **Adobe Photoshop**. It provides an authentic dark-themed workstation UI, a multi-layer raster canvas engine, interactive drawing and selection tools, layer blend modes, image adjustments, history undo/redo, and comprehensive file import/export capabilities (including image files and PSD support).

---

## 2. Architecture & Technical Design

### 2.1 System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        React 18 + Vite UI Shell                        │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │ Top Menu Bar (File, Edit, Image, Layer, Filter, View)          │   │
│   ├────────────────────────────────────────────────────────────────┤   │
│   │ Tool Options Bar (Contextual controls: size, opacity, font...) │   │
│   ├──────────────┬──────────────────────────────────┬──────────────┤   │
│   │ Tool Dock    │       Document Viewport          │ Right Panels │   │
│   │ (V, M, L,    │  • Rulers (H/V) & Guides         │ • Layers     │   │
│   │  C, I, B,    │  • Pan & Zoom Transform Viewport │ • History    │   │
│   │  E, G, T,    │  • Multi-Layer Canvas Compositor │ • Color/Hex  │   │
│   │  U, H, Z)    │  • Interactive Scratch Overlay   │ • Properties │   │
│   └──────────────┴──────────────────────────────────┴──────────────┘   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Tool events, State actions
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                          State & Engine Layer                          │
│  ┌─────────────────────────────────┐ ┌───────────────────────────────┐ │
│  │ Editor Store (Zustand)          │ │ Canvas Engine                 │ │
│  │ • Active Document & Dimensions  │ │ • Offscreen Layer Buffers     │ │
│  │ • Active Tool & Options         │ │ • Blend Mode Compositor       │ │
│  │ • Selection Mask Path & State   │ │ • Live Overlay Renderer       │ │
│  │ • Foreground / Background Color │ │ • History Snapshot Stack      │ │
│  └─────────────────────────────────┘ └───────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Layer Engine & Compositor

* **Layer Data Model:**
  ```typescript
  interface Layer {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    opacity: number; // 0.0 to 1.0
    blendMode: GlobalCompositeOperation; // 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'difference' | etc.
    x: number;
    y: number;
    width: number;
    height: number;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
  }
  ```
* **Compositing Loop:**
  1. Offscreen staging canvas sized to document dimensions.
  2. Iterate layers from index $0$ (bottom) to $N-1$ (top):
     - If `layer.visible === false`, continue.
     - Set staging `globalAlpha = layer.opacity`.
     - Set staging `globalCompositeOperation = layer.blendMode`.
     - Draw `layer.canvas` at `(layer.x, layer.y)`.
  3. Draw final composite to the Viewport Canvas applying camera transform:
     $$\begin{pmatrix} X_{\text{screen}} \\ Y_{\text{screen}} \end{pmatrix} = \begin{pmatrix} X_{\text{doc}} \cdot \text{scale} + \text{panX} \\ Y_{\text{doc}} \cdot \text{scale} + \text{panY} \end{pmatrix}$$
  4. Render Active Tool Overlay (marching ants marquee, brush outline, crop handles, transform box).

### 2.3 History Engine
* Maintained via snapshot checkpoints:
  * Maximum 50 history steps stored.
  * Every destructive tool release (`pointerup` on brush/eraser/bucket/filter/transform) creates an entry labeled with the action name.
  * Clicking any entry in the History panel jumps directly to that state.
  * Supports universal shortcuts: `Ctrl+Z` (Undo) and `Ctrl+Y` / `Ctrl+Shift+Z` (Redo).

---

## 3. UI Layout & Workspace

### 3.1 Workspace Layout
* **Color Palette:** Authentic Photopea / Photoshop dark grey palette (`#202020`, `#2b2b2b`, `#383838`, `#4d4d4d`, accent `#1e88e5` / `#22c55e`).
* **Top Menu Bar:**
  * **File:** New, Open Image, Open Sample, Save As PNG, Save As JPEG, Save As WEBP, Export PSD, Save Project (.json), Close.
  * **Edit:** Undo, Redo, Cut, Copy, Paste, Free Transform, Fill, Clear.
  * **Image:** Canvas Size, Image Size, Invert, Desaturate, Adjustments (Brightness/Contrast, Hue/Saturation).
  * **Layer:** New Layer, Duplicate Layer, Delete Layer, Merge Down, Flatten Image, Lock/Unlock, Show/Hide.
  * **Filter:** Gaussian Blur, Sharpen, Invert Colors, Grayscale, Edge Detection, Emboss.
  * **View:** Zoom In (`Ctrl +`), Zoom Out (`Ctrl -`), Fit to Screen (`Ctrl 0`), 100% (`Ctrl 1`), Toggle Rulers, Toggle Grid.
* **Tool Options Bar:**
  * Displays dynamic options tailored to the selected tool (e.g., Brush: Size, Hardness, Opacity; Text: Font, Size, Color; Shapes: Fill, Stroke, Radius).
* **Left Tool Dock:**
  * Includes icons with keyboard shortcuts:
    * `V` - Move & Transform Tool
    * `M` - Marquee Selection Tool (Rectangular & Elliptical)
    * `L` - Lasso Selection Tool
    * `C` - Crop Tool (with draggable border handles and aspect ratio constraints)
    * `I` - Eyedropper Tool (picks color directly from canvas)
    * `B` - Brush Tool (variable radius, hardness, smoothing)
    * `S` - Clone Stamp Tool (Alt+Click to set source, paint to clone)
    * `E` - Eraser Tool
    * `G` - Paint Bucket Tool (Flood fill with tolerance)
    * `T` - Text Tool (creates editable text on canvas with font/size options)
    * `U` - Shape Tool (Rectangle, Rounded Rectangle, Ellipse, Line)
    * `H` - Hand / Pan Tool (`Spacebar + Drag`)
    * `Z` - Zoom Tool (`Alt` for zoom out, click to zoom in)
  * Color Swatch box: Foreground & Background color pickers, Swap button (`X`), Reset to Black/White (`D`).
* **Right Dockable Panels:**
  * **Tabbed Panel 1:** Layers (blend mode picker, opacity slider, drag reorder, eyeball visibility, lock button, new/duplicate/delete/merge buttons) + History (action step list).
  * **Tabbed Panel 2:** Color Picker (interactive gradient box + hue slider + hex/RGB) + Swatches.
  * **Tabbed Panel 3:** Info / Properties (coordinates, width, height, active layer properties).

---

## 4. Image Processing & Filters

* **Pixel Pipeline (Typed Arrays):**
  * Manipulations execute on `ImageData.data` (`Uint8ClampedArray`):
    * **Brightness / Contrast:** $C' = (C - 128) \times \text{contrastFactor} + 128 + \text{brightness}$.
    * **Hue / Saturation:** Converts RGB $\leftrightarrow$ HSL, adjusts delta, converts back.
    * **Invert:** $C' = 255 - C$.
    * **Grayscale:** Luminance formula $Y = 0.299R + 0.587G + 0.114B$.
    * **Convolution Filters (Gaussian Blur, Sharpen, Edge Detect):** Fast kernel convolution applied per-channel with edge padding.

---

## 5. File I/O & Formats

* **New Document Dialog:** Presets for HD (1920x1080), Instagram Square (1080x1080), 4K, Custom Width/Height, Background (White, Transparent, Black).
* **Opening Files:**
  * File picker input & drag-and-drop support onto viewport.
  * Loads PNG, JPG, WEBP, SVG, and PSD (via `ag-psd` parser).
* **Exporting:**
  * **Raster:** Export merged composite or individual layer as PNG (preserving alpha), JPEG, or WEBP.
  * **Project State:** Save as `.photopea` / `.json` package holding full layer stack, properties, and image payloads.
  * **PSD:** Export multi-layer PSD using `ag-psd`.

---

## 6. Verification & Test Plan

1. **Layer Operations:**
   * Verify layer creation, deletion, reordering, visibility toggle, opacity change, and blend modes (`multiply`, `screen`, `overlay`).
2. **Tools:**
   * Verify drawing with Brush, erasing with Eraser, flood-fill with Paint Bucket.
   * Verify Marquee selection restricting tool operations to the selected region.
   * Verify Move tool translating layers without clipping.
   * Verify Crop tool resizing canvas and layer buffers accurately.
   * Verify Text tool rendering sharp typography onto active/new layer.
3. **Undo / Redo:**
   * Verify 10 consecutive tool operations can be reversed and restored cleanly.
4. **Export & Import:**
   * Verify opening a sample image, adding layers, and exporting as a lossless PNG.
   * Verify opening and parsing a PSD with layer hierarchy.
