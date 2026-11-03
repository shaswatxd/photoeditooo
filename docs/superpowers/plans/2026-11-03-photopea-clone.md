# Photopea Clone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, high-fidelity browser-based image editor clone of Photopea with Photoshop-style dark UI, multi-layer canvas compositor, full tool ecosystem, pixel adjustments/filters, history engine, and image/PSD file support.

**Architecture:** A modern modular architecture with React 18 and Tailwind CSS for the workstation UI shell, decoupled from a high-performance Canvas2D layer compositor with offscreen layer buffers, typed-array pixel filter engine, and snapshot history manager.

**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Zustand, ag-psd, Vitest.

**Spec:** [docs/superpowers/specs/2026-11-03-photopea-clone-design.md](file:///c:/Users/Shaswatxd/Desktop/New%20folder%20(2)/docs/superpowers/specs/2026-11-03-photopea-clone-design.md)

## Global Constraints

- Must run completely in the browser with zero required backend services.
- Responsive dark-themed workspace matching Photopea / Photoshop design language (`#202020`, `#2b2b2b`, `#383838`).
- Offscreen canvas for every layer with independent dimensions, translation offsets, opacity, and blend modes.
- Marching-ants selection mask boundary rendered on an interactive scratch overlay canvas.
- Universal keyboard shortcuts (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+J`, `V`, `M`, `B`, `E`, `G`, `T`, `Space+Drag`, etc.).

## Review Focus

- Layer blend mode compositing matches Photoshop standard blending results (`multiply`, `screen`, `overlay`, `darken`, `lighten`).
- Selection mask restricts drawing, bucket fill, and eraser strictly to within the bounded selection.
- Undo/Redo restores layer positions, opacity, visibility, and pixel contents without state corruption.
- Canvas pan and zoom keeps crisp rendering and translates cursor coordinates accurately to document space.
- Image import and export preserves dimensions, transparency, and alpha channels cleanly.

---

### Task 1: Project Scaffolding & Setup

**Files:**
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `tailwind.config.js`
- Create: `postcss.config.js`
- Create: `index.html`
- Create: `src/types/editor.ts`
- Create: `tests/setup.test.ts`

**Interfaces:**
- Produces: Base types (`Layer`, `ToolType`, `BlendMode`, `DocumentState`, `Point`, `Rect`) in `src/types/editor.ts`.

- [ ] **Step 1: Write setup test**
  Write `tests/setup.test.ts` asserting basic environment and math utilities work under Vitest.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm test`
  Expected: FAIL (no test runner/dependencies installed yet)
- [ ] **Step 3: Scaffold Vite + React + TypeScript + Tailwind + Vitest**
  Initialize `package.json` with scripts (`dev`, `build`, `test`), install dependencies (`react`, `react-dom`, `lucide-react`, `zustand`, `ag-psd`), dev dependencies (`vite`, `typescript`, `tailwindcss`, `postcss`, `autoprefixer`, `vitest`), and create config files.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npm test`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add . && git commit -m "chore: scaffold project with React, TypeScript, Tailwind, and Vitest"`

---

### Task 2: Core Layer & Compositor Engine

**Files:**
- Create: `src/core/Layer.ts`
- Create: `src/core/Compositor.ts`
- Create: `tests/engine/compositor.test.ts`

**Interfaces:**
- Consumes: `Layer`, `BlendMode` from `src/types/editor.ts`
- Produces: `Layer` class with offscreen canvas buffer, `Compositor.compositeLayers(layers, targetCtx, width, height)`

- [ ] **Step 1: Write compositor tests**
  Write `tests/engine/compositor.test.ts` testing:
  - Layer initialization with offscreen canvas
  - Drawing to a layer
  - Compositing two layers with `source-over`, `multiply`, and opacity
  - Visibility skipping (hidden layers not drawn)
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/engine/compositor.test.ts`
  Expected: FAIL (`Layer` and `Compositor` not implemented)
- [ ] **Step 3: Implement `Layer.ts` and `Compositor.ts`**
  - Implement `Layer` class: `id`, `name`, `visible`, `opacity`, `blendMode`, `locked`, `x`, `y`, `width`, `height`, `canvas`, `ctx`.
  - Implement `Compositor`: renders visible layers bottom-to-top onto a destination context with proper composite operation and alpha.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/engine/compositor.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/ tests/engine/ && git commit -m "feat: implement Layer and Compositor engine"`

---

### Task 3: History & Undo/Redo Engine

**Files:**
- Create: `src/core/HistoryManager.ts`
- Create: `tests/engine/history.test.ts`

**Interfaces:**
- Consumes: `Layer` from `src/core/Layer.ts`
- Produces: `HistoryManager` class with `pushState(description, layers)`, `undo()`, `redo()`, `canUndo()`, `canRedo()`, `getEntries()`

- [ ] **Step 1: Write history tests**
  Write `tests/engine/history.test.ts` testing:
  - Pushing initial state and subsequent states
  - `undo()` returns previous layer snapshot
  - `redo()` restores undone snapshot
  - Pushing state after undo discards future redo branch
  - Stack size limit (50 max states)
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/engine/history.test.ts`
  Expected: FAIL (`HistoryManager` not implemented)
- [ ] **Step 3: Implement `HistoryManager.ts`**
  Implements deep layer snapshot cloning using `createImageData` / `putImageData` or canvas buffer copying.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/engine/history.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/HistoryManager.ts tests/engine/history.test.ts && git commit -m "feat: implement HistoryManager for undo/redo"`

---

### Task 4: Interactive Tools Engine (Brush, Eraser, Bucket, Eyedropper, Selection)

**Files:**
- Create: `src/core/tools/BaseTool.ts`
- Create: `src/core/tools/BrushTool.ts`
- Create: `src/core/tools/EraserTool.ts`
- Create: `src/core/tools/PaintBucketTool.ts`
- Create: `src/core/tools/EyedropperTool.ts`
- Create: `src/core/tools/SelectionTool.ts`
- Create: `src/core/SelectionMask.ts`
- Create: `tests/engine/tools.test.ts`

**Interfaces:**
- Consumes: `Layer` from `src/core/Layer.ts`
- Produces: `BrushTool`, `EraserTool`, `PaintBucketTool` (flood-fill algorithm with tolerance), `EyedropperTool`, and `SelectionMask` (rectangular, elliptical, lasso selection).

- [ ] **Step 1: Write tools tests**
  Write `tests/engine/tools.test.ts` testing:
  - Brush stroke modifies layer pixels along path
  - Eraser clears pixels to transparent
  - Paint Bucket fills contiguous matching color area
  - Eyedropper samples correct RGBA from composited pixel
  - Selection mask restricts drawing boundaries
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/engine/tools.test.ts`
  Expected: FAIL (tools not implemented)
- [ ] **Step 3: Implement tools & SelectionMask**
  - Implement `BrushTool` with customizable size, opacity, hardness, and color.
  - Implement `EraserTool` with `destination-out` composite operation.
  - Implement `PaintBucketTool` using breadth-first search / scanline flood-fill on `Uint8ClampedArray` with tolerance threshold.
  - Implement `EyedropperTool` reading pixel data.
  - Implement `SelectionMask` supporting Rectangular, Elliptical, and Lasso regions with `clip()` bounding.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/engine/tools.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/tools/ src/core/SelectionMask.ts tests/engine/tools.test.ts && git commit -m "feat: implement drawing, erasing, bucket fill, and selection tools"`

---

### Task 5: Shapes, Typography, Transform & Crop

**Files:**
- Create: `src/core/tools/ShapeTool.ts`
- Create: `src/core/tools/TextTool.ts`
- Create: `src/core/tools/TransformTool.ts`
- Create: `src/core/tools/CropTool.ts`
- Create: `src/core/tools/CloneStampTool.ts`
- Create: `tests/engine/transform_and_shapes.test.ts`

**Interfaces:**
- Consumes: `Layer` from `src/core/Layer.ts`
- Produces: Shape rasterizer (Rectangle, Rounded Rectangle, Ellipse, Line), Text renderer, Transform handler (translation & resize), Crop executor (resizes document and clips layers), Clone Stamp tool.

- [ ] **Step 1: Write transform and shapes tests**
  Write `tests/engine/transform_and_shapes.test.ts` testing:
  - Shape rendering (rect, circle) with fill & stroke
  - Text rendering with font & size
  - Crop tool resizing canvas and recalculating layer bounds
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/engine/transform_and_shapes.test.ts`
  Expected: FAIL
- [ ] **Step 3: Implement ShapeTool, TextTool, TransformTool, CropTool, CloneStampTool**
  - `ShapeTool`: draws vector shapes with fill color, stroke color, and stroke width.
  - `TextTool`: creates text layer or draws text with font family, size, color, bold/italic.
  - `TransformTool`: translates layer $(x, y)$ or resizes layer buffer.
  - `CropTool`: computes crop rectangle, clips layers, updates document width/height.
  - `CloneStampTool`: records source anchor point and clones pixels to destination.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/engine/transform_and_shapes.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/tools/ tests/engine/transform_and_shapes.test.ts && git commit -m "feat: implement shapes, text, transform, crop, and clone stamp tools"`

---

### Task 6: Image Adjustments & Convolution Filters

**Files:**
- Create: `src/core/filters/Adjustments.ts`
- Create: `src/core/filters/Convolution.ts`
- Create: `tests/engine/filters.test.ts`

**Interfaces:**
- Consumes: `ImageData` from `CanvasRenderingContext2D`
- Produces: `applyBrightnessContrast()`, `applyHueSaturation()`, `applyInvert()`, `applyGrayscale()`, `applyGaussianBlur()`, `applySharpen()`, `applyEdgeDetect()`

- [ ] **Step 1: Write filter tests**
  Write `tests/engine/filters.test.ts` verifying:
  - Invert flips RGB values ($255 - C$)
  - Grayscale computes luminance $(0.299R + 0.587G + 0.114B)$
  - Brightness/Contrast shifts values correctly
  - Convolution kernel calculation works on test pixels
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/engine/filters.test.ts`
  Expected: FAIL
- [ ] **Step 3: Implement Adjustments.ts and Convolution.ts**
  - Typed-array pixel adjustments (`Uint8ClampedArray`).
  - Convolution engine with kernel weights and edge padding for Blur, Sharpen, and Edge Detect.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/engine/filters.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/filters/ tests/engine/filters.test.ts && git commit -m "feat: implement image adjustments and convolution filters"`

---

### Task 7: Central Editor Store & Keyboard Shortcut System

**Files:**
- Create: `src/store/useEditorStore.ts`
- Create: `src/hooks/useKeyboardShortcuts.ts`
- Create: `tests/store/store.test.ts`

**Interfaces:**
- Consumes: `Layer`, `HistoryManager`, `Compositor`, `BaseTool`
- Produces: Reactive Zustand store orchestrating document state, active tool, layers, colors, selection, pan/zoom, and global keyboard shortcuts (`V`, `M`, `L`, `C`, `I`, `B`, `S`, `E`, `G`, `T`, `U`, `H`, `Z`, `Ctrl+Z`, `Ctrl+Y`, `Ctrl+J`, `Ctrl+D`, `Ctrl+0`, etc.).

- [ ] **Step 1: Write store tests**
  Write `tests/store/store.test.ts` verifying:
  - Layer addition, removal, reordering, duplicate, and merge down
  - Tool selection and option mutation (size, opacity, colors)
  - Undo and Redo triggers through store actions
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/store/store.test.ts`
  Expected: FAIL
- [ ] **Step 3: Implement useEditorStore and useKeyboardShortcuts**
  - Fully reactive Zustand store with action creators.
  - Custom React hook managing keyboard shortcuts, preventing browser collisions for `Ctrl+Z`, `Ctrl+S`, `Ctrl+O`.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/store/store.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/store/ src/hooks/ tests/store/ && git commit -m "feat: implement editor store and keyboard shortcuts hook"`

---

### Task 8: UI Workspace - Top Menu Bar & Tool Options Bar

**Files:**
- Create: `src/components/menubar/MenuBar.tsx`
- Create: `src/components/menubar/MenuDropdown.tsx`
- Create: `src/components/toolbar/ToolOptionsBar.tsx`
- Create: `src/components/modals/NewDocumentModal.tsx`
- Create: `src/components/modals/AdjustmentsModal.tsx`
- Create: `src/components/modals/CanvasSizeModal.tsx`

**Interfaces:**
- Consumes: `useEditorStore`
- Produces: Top Menu Bar (`File`, `Edit`, `Image`, `Layer`, `Filter`, `View`) and dynamic Tool Options Bar (Brush size/hardness, Text font/size, Shape stroke/fill, Crop controls, etc.)

- [ ] **Step 1: Implement MenuBar and MenuDropdown components**
  Authentic dark grey styling with cascading menus and active shortcut badges.
- [ ] **Step 2: Implement ToolOptionsBar**
  Displays context-specific sliders, dropdowns, and color pickers for the active tool.
- [ ] **Step 3: Implement NewDocumentModal, AdjustmentsModal, CanvasSizeModal**
  - Preset dimensions (HD, 4K, Square) and custom dimensions.
  - Adjustments modal with real-time sliders (Brightness, Contrast, Hue, Saturation).
- [ ] **Step 4: Verify rendering and interactions**
  Verify menu opening, option clicking, and modal opening/closing.
- [ ] **Step 5: Commit**
  `git add src/components/menubar/ src/components/toolbar/ src/components/modals/ && git commit -m "feat: add Top Menu Bar, Tool Options Bar, and dialog modals"`

---

### Task 9: UI Workspace - Left Tool Dock & Right Panels

**Files:**
- Create: `src/components/tooldock/ToolDock.tsx`
- Create: `src/components/tooldock/ColorSwatches.tsx`
- Create: `src/components/panels/LayersPanel.tsx`
- Create: `src/components/panels/HistoryPanel.tsx`
- Create: `src/components/panels/ColorPanel.tsx`
- Create: `src/components/panels/PropertiesPanel.tsx`
- Create: `src/components/panels/RightSidebar.tsx`

**Interfaces:**
- Consumes: `useEditorStore`
- Produces: Left vertical tool dock with active tool selection, nested options, and color picker. Right panel stack with tabbed panels (Layers, History, Color, Properties).

- [ ] **Step 1: Implement ToolDock and ColorSwatches**
  - Icons for all tools with active highlight, hotkey tooltips, and Foreground/Background color swatches with swap (`X`) and reset (`D`).
- [ ] **Step 2: Implement LayersPanel**
  - Blend mode selector, opacity slider.
  - Layer item rows with thumbnail preview, title, eye visibility toggle, lock toggle, drag-and-drop reorder, active selection.
  - Action footer: Delete, Duplicate, New Layer, Merge Down.
- [ ] **Step 3: Implement HistoryPanel, ColorPanel, and PropertiesPanel**
  - History step list with click-to-revert.
  - Interactive 2D gradient color picker + Hue slider + Hex input.
  - Properties panel showing document dimensions, cursor location, and zoom level.
- [ ] **Step 4: Assemble RightSidebar**
  - Tabbed collapsible panel container matching Photopea dark theme.
- [ ] **Step 5: Commit**
  `git add src/components/tooldock/ src/components/panels/ && git commit -m "feat: implement Tool Dock and Right Panels (Layers, History, Color, Properties)"`

---

### Task 10: Document Viewport - Canvas, Pan, Zoom, Rulers & Overlays

**Files:**
- Create: `src/components/viewport/DocumentViewport.tsx`
- Create: `src/components/viewport/Rulers.tsx`
- Create: `src/components/viewport/CanvasRenderer.tsx`
- Create: `src/components/viewport/OverlayCanvas.tsx`
- Create: `src/components/viewport/DocumentTabs.tsx`

**Interfaces:**
- Consumes: `useEditorStore`, `Compositor`, `BaseTool`
- Produces: Interactive document viewport with mouse pointer event dispatching, pan & zoom matrix, horizontal/vertical rulers, and scratch overlay for live previews.

- [ ] **Step 1: Implement DocumentTabs & Rulers**
  - Document tabs bar showing open files with close button.
  - Rulers tracking mouse coordinates with guide markers.
- [ ] **Step 2: Implement CanvasRenderer**
  - Main viewport canvas rendering composited layers using requestAnimationFrame.
  - Smooth pan (`Space + Drag` or middle click) and zoom (mouse wheel / `Z` tool).
- [ ] **Step 3: Implement OverlayCanvas**
  - Live brush cursor circle.
  - Animated marching ants selection outline.
  - Free transform and crop bounding boxes with resize handles.
- [ ] **Step 4: Assemble DocumentViewport**
  Coordinates mouse/pointer events (`pointerdown`, `pointermove`, `pointerup`) with the active tool.
- [ ] **Step 5: Commit**
  `git add src/components/viewport/ && git commit -m "feat: implement document viewport with canvas renderer, pan/zoom, rulers, and overlay"`

---

### Task 11: File I/O - Images, PSD Parsing, and Project Export

**Files:**
- Create: `src/core/io/ImageLoader.ts`
- Create: `src/core/io/ImageExporter.ts`
- Create: `src/core/io/PsdHandler.ts`
- Create: `src/core/io/ProjectSerializer.ts`
- Create: `tests/io/io.test.ts`

**Interfaces:**
- Consumes: `useEditorStore`, `Layer`
- Produces: Functions to open images (`PNG`, `JPEG`, `WEBP`, `SVG`), import PSD files via `ag-psd`, export as PNG, JPEG, WEBP, or multi-layer PSD, and save/load `.photopea` JSON projects.

- [ ] **Step 1: Write I/O tests**
  Write `tests/io/io.test.ts` verifying project serialization to JSON and image blob creation.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/io/io.test.ts`
  Expected: FAIL
- [ ] **Step 3: Implement ImageLoader, ImageExporter, PsdHandler, ProjectSerializer**
  - `ImageLoader`: reads File/Blob, creates HTMLImageElement, scales and converts to `Layer`.
  - `ImageExporter`: exports composite canvas to PNG, JPEG, WEBP with download prompt.
  - `PsdHandler`: reads PSD buffer with `readPsd`, maps PSD layers to internal `Layer`s; writes `writePsd`.
  - `ProjectSerializer`: serializes/deserializes full project with all layers and metadata.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/io/io.test.ts`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add src/core/io/ tests/io/ && git commit -m "feat: implement file I/O for images, PSD parsing, and project export"`

---

### Task 12: Application Integration, Sample Templates & Final Polish

**Files:**
- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Create: `src/assets/sampleImage.ts`
- Create: `src/index.css`

**Interfaces:**
- Assembles all components into the cohesive Photopea application.

- [ ] **Step 1: Wire full application in App.tsx**
  Connect `MenuBar`, `ToolOptionsBar`, `ToolDock`, `DocumentViewport`, `RightSidebar`, and dialog modals. Initialize default template project with sample layers.
- [ ] **Step 2: Verify all automated tests pass**
  Run: `npm test`
  Expected: All tests PASS.
- [ ] **Step 3: Build production bundle**
  Run: `npm run build`
  Expected: Clean build without TypeScript or Vite errors.
- [ ] **Step 4: Launch local dev server and perform verification**
  Run dev server, verify UI rendering, tool interactions, layer manipulation, filter applications, and image export.
- [ ] **Step 5: Commit and finalize**
  `git add . && git commit -m "feat: complete Photopea clone application with full feature set"`
