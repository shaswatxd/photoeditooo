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

Memory guard: documents above 64 MP skip the persistent alpha-mask cache (the mask is rebuilt per composite)
so memory stays bounded. The previous threshold was 16 MP, which meant a 4096×4096 document re-ran the
luminance pass *and* allocated a canvas on every frame; the threshold now sits above that common case.
The masked result is also drawn into a per-layer render target that is cleared and reused each composite,
so masking no longer allocates a full-resolution canvas per frame.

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

- History stores copy-on-write layer snapshots and accounts for **distinct** pixel buffers, so the byte budget
  matches real retained memory (see §7).
- Layer masks are cropped together with their layer on crop, so no orphan full-document mask remains.
- The masked-layer, checkerboard and stroke style caches are invalidated deterministically; object URLs in
  `ImageLoader`/`ImageExporter` are revoked (existing behaviour, re-verified).

### 7. Undo memory model, composite buffers and autosave (stability pass)

Measured in Chromium against the real `Layer`/`HistoryManager`/`Compositor` modules (400×400 layer = 640 kB):

| Action | Pixel memory before | Pixel memory after |
| :--- | ---: | ---: |
| First snapshot of a 400×400 layer | 640 kB | 640 kB |
| 10 property edits (opacity, visibility, blend mode) | +6.4 MB (10 full clones) | **+0 kB** (buffers shared) |
| Painting one layer of the same document | +640 kB (one layer) | +640 kB (one layer) |
| One brush stroke on a 1600×1600 layer (10.24 MB) | +10.24 MB (full clone) | **+684 kB** (touched rect, 6.7 %) |
| Six strokes on the same layer | +61 MB (six clones) | **+1.47 MB** (six rects) |

The undo stack now stores **copy-on-write snapshots**: a layer's pixels are copied only when its
`contentVersion` changed since the previous snapshot, and snapshots are read-only so a shared buffer can
never be mutated by later painting. Consequences:

- A property-only change (opacity, visibility, blend mode, lock, selection change) costs one small object
  instead of a full document copy — this also removes the old behaviour where selecting a subject pushed a
  full layer snapshot.
- Memory accounting counts **distinct** pixel buffers across the stack, so the byte budget is real. Pressure
  can now evict down to two entries even when `minEntries` asks for more, and `isOverBudget()` reports the
  case where even two entries are too large instead of growing silently.
- Undo/redo/jump release the outgoing live layers' canvases (`width = 0`), which is the only reliable way to
  make WebKit free them.
- Eviction frees a snapshot's canvases only when no surviving entry still shares them.

Composite buffers: clipping masks render into one reusable document-sized buffer per composite (was one
full-document canvas per clipped layer per frame), masked layers draw into a per-layer render target, and the
inner-shadow style is cached per layer keyed on `contentVersion` + effect parameters. The stroke-style cache
key now includes `contentVersion`, so painting a layer can no longer serve a stale outline.

Autosave (`AutosaveManager` + `ProjectSerializer.serializeAsync`): per-layer PNG encoding is cached on the
layer's `contentVersion` and produced asynchronously through `toBlob` + `FileReader` (the encoder runs off the
main thread), yielding to the browser between layers. Measured in Chromium: 1 encode for the first snapshot,
**0 re-encodes** when nothing changed, 1 after editing one layer — a 20-layer document now re-encodes one layer
per autosave instead of all 20. A pixel pre-flight (`AUTOSAVE_MAX_PIXELS`, 32 MP) refuses an oversized document
*before* any encoding, and the failure is surfaced as a toast plus `getLastError()` instead of `console.warn`.
Exporting no longer deletes the recovery slot.

## What is still slow (documented, not hidden)

1. **Adjustment layers** apply their kernel to the full document buffer during every composite and are not
   cached. A document with several adjustment layers composites slower than one without. (Not addressed by
   the stability pass: only the canvas allocations around them were removed.)
2. **Group opacity/blend** is not implemented, so no offscreen group pass exists.
3. **PSD encode/decode** runs on the main thread; a 100 MB PSD will block while `ag-psd` parses.
4. **No WebGL/WebGPU path.** Large-zoom composites are still CPU rasterised; a 8K document at 100 % zoom is
   outside the comfortable range.
5. **No dirty-region rendering.** Each paint redraws the whole viewport. History no longer stores a whole
   layer per stroke (see §7), but the *repaint* is still full-frame — see
   `docs/research/2026-11-07-stability-audit.md` §9 and §14.
6. **No OffscreenCanvas.** Only filter/adjustment maths is off-thread; compositing stays on the UI thread.

These are tracked in `docs/ROADMAP.md` (P1/P4 items).
