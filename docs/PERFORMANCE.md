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

## Bundle baseline (before Phase 6 optimizations)

Measured from `npm run build` (Vite 6.4.5):

| Asset | Raw size | Gzip size |
| :--- | ---: | ---: |
| `dist/assets/index-*.js` (main entry) | 493.75 kB | 131.52 kB |
| `dist/assets/vendor-psd-*.js` (`ag-psd`) | 364.00 kB | 111.54 kB |
| `dist/assets/vendor-ai-*.js` (`@mediapipe/tasks-vision`) | 155.61 kB | 46.43 kB |
| `dist/assets/vendor-react-*.js` | 145.73 kB | 47.09 kB |
| `dist/assets/ElementsModal-*.js` | 103.21 kB | 24.52 kB |
| `dist/assets/vendor-icons-*.js` | 48.28 kB | 9.23 kB |
| `dist/assets/StockPhotosModal-*.js` | 40.53 kB | 9.54 kB |
| `dist/assets/index-*.css` | 57.40 kB | 10.53 kB |

## Remaining bottlenecks

- Adjustment layers recompute across the composite region without a tile cache.
- PSD parse/encode (`ag-psd`) runs on the main thread.
- Compositing uses CPU Canvas 2D rather than WebGL/WebGPU; 8K+ documents at high zoom remain heavy.
