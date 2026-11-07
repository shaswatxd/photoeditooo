# PhotoEditooo — Performance

Last updated: 2026-11-07

## What changed in this revision

### 1. Frame-coalesced rendering

Before: every pointer event that mutated a layer called `setState({ layers: [...] })`, which synchronously
re-ran the whole compositor. A 120 Hz stylus or a fast mouse produced 120+ full composites per second.

After: `CanvasRenderer` schedules at most one `requestAnimationFrame` paint. The paint reads the latest store
snapshot, so N mutations inside one frame cost one composite. Verified in the production build: painting and
slider drags remain responsive, and there is no per-event composite.

### 2. Masked layers no longer round-trip pixels through JavaScript every frame

Before (`Layer.getRenderCanvas`), for **each masked layer, for each composite**:

1. `getImageData` of the mask (W×H),
2. `getImageData` of the layer copy (W×H),
3. a JavaScript per-pixel luminance loop,
4. `putImageData` (W×H).

After:

1. The mask is converted once into an alpha-only canvas and cached, keyed on `Layer.contentVersion`
   (invalidated by every painting tool, mask operation, crop, resize and text re-render).
2. The masked result is produced with two GPU-backed draws: `drawImage(layer)` + `destination-in`.

Measured in Chromium on a **3000×2000 (6.0 MP)** layer with a linear-gradient mask:

| Path | Time |
| :--- | ---: |
| Previous approach (2× getImageData + JS alpha loop + putImageData) | **95 ms** per masked layer per frame |
| Alpha-mask build (only when the mask changes) | 57 ms |
| New steady-state apply (2 drawImage calls) | **1 ms** |
| Output check at (1500, 1000) | identical RGBA `[58,131,247,127]` in both paths |

Memory guard: documents above 16 MP skip the persistent alpha-mask cache (the mask is rebuilt per composite)
so memory stays bounded.

### 3. Full-resolution filters off the main thread

`Filter Gallery → Apply` and the Adjustments preview now run as worker jobs with transferable `ArrayBuffer`s.

Measured on a **4000×3000 (12 MP)** document in Chromium, Gaussian Blur through the Filter Gallery:

| Metric | Value |
| :--- | ---: |
| Worker chunk loaded | `assets/imageFilter.worker-*.js` (13.6 kB) |
| Median animation frame gap during the operation | **7 ms** |
| Worst frame gap | **71 ms** (the main-thread `getImageData`/`putImageData` around the job) |
| Undo entry created | `Filter Gallery (gaussian-blur)` ✅ |

Cancellation terminates the worker and rejects the pending job; the layer is left untouched.

### 4. Selection morphology complexity

| Operation | Before | After |
| :--- | :--- | :--- |
| Border (band `w`) | O(area × w²) nested loops | O(area) — two Euclidean distance transforms |
| Smooth (radius `r`) | O(area × r²) | O(area) — summed-area table |
| Expand/contract (irregular) | Collapsed the selection to its bounding rectangle (wrong result) | O(area) distance transform on the selection's bounding region only |
| Expand/contract (rect/ellipse) | O(1) analytic | O(1) analytic, now clamped to document bounds |

### 5. Adjustments preview

The preview previously recomputed the full-resolution image on **every** slider input event, on the main
thread. It is now debounced by 60 ms, computed in the worker, and guarded by a render sequence number so a
stale result can never overwrite a newer one.

### 6. Memory

- History memory estimates now include layer masks, and evicted snapshots release mask canvases.
- Layer masks are cropped together with their layer on crop, so no orphan full-document mask remains.
- The masked-layer, checkerboard and stroke style caches are invalidated deterministically; object URLs in
  `ImageLoader`/`ImageExporter` are revoked (existing behaviour, re-verified).

## What is still slow (documented, not hidden)

1. **Adjustment layers** apply their kernel to the full document buffer during every composite and are not
   cached. A document with several adjustment layers composites slower than one without.
2. **Group opacity/blend** is not implemented, so no offscreen group pass exists.
3. **PSD encode/decode** runs on the main thread; a 100 MB PSD will block while `ag-psd` parses.
4. **No WebGL/WebGPU path.** Large-zoom composites are still CPU rasterised; a 8K document at 100 % zoom is
   outside the comfortable range.
5. **No dirty-region rendering.** Each paint redraws the whole viewport.
6. **No OffscreenCanvas.** Only filter/adjustment maths is off-thread; compositing stays on the UI thread.

These are tracked in `docs/ROADMAP.md` (P1/P4 items).
