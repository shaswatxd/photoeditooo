# PhotoEditooo — Performance

## Implemented optimizations

### 1. Frame-coalesced rendering
`CanvasRenderer` schedules at most one `requestAnimationFrame` paint per frame and reads the latest store state when painting, preventing redundant composites during high-frequency pointer streams.

### 2. Cached masked-layer compositing
Layer masks convert once into a cached alpha canvas keyed on `Layer.contentVersion` and composite via `destination-in` into a reusable per-layer render target (up to 64 MP).

Measured in Chromium on a 3000x2000 (6.0 MP) masked layer:

| Path | Time |
| :--- | ---: |
| Previous JS `getImageData` + luminance loop + `putImageData` | 95 ms per frame |
| Alpha-mask cache build (only when mask changes) | 57 ms |
| Steady-state masked composite | 1 ms |

### 3. Web Worker filter pipeline
Filter Gallery and Adjustments preview offload pixel processing to `imageFilter.worker.ts` using transferable `ArrayBuffer`s with cancellation support and a synchronous fallback.

Measured on a 4000x3000 (12 MP) Gaussian Blur in Chromium: median frame gap 7 ms, worst frame gap 71 ms during buffer readback.

### 4. Linear-time selection morphology
- Border: O(area) using two Euclidean distance transforms.
- Smooth: O(area) using a summed-area table.
- Expand/contract: O(1) analytic for primitives, O(area) distance transform for irregular selections.

### 5. Copy-on-write history and per-stroke pixel patches
- Property-only edits share pixel buffers (+0 kB).
- Painting tools record dirty rectangles (`Layer.markPixelsDirty`), storing only the touched region's before/after pixels. On a 1600x1600 layer (10.24 MB), a 60 px brush stroke stores ~684 kB (6.7% of a full layer copy).
- Byte budgets track distinct buffers and release canvases (`width = 0`) on eviction and swap.

### 6. Incremental asynchronous autosave
`ProjectSerializer.serializeAsync` caches per-layer PNG blobs by `contentVersion`, encodes off-thread via `toBlob`, yields between layers, and enforces a 32 MP pixel pre-flight check.

### 7. Adjustment layer prefix caching
`Compositor` caches full-document intermediate composites immediately after top-level adjustment layers in a bounded LRU cache (up to 4 entries / 64 MP total budget, keyed on cumulative layer-stack signatures). Editing layers or adjustment parameters above a cached adjustment layer skips recomputing all layers and adjustments below it, and dirty-region composites blit only the affected slice from the highest valid cache hit.

### 8. Dirty-region viewport repaints
`Layer` tracks a per-frame `viewportDirtyRegion` alongside its stroke-wide history `dirtyRegion`. During painting strokes, `CanvasRenderer` computes the padded document-space union of modified layers and passes `dirtyRect` into `Compositor.compositeLayers` (with integer pixel normalization, group buffer clipping, and layer culling), falling back to a full composite whenever structural properties, smart filters, or untracked pixel writes occur.

## Bundle size before and after optimization

Measured from `npm run build` (Vite 6.4.5):

| Asset | Before (raw / gzip) | After (raw / gzip) | Delta |
| :--- | ---: | ---: | ---: |
| `dist/assets/index-*.js` (main entry) | 493.75 kB / 131.52 kB | 222.57 kB / 67.79 kB | -55% (-271.18 kB) |
| `dist/assets/ElementsModal-*.js` | 103.21 kB / 24.52 kB | 56.59 kB / 20.55 kB | -45% (-46.62 kB, includes DOMPurify) |
| `dist/assets/DocumentViewport-*.js` | bundled in `index` | 96.42 kB / 27.04 kB | lazy-loaded |
| `dist/assets/RightSidebar-*.js` | bundled in `index` | 64.54 kB / 14.98 kB | lazy-loaded |
| `dist/assets/ToolOptionsBar-*.js` | bundled in `index` | 40.79 kB / 6.48 kB | lazy-loaded |
| `dist/assets/MenuBar-*.js` | bundled in `index` | 30.37 kB / 8.19 kB | lazy-loaded |
| `dist/assets/CommandPalette-*.js` | bundled in `index` | 14.56 kB / 4.01 kB | lazy-loaded |
| `dist/assets/vendor-psd-*.js` (`ag-psd`) | 364.00 kB / 111.54 kB | 364.00 kB / 111.54 kB | lazy-loaded on PSD IO |
| `dist/assets/vendor-ai-*.js` (`@mediapipe/tasks-vision`) | 155.61 kB / 46.43 kB | 155.61 kB / 46.43 kB | lazy-loaded on AI use |
| `dist/assets/vendor-react-*.js` | 145.73 kB / 47.09 kB | 145.73 kB / 47.09 kB | unchanged |
| `dist/assets/index-*.css` | 57.40 kB / 10.53 kB | 60.88 kB / 11.02 kB | +3.48 kB (tokens/scale) |

### AI segmentation model loading

- Default segmentation uses the compact on-device models (`selfie_segmenter.tflite` ~250 kB, `deeplab_v3.tflite` ~1.2 MB).
- The 16 MB `selfie_multiclass_256x256.tflite` model is opt-in via Settings -> Performance.
- Models are fetched only when an AI tool is invoked and persisted in Cache Storage (`photoeditooo-models-v1`).

## Remaining bottlenecks

- PSD parse/encode (`ag-psd`) runs on the main thread.
- Compositing uses CPU Canvas 2D rather than WebGL/WebGPU; 8K+ documents at high zoom remain heavy.
