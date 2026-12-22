# PhotoEditooo — Architecture

## Runtime overview

```text
App.tsx
  - Document lifecycle, multi-document tabs, import/export, autosave recovery
  - Global modals, command palette, toasts, clipboard, drag and drop
  |
  +--> DocumentViewport (CanvasRenderer, OverlayCanvas, Rulers, pointer routing)
  +--> Workspace UI (MenuBar, ToolOptionsBar, ToolDock, RightSidebar panels)
  |
  v
useEditorStore (Zustand) + useSettingsStore + useProgressStore
  |
  +--> core/Layer.ts           Per-layer canvas, mask, styles, text, shape, adjustment, smart filters
  +--> core/Compositor.ts      Bottom-up compositing (groups, blend modes, clipping, masks, styles, adjustments)
  +--> core/HistoryManager.ts  Copy-on-write snapshots + per-stroke pixel patches + byte budget
  +--> core/SelectionMask.ts   Rect/ellipse/lasso/raster masks + morphology
  +--> core/workers/           Web Worker filter/adjustment pipeline with synchronous fallback
  +--> core/ai/                On-device MediaPipe segmentation and subject matting
  +--> core/io/                ImageLoader, ImageExporter, PsdHandler, SvgExporter, PdfExporter, TiffEncoder, ProjectSerializer, AutosaveManager
  |
  v
Browser storage (IndexedDB autosave, localStorage settings) + /api/proxy (same-origin URL relay)
```

## Key modules

| Module | Responsibility |
| :--- | :--- |
| `src/store/useEditorStore.ts` | Editor state for multi-document tabs, layers, selection, history facade, tools, viewport camera, and dialogs. |
| `src/store/useSettingsStore.ts` | Device-local preferences (workspace toggles, undo depth, worker toggle, autosave interval) stored in `localStorage`. |
| `src/store/useProgressStore.ts` | Global operation progress state for long-running tasks (AI segmentation, filters, exports). |
| `src/core/Layer.ts` | Layer model: pixel canvas, grayscale mask, opacity/fill, 16 blend modes, styles, text payload (including warp/curve), vector shape geometry, adjustment parameters, smart filter stack, and `contentVersion` cache invalidation. |
| `src/core/Compositor.ts` | Bottom-up compositing with isolated offscreen buffers for nested groups, cached alpha masks, shared clipping buffers, cached stroke/inner-shadow styles, smart filter stacks, and adjustment layers. |
| `src/core/HistoryManager.ts` | Copy-on-write snapshot stack with per-stroke dirty-rect pixel patches and distinct-buffer byte accounting (192 MB default budget). |
| `src/core/SelectionMask.ts` | Analytic and raster selection masks with add/subtract/intersect modes and linear-time morphology (expand, contract, feather, smooth, border). |
| `src/core/ai/` | On-device MediaPipe ImageSegmenter (`MediaPipeSegmenter.ts`), `SmartSegmentation.ts`, and `SubjectMatte.ts` for Select Subject and Remove Background. |
| `src/core/filters/*` & `src/core/workers/*` | Pure pixel kernels shared between the main thread and `imageFilter.worker.ts` via `FilterRunner`. |
| `src/core/io/*` | Local and remote image loading, PSD import/export (`ag-psd`), SVG/TIFF/PDF/raster export, `.photoeditooo` project serialization (v1.4), and IndexedDB autosave. |
| `api/proxy.mjs` | Vercel serverless same-origin relay for "Open from URL" with SSRF protection, magic-byte sniffing, and size/timeout guards. |

## Render pipeline

1. Tools mutate the target canvas (`layer.ctx` or `layer.maskCtx`), record dirty bounds when painting, and call `layer.invalidateRenderCache()`.
2. `CanvasRenderer` coalesces updates to at most one `requestAnimationFrame` composite per frame.
3. `Compositor.compositeLayers` walks layers bottom-to-top, applying offscreen group buffers, smart filters, cached alpha masks, clipping masks, layer styles, and adjustment layers.
4. `OverlayCanvas` draws marching ants, transform handles, guides, rulers, and tool previews in its own overlay pass.

## Heavy work placement

| Task | Execution | Fallback |
| :--- | :--- | :--- |
| Filter Gallery and Adjustments preview | Module Web Worker (`imageFilter.worker.ts`) | Synchronous main-thread execution |
| Subject segmentation / Remove BG | On-device MediaPipe WASM/WebGL2 | CPU delegate in WASM |
| Depth (Select sky, Depth blur) | ONNX Runtime on WebGPU, 16-bit model | ONNX Runtime in WASM, 8-bit model |
| Compositing | Main thread, rAF-coalesced | None |
| PSD parse/encode | Main thread (`ag-psd`) | None |
| Autosave encoding | Incremental async `toBlob` per changed layer | Memory storage if IndexedDB is unavailable |
