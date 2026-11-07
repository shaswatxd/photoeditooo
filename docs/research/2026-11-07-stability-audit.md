# PhotoEditooo — Stability & Crash Audit

**Date:** 2026-11-07
**Scope:** `src/` at the working tree on this date (Vite + React + TS, canvas-2D layers, zustand store, ag-psd, MediaPipe).
**Question:** what concretely makes a browser tab crash, freeze, or lose work — ranked, with a fix each.
**Method:** read the listed files end to end, plus the call sites that drive them (`CanvasRenderer`, `DocumentViewport`, `FilterGalleryModal`, `App.tsx`, `useSettingsStore`). Every finding below cites `file:line` from the code as read. Numbers marked *(computed)* are arithmetic on the code's own constants, not profiler output; numbers marked *(estimate)* are ranges, not measurements.

---

## 0. Verdict

The editor's memory model is the single systemic problem. **History stores whole-document pixel copies** (`HistoryManager.pushState` clones every layer), and **the compositor allocates full-resolution canvases on every repaint** for masked, clipped and adjustment layers. On a 4000×4000 document with 20 layers that is 1.28 GB *per undo step* with a hard floor of 3 steps (3.84 GB), while the compositor churns ~20 full-size canvases per animation frame. Autosave then serialises the same document to base64 PNG synchronously every 20 s and silently gives up above 64 MB, so the tab both freezes and loses the safety net that was supposed to protect the work.

Four P0 defects, six P1, four P2. None of them require a rewrite; items F1–F5 are each independently shippable.

---

## 1. Ranking

| # | Severity | Defect | Primary evidence | Failure mode |
|---|---|---|---|---|
| F1 | **P0** | History = full clone of every layer per step, floor of 3 steps | `HistoryManager.ts:48`, `:51`, `:81`, `Layer.ts:537` | OOM crash on any real multi-layer doc |
| F2 | **P0** | Compositor allocates full-size canvases every frame (mask, clip, adjustment) | `Layer.ts:230`, `Compositor.ts:162`, `Compositor.ts:114` | Safari: "total canvas memory" exhausted → `getContext` null → throw; Chrome: GC thrash / freeze |
| F3 | **P0** | Autosave serialises whole doc to base64 PNG synchronously, every 20 s | `AutosaveManager.ts:201`, `ProjectSerializer.ts:173`, `:160` | Multi-second main-thread freeze; then silently no autosave at all |
| F4 | **P0** | PSD import decodes on main thread with no pixel budget, then duplicates every layer | `PsdHandler.ts:266`, `:157`, `:191` | Freeze + OOM on a 100 MB PSD (peak ≈ 2× doc pixels) |
| F5 | **P1** | AI + content-aware fill run on main thread, unbounded, uncancellable | `SmartSegmentation.ts:33`, `:318`, `SubjectMatte.ts:55`, `:202` | Multi-second/tens-of-seconds hang, no progress, no cancel |
| F6 | **P1** | Canvas clamps are 4× above Safari's per-canvas cap and ~175× above the iOS total budget | `canvasHelper.ts:7-8`, `:15` vs cited Safari limits | Silent downscale on import; canvas creation fails outright on iOS |
| F7 | **P1** | No OOM guard, no rollback, errors thrown from event handlers | `Layer.ts:104-107`, `ErrorBoundary.tsx:19-25` | Action half-applied, nothing shown to the user, no recovery |
| F8 | **P1** | Undo/redo leaks the previous live layer canvases | `useEditorStore.ts:2561-2573` | Canvas memory monotonically grows across undo/redo |
| F9 | **P1** | Selection-only changes push a full layer snapshot | `useEditorStore.ts:2637`, `:2662` | Selecting a subject costs 1.28 GB |
| F10 | **P1** | Filter apply copies a full layer buffer 4× on the main thread | `FilterGalleryModal.tsx:149`, `:151`, `:157`; `FilterRunner.ts:130` | 200–400 ms long task per apply on 16 MP |
| F11 | **P2** | Stroke-style cache not keyed on pixel content | `Compositor.ts:35`, `:62` | Stroke renders stale pixels after painting; full-size canvas retained per styled layer |
| F12 | **P2** | `ImageBitmap` not closed when layer creation throws | `ImageLoader.ts:73-82` | Leaks a full-size decode buffer per failed import |
| F13 | **P2** | Autosave/quota failures only reach `console.warn` | `autosave.ts:10`, `AutosaveManager.ts:231` | User believes work is protected when it is not |
| F14 | **P2** | Explicit export deletes the autosave slot | `App.tsx:395` | Export then crash within 20 s = no recovery |

---

## 2. The memory model, with arithmetic (item 1)

### 2.1 What one history step costs

```ts
// HistoryManager.ts:48
const clonedLayers = layers.map((l) => l.clone(l.name, l.id));
```

`Layer.clone` builds a brand-new `Layer` — which calls `createCanvas(width, height)` (`Layer.ts:104`) — and then copies the pixels with `drawImage` (`Layer.ts:566`). Masks are cloned too (`Layer.ts:569-571`). So **one history entry = one full-resolution copy of every layer in the document**, plus masks.

For 4000×4000 (16,000,000 px) and 20 layers *(computed)*:

| Quantity | Bytes | Human |
|---|---|---|
| One layer, RGBA8 | 16,000,000 × 4 = 64,000,000 | 64 MB |
| One snapshot (20 layers) | 1,280,000,000 | 1.28 GB |
| Live document (the editable layers) | 1,280,000,000 | 1.28 GB |
| **Minimum retained history** (`minEntries = 3`) | 3,840,000,000 | **3.84 GB** |
| Steady state (live + history floor) | 5,120,000,000 | **5.12 GB** |
| Peak during one undo (`cloneEntry` at `HistoryManager.ts:190-195` + not-yet-collected old live layers) | ~6,400,000,000 | **~6.4 GB** |

The 192 MB budget (`HistoryManager.ts:31`) does not help. The eviction loop is:

```ts
// HistoryManager.ts:81-86
while (
  (this.entries.length > this.maxEntries ||
    (this.totalMemoryBytes > this.maxMemoryBytes && this.entries.length > this.minEntries)) &&
  this.entries.length > 1
)
```

Once three entries exist, `entries.length > this.minEntries` is false, so the loop stops — **three snapshots is the floor regardless of how far over budget they are**. For a 4000×4000 20-layer doc the floor is 20× over the budget. For a modest 1000×1000 20-layer doc the floor is 240 MB, also over budget. The budget is effectively "keep 3 snapshots, whatever they cost".

Raising the cap makes it worse: Settings allows 100 steps (`useSettingsStore.ts:34`), i.e. 128 GB of requested snapshots for this document — the eviction loop then throws away 97 of them one by one, each push paying the allocation cost of all 20 layers before discarding the oldest.

`estimatedBytes` (`HistoryManager.ts:51-54`) counts only `width × height × 4`, doubled when a mask exists. It ignores: the `outCanvas` cache, `maskAlphaCanvas`, transform snapshots, and the transient second copy made by `clone()`. So the accounting under-reports by roughly 2× at the moment of a push.

### 2.2 What one repaint costs

`CanvasRenderer` coalesces repaints to one per animation frame (`CanvasRenderer.tsx:292-305`) and calls `Compositor.compositeLayers(layers, ctx, doc.width, doc.height, false)` (`CanvasRenderer.tsx:238`). Compositing is always at **document resolution**, never at the on-screen size — so a 4000×4000 document at 15 % zoom still composites 16 M px per frame.

Per composite, in addition to the layer canvases themselves:

- **Masked layer** → `getRenderCanvas()` allocates a fresh full-size canvas and does two `drawImage` calls (`Layer.ts:230-238`). The cached alpha mask avoids the `getImageData` round-trip, but the output canvas is **new on every call**.

```ts
// Layer.ts:230
const outCanvas = createCanvas(this.width, this.height);
```

- **Clipped layer** → a full **document-sized** canvas per clipped layer per composite (`Compositor.ts:162`):

```ts
// Compositor.ts:162
const clipCanvas = createCanvas(docWidth, docHeight);
```

- **Adjustment layer** → `getImageData(0, 0, docWidth, docHeight)` **plus** a second full copy `new Uint8ClampedArray(imgData.data)` (`Compositor.ts:114-116`), per adjustment layer, per composite.
- **Inner-shadow layer style** → another full layer-sized canvas (`Compositor.ts:276`).

A 20-layer document where 10 layers have masks and 2 are clipped therefore allocates **12 full-size canvases (≈768 MB) per frame** at 4000×4000 *(computed)*. During a brush stroke the store is written on every pointer move (`DocumentViewport.tsx:445`, `:458`, `:488`, …), so this runs at up to 60 fps.

`docs/PERFORMANCE.md` documents the alpha-mask caching win (real: 95 ms → 1 ms per masked layer) but does not mention that the *allocation* per composite remains — the CPU got cheap, the memory did not. The same doc's "documents above 16 MP skip the persistent alpha-mask cache" branch (`Layer.ts:258-259`) makes a 16.7 MP document re-run `getImageData` + a JS luminance loop **and** allocate a canvas every frame. That branch trades a bounded memory win for an unbounded CPU cost; it is the wrong side of the trade for 4096×4096, which is exactly one pixel over the threshold.

---

## 3. Browser limits vs `clampDimensions` (item 2)

The app's limits:

```ts
// canvasHelper.ts:7-8
export const MAX_CANVAS_DIMENSION = 16384;
export const MAX_CANVAS_AREA = 67108864; // ~67 Megapixels (~268MB raw buffer)
```

`clampDimensions` (`canvasHelper.ts:15-28`) scales down proportionally when `w*h` exceeds the area cap, and `createCanvas` applies it silently (`canvasHelper.ts:53-58`).

Published WebKit/iOS behaviour:

- Safari rejects any canvas whose area exceeds **16,777,216 px** (4096×4096). The failure appears when the 2d context is first used: *"Canvas area exceeds the maximum limit (width * height > 16777216)"* — [pqina.nl, "Canvas area exceeds the maximum limit"](https://pqina.nl/blog/canvas-area-exceeds-the-maximum-limit).
- On **macOS** Safari the same page reports that `getImageData` above that size invalidates the canvas: `InvalidStateError: The object is in an invalid state` (same source).
- Safari also enforces a **total canvas memory budget across all live canvases** — reported as ~**384 MB on iOS Safari 15**, lower on earlier versions, device-dependent — after which `getContext('2d')` returns `null` and canvases draw transparent. Safari retains canvas elements after they stop being referenced, so the fix is to explicitly shrink them (`canvas.width = 1`) when done — [pqina.nl, "Total canvas memory use exceeds the maximum limit"](https://pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit/).

Consequences for this codebase:

| Limit | App assumption | Reality | Gap |
|---|---|---|---|
| Per-canvas area | 67,108,864 px (`canvasHelper.ts:8`) | 16,777,216 px on iOS Safari | **4×** |
| Per-canvas bytes | 268 MB | 64 MB on iOS Safari | **4×** |
| Total canvas budget | none enforced | ~384 MB (Safari 15, iOS) | a *single* 4000×4000 document (1.28 GB) is **3.3× over the whole budget** |
| Max dimension | 16,384 | no hard dimension limit, area is the binding constraint | dimension cap is irrelevant, area cap is the one that matters |

Two failure modes follow directly:

1. **On iOS, a 4000×4000 20-layer document cannot exist.** The 20th layer's `createCanvas` will hit the total-memory ceiling, `getContext('2d')` returns `null`, and `Layer` throws:

```ts
// Layer.ts:104-107
this.canvas = createCanvas(this.width, this.height);
const ctx = this.canvas.getContext('2d');
if (!ctx) {
  throw new Error('Failed to acquire 2D context for layer: ' + this.name);
}
```

That throw happens inside `HistoryManager.pushState` → `l.clone()` → `new Layer(...)` (`HistoryManager.ts:48`, `Layer.ts:537`), i.e. inside a click handler. React error boundaries do **not** catch event-handler errors (`ErrorBoundary.tsx:19-25` only implements `getDerivedStateFromError`/`componentDidCatch` for render), so the user sees the action silently fail, often after the layer was already mutated in place (e.g. `setLayerVisibility` mutates then pushes — `useEditorStore.ts:1305-1311`).

2. **On every platform, oversized imports are silently downscaled.** `ImageLoader` clamps to 67 MP and draws at the clamped size with no message (`ImageLoader.ts:74-80`, `:118-125`), `ProjectSerializer.deserialize` clamps the document (`ProjectSerializer.ts:239-242`), and `PsdHandler` clamps (`PsdHandler.ts:265`). A 12000×9000 photo becomes 8192×6144 and the user is never told their resolution changed. That is a work-loss class bug, not a cosmetic one.

**Fix (F6):** make the cap platform-aware and explicit.

```ts
// sketch
const isWebKit = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
const areaCap = isWebKit ? 16_777_216 : 67_108_864;
const totalBudget = isWebKit ? 256 * 1024 * 1024 : 2 * 1024 * 1024 * 1024; // bytes of RGBA
```
Track `sum(layer.w*layer.h*4 (+mask))` in the store and refuse new layers / new history entries **before** allocating; surface a modal ("Document exceeds this browser's canvas budget — reduce layers or size") instead of clamping silently. Return the scale factor from `clampDimensions` so callers can warn.

---

## 4. Autosave, base64 size and IndexedDB (item 4)

`AutosaveManager` polls every 20 s (`AutosaveManager.ts:135`, `App.tsx:105`). On each tick with dirty state it calls `ProjectSerializer.serialize` **synchronously** (`AutosaveManager.ts:201`), which walks every layer and calls `canvas.toDataURL('image/png')` for pixels and mask (`ProjectSerializer.ts:173`, `:157-162`), then `JSON.stringify`s the whole thing (`ProjectSerializer.ts:212`).

Problems, in order of severity:

1. **It is a synchronous main-thread loop over every layer.** `toDataURL` is a full PNG encode of a 16 MP canvas; 20 of them back to back is seconds of blocked UI. It fires on a timer, so it interrupts painting with no indication why.
2. **base64 inflates by 33 % on top of PNG.** A 4000×4000 photographic layer is 64 MB raw; PNG typically lands at 4:1–2:1, i.e. 16–32 MB, base64 → **21–43 MB per layer** *(estimate)*. Twenty layers → **420 MB – 860 MB** of string. Two or three such layers already cross the 64 MB cap.
3. **The cap is checked after the cost is paid.** `projectJson.length > this.options.maxBytes` (`AutosaveManager.ts:209`) runs only once the entire string exists. So the freeze is incurred and *then* the snapshot is thrown away:

```ts
// AutosaveManager.ts:209-217
if (projectJson.length > this.options.maxBytes) {
  this.options.onError?.(new Error(`Document is too large to autosave (...)`));
  this.dirty = false;
  return false;
}
```
`dirty = false` means it will not retry until the next edit, and `onError` goes to `console.warn` only (`autosave.ts:8-11`). The user's mental model ("autosave is on") is false for exactly the documents that most need it.

4. **Quota.** IndexedDB writes exceed-quota with `QuotaExceededError`; older Safari grants ~1 GiB per origin and then prompts, and Safari may proactively evict script-created data after seven days without user interaction when cross-site tracking prevention is on — [MDN, Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). A 64 MB string put is usually within quota, but the write is a single `store.put` of the whole document (`AutosaveManager.ts:220`), so any failure loses the whole snapshot; the catch (`:231`) also only console-logs.

5. `App.tsx:395` clears the slot after every explicit export — so "export, then crash within 20 s" has no recovery.

**Fix (F3):** stop producing base64 and stop doing it on the main thread.

- Store per-layer **Blobs**, not data URLs: `canvas.convertToBlob()` / `OffscreenCanvas.convertToBlob()` in a worker, or at minimum `toBlob` (async, off the critical path) instead of `toDataURL`.
- Cache the encoded blob per layer keyed on `Layer.contentVersion` (already exists, `Layer.ts:78-83`); only re-encode layers that changed. This turns a 20-layer re-encode into a 1-layer re-encode.
- Write per-layer records into IndexedDB (`layers` store keyed by layer id) instead of one giant string, so quota failures are partial and retryable.
- Pre-flight the estimate **before** encoding (`sum(w*h*4)`), and if over budget skip pixel layers with a visible badge: "Autosave paused: document too large (est. N MB)".
- Surface `onError` through the existing `notify()` toast, not `console.warn`.

---

## 5. Main-thread long tasks: filters and AI (item 3)

### 5.1 Filters

Full-resolution application does go through the worker (`FilterGalleryModal.tsx:151` → `FilterRunner.run`), and cancellation terminates it (`FilterRunner.ts:175-186`). That part is sound. But the main thread still pays four full-buffer copies per apply on a 16 MP layer:

| Step | Where | Bytes |
|---|---|---|
| `getImageData` of the whole layer | `FilterGalleryModal.tsx:149` | 64 MB |
| `pixels.slice().buffer` | `FilterRunner.ts:137` | 64 MB |
| `new Uint8ClampedArray(response.buffer)` | `FilterRunner.ts:80` | 64 MB (view, no copy — ok) |
| `new ImageData(new Uint8ClampedArray(result.pixels), …)` | `FilterGalleryModal.tsx:157` | 64 MB |

≈192 MB of copying plus two GPU↔CPU syncs → a 200–400 ms long task *(estimate; the project's own `docs/PERFORMANCE.md` measured a 71 ms worst frame gap for a 12 MP doc, consistent with this)*. It is also **destructive**: the result is `putImageData` straight onto the layer (`FilterGalleryModal.tsx:159`) with no filter stack, so "smart filters" are impossible later (see §8).

The live preview (`FilterGalleryModal.tsx:117`) runs `applyFilterToPixels` synchronously on the main thread, but at 480 px wide, which is acceptable.

### 5.2 AI

- `MediaPipeSegmenter.segment()` is a synchronous call into the WASM/GPU runtime (`MediaPipeSegmenter.ts:121`), serialised by a promise queue (`:190-197`). It is small (256×256 input via `SEG_MAX_EDGE = 1024`, `SubjectMatte.ts:15`), so this part is tolerable.
- What is **not** tolerable is the post-processing: `upsampleAlpha` allocates a full layer-size array and does per-pixel bilinear (`SubjectMatte.ts:55-95`), `refineAlpha` runs two box-blur passes over it (`:120-140`), then `applySubjectMatte` does a full `getImageData`/`putImageData` round-trip (`SubjectMatte.ts:202`, `:225`). On 16 MP that is 16 MB + 16 MB + 2×64 MB, single-threaded, unyielding.
- `SmartSegmentation.selectSubject` additionally does `getImageData` of the whole layer (`:33`) and a full `docWidth × docHeight` scan with a `Uint8Array` of the same size (`:132`).
- **Content-aware fill is the worst offender.** For every hole pixel it samples boundary points with a stride of `floor(len/32)`:

```ts
// SmartSegmentation.ts:318-322
const step = Math.max(1, Math.floor(boundaryPoints.length / 32));
for (let bp = 0; bp < boundaryPoints.length; bp += step) {
  const p = boundaryPoints[bp];
  const dist = Math.hypot(x - p.x, y - p.y) + 0.1;
```
When the selection has ≤32 boundary pixels the stride is 1, so each hole pixel scans *all* of them; the `Math.hypot` per sample makes this materially slower than it looks. A 1 M px hole with 100 k boundary points is ~32 M `hypot` calls *(computed)*; with a compact selection it degrades toward O(hole × boundary) *(uncertain — depends on selection shape; not benchmarked)*.
- None of these paths check for cancellation, yield to the event loop, or report progress. `aiBusy` sets a flag (`useEditorStore.ts:2618`) but there is no way to abort.

**Fix (F5/F10):** move both to a worker with a progress channel. For AI, downsample the matte to ≤2048 px on the long edge and upsample during the `putImageData` paint pass in tiles of 512 px, calling `await scheduler.yield()` between tiles (or `setTimeout(0)`), with an `AbortSignal` from the modal. For content-aware fill, cap the sample count to a fixed 32 by building an index array once (no per-pixel `hypot`), and refuse selections above a pixel budget with a clear message. For filters, drop the two redundant copies: transfer the `ImageData` buffer directly (`getImageData(...).data.buffer`) and `putImageData` the returned buffer without re-wrapping.

---

## 6. Canvas / ImageBitmap / object-URL leaks (item 5)

What is already correct:

- `ImageLoader` closes the bitmap on the success path (`ImageLoader.ts:81`) and revokes every object URL, including in `finally` blocks (`:95`, `:194`, `:221`).
- `ImageExporter`, `ProjectSerializer`, `PsdHandler`, `SvgExporter` all revoke after 1 s (`ImageExporter.ts:117-121`, `ProjectSerializer.ts:433`, `PsdHandler.ts:438`, `SvgExporter.ts:290`).
- `HistoryManager.destroyEntry` shrinks evicted canvases to 0×0 (`HistoryManager.ts:96-108`), which is exactly the WebKit remedy.
- `Compositor.mergeLayers` shrinks the merged-away canvas (`Compositor.ts:408-410`).

What leaks:

1. **`getRenderCanvas` per-composite allocation** (`Layer.ts:230`) — the returned canvas is never shrunk. WebKit retains it. This is the leak that exhausts the iOS budget (§3).
2. **Clipping buffer per clipped layer per composite** (`Compositor.ts:162`) — same.
3. **Undo/redo swaps the whole `layers` array without releasing the old canvases**:

```ts
// useEditorStore.ts:2562-2573
const snapshot = history.undo();
if (snapshot) {
  set((state) => ({ ..., layers: snapshot.layers, ... }));
}
```
The previous live layers become garbage but their canvases are never zeroed, and `history.cloneEntry` has just allocated a fresh full set (`HistoryManager.ts:190-195`). Every undo therefore leaves one full document's worth of canvases to WebKit's holding area, plus allocates a new one.
4. **`ImageBitmap` leak on failure**: `createImageBitmap` result is only closed on success (`ImageLoader.ts:73-82`); if `new Layer(...)` throws (which it can, per §3), the bitmap is never closed and there is no `finally`.
5. **Stroke cache not keyed on pixels** (`Compositor.ts:35`) — retains a `(w+2s)×(h+2s)` canvas per styled layer forever, and serves a stale stroke after the layer is painted.

**Fix (F2/F8/F9/F12):** (a) give `Layer` a single reusable `renderTarget` canvas invalidated by `contentVersion`, and have the compositor draw it, instead of allocating per call; (b) pool the clipping buffer at document size once per composite and reuse; (c) in `undo`/`redo`/`jumpToHistory`, zero the outgoing layers' canvases before swapping; (d) wrap bitmap use in `try/finally { bitmap.close() }`; (e) add `contentVersion` to the stroke cache key.

---

## 7. PSD import memory (item 6)

```ts
// PsdHandler.ts:266
psd = readPsd(buffer, { skipThumbnail: true });
```

- Decoding runs **on the main thread**. The file-size cap is 100 MB (`PsdHandler.ts:246`, `canvasHelper.ts:10`), and `ag-psd` materialises a canvas per layer through the factory installed at `PsdHandler.ts:8` — i.e. through `createCanvas`, so each is up to 67 MP.
- There is **no pixel budget**: `MAX_PSD_LAYERS = 100` (`PsdHandler.ts:11`) caps count, not area. Contrast `ProjectSerializer`, which does have one (`ProjectSerializer.ts:67`, `MAX_AGGREGATE_PIXELS = 64_000_000`). Loading a `.photoeditooo` file is therefore *safer* than opening the equivalent PSD.
- Every layer is then **copied a second time** into the editor's own `Layer` canvas (`PsdHandler.ts:157`, `:191`), and the ag-psd canvas is not released. Peak ≈ 2× document pixels + the input buffer.
- Export has the mirror problem: `writePsd` is synchronous and builds the entire output buffer in memory (`PsdHandler.ts:415`), for a document that may already be 1.28 GB.

*(uncertain)* Whether `ag-psd` frees its intermediate canvases is not visible from this repo; the 2× figure assumes it does not, which is the conservative case.

**Fix (F4):** parse in a worker (`readPsd` is pure JS over an `ArrayBuffer`), pre-flight `psd.width * psd.height * 4 * layerCount` against a platform budget before building layers, adopt the ag-psd canvas into the `Layer` instead of `drawImage`-ing it (or zero it immediately after the copy), and stream export via `writePsd` into a `Blob` in chunks if the library allows.

---

## 8. What happens on out-of-memory (item 7)

There is **no OOM guard anywhere**. Concretely:

- No `navigator.deviceMemory` / `navigator.storage.estimate()` preflight (grep for `quota` returns only a comment in `useSettingsStore.ts:79`).
- No aggregate pixel accounting in the store; `ProjectSerializer` is the only place that counts pixels, and only on file load (`ProjectSerializer.ts:67`).
- `Layer` throws on a null context (`Layer.ts:107`), but callers do not catch it: `pushState`, `duplicateLayer`, `addLayer`, `mergeLayers` all construct layers inside user-triggered actions.
- The only recovery UI is `ErrorBoundary` (`ErrorBoundary.tsx`), which by React's contract handles **render/lifecycle** errors only — not the event-handler and promise paths where these throws actually occur — and `RecoveryModal`, which depends on an autosave snapshot that, per §4, will not exist for large documents.
- Several paths swallow failures silently, turning OOM/cross-origin problems into wrong output rather than an error: `Compositor.ts:151` (`catch { // Fallback if cross-origin tainted }`), `Layer.buildMaskAlphaCanvas` (`:292-294`), `PsdHandler` (`:191-193`), `useEditorStore` AI catch-alls (`:2643`, `:2680`).

Net effect: the tab dies (Chrome OOM kill / "Aw, Snap", WebKit canvas-memory exhaustion), and the recovered state is up to 20 s stale at best and absent at worst.

**Fix (F7):** (a) a `DocumentBudget` module that sums `w*h*4 (+mask)` across live layers + one history step, checked before every allocating action, refusing with a toast rather than throwing; (b) wrap `pushState` and layer construction in try/catch that restores the previous `layers` reference so a failed action is atomic; (c) a top-level `window.onerror`/`unhandledrejection` handler that offers "download project now" as a last resort; (d) call `navigator.storage.persist()` once at startup so Safari is less likely to evict the autosave slot.

---

## 9. Can undo be made cheap? (item 8)

Yes — and the code is structured well enough to allow it, because everything funnels through `HistoryManager` (`HistoryManager.ts`) and the store's three consumers (`useEditorStore.ts:2561-2607`). What is missing is any notion of *what changed*.

Evidence that the mechanism does not exist:

- `HistoryEntry` carries `layers: Layer[]` (`HistoryManager.ts:7`) — a structural snapshot, not an operation.
- A repo-wide grep for `dirtyRect|damageRect|tileSize|OffscreenCanvas` returns **0 hits**.
- `Layer.contentVersion` exists (`Layer.ts:78-83`) and is bumped by `invalidateRenderCache`, but is used only to key the mask cache — no tool reports the rectangle it touched.
- The store replaces `layers` wholesale on undo (`useEditorStore.ts:2570`), so nothing can be applied incrementally.

Proposed shape (backwards compatible — keep snapshot entries for structural operations, add delta entries):

```ts
type HistoryEntry =
  | { kind: 'snapshot'; layers: Layer[]; ... }                    // open, crop, resize, merge
  | { kind: 'pixels'; layerId: string; rect: Rect; before: ImageData; after: ImageData }
  | { kind: 'props';  layerId: string; before: Partial<LayerProps>; after: Partial<LayerProps> }
  | { kind: 'selection'; before: Uint8Array|null; after: Uint8Array|null };
```

- Tools already know their dab/segment rect (brush strokes are point-based: `BrushTool.onPointerDown`, `drawPoint`); commit the merged rect on pointer-up.
- A 200×200 brush dab costs 200×200×4 = **160 KB** instead of 1.28 GB — roughly **8000× cheaper** for this document *(computed)*.
- Property commands (opacity, blend mode, visibility, lock) become O(1) — 36 call sites currently pay a full snapshot for a scalar change (`useEditorStore.ts`, 36 `history.pushState(` occurrences).
- Selection commands get their own stack, which also fixes F9.
- Keep the byte budget as the single eviction criterion; with deltas it becomes meaningful (a few hundred MB is hundreds of thousands of dabs).

This is the highest-leverage change in the audit: it fixes F1, F9 and most of the undo-time pressure behind F2, and it is the prerequisite for ever supporting 8K documents.

---

## 10. Five professional features that are genuinely missing

Each checked in code, not assumed.

| Feature | Check performed | Evidence it is missing |
|---|---|---|
| **1. Smart Objects + non-destructive Smart Filters** | grep `smartObject`, `smartFilter`, `filterStack` across `src/` | `LayerType` *declares* `'smart-object'` (`types/editor.ts:79`) but the string appears **nowhere else** — a type stub only. Filters are applied destructively with `putImageData` straight onto the layer (`FilterGalleryModal.tsx:159`) and recorded as a snapshot. No filter stack exists in `Layer` (`Layer.ts:41-80`). |
| **2. 16-bit / 32-bit depth and ICC colour management** | grep `bitDepth`, `colorDepth`, `iccProfile`, `colorProfile`, `cmyk` | **0 hits** for all five. Every buffer is `Uint8ClampedArray` RGBA8 via canvas-2D (`canvasHelper.ts:53-66`), and blend modes are the browser's 8-bit sRGB set (`types/editor.ts:35-51`). No colour-space conversion, no soft proofing, no CMYK. Print work cannot be colour-accurate. |
| **3. Professional brush engine** (pressure, tilt, texture, scatter, flow, wet edges) | grep `pressure`, `tilt`, `pointerType`; read `BrushTool` | **0 hits** for `pressure`/`tilt` in `src/`. `BrushOptions` is `{ size, color, opacity, hardness }` (`BrushTool.ts:4-9`) and `drawPoint` stamps a single hard/soft dab. Pointer pressure from `PointerEvent` is never read, so a stylus behaves like a mouse. |
| **4. Perspective / distort / warp transforms** | grep `perspective`, `warp`, `puppet`; read `TransformTool` + `TransformState` | **0 hits** for all three. `TransformState` carries only `x, y, width, height, rotation, scaleX, scaleY` (`types/editor.ts:252-265`) and `commitTransform` composes `translate`+`rotate` (`useEditorStore.ts:976-1004`). `TransformTool` itself is a move-with-snapping drag (`TransformTool.ts:33-45`). No mesh or quad warp. |
| **5. Print-ready output: CMYK / TIFF / PDF / 16-bit export** | grep `tiff`, `pdf`, `cmyk`; read `ExportFormat` and the Export menu | **0 hits**. `ExportFormat = 'png' \| 'jpeg' \| 'webp'` (`ImageExporter.ts:5`) and the menu offers PNG/JPEG/WebP/SVG/PSD/project only (`MenuBar.tsx:254-280`). No TIFF, no PDF, no 16-bit PNG, no output profile embedding. |

Honourable mentions, also verified absent: **Actions/scripting/batch** (`batch`, `macro` → 0 hits), **layer comps**, **tiled/large-document rendering** (`tileSize` → 0 hits), **group opacity/blend** (documented as unimplemented in `docs/PERFORMANCE.md` §"What is still slow" item 2, consistent with `Compositor.ts:109` skipping group nodes).

Note on ordering: features 1 and 2 are also *stability* features — a smart-filter stack is what lets a filter be re-edited without re-cloning the document, and a tiled pipeline is the only way past the canvas-area limits in §3. They should be designed together with F1/F2, not after them.

---

## 11. Suggested order of work

1. **F1** delta/tile history (§9) — removes the 3.84 GB floor; unblocks everything else.
2. **F2 + F8** compositor render-target reuse and canvas release on undo — removes per-frame allocation and the WebKit leak.
3. **F3 + F13** blob-based, incremental, off-thread autosave with visible failure — restores the safety net.
4. **F6 + F7** platform-aware budget and non-throwing guards — makes the failure graceful instead of fatal.
5. **F4** PSD in a worker with a pixel budget.
6. **F5 + F10** worker/yield/cancel for AI and the redundant filter copies.
7. **F11, F12, F14** small correctness/leak fixes — cheap, do them in the same PRs.

---

## 12. Uncertain / not verified

- All byte figures are **computed from the code's constants**, not measured with a heap profiler or `performance.measureUserAgentSpecificMemory`. The arithmetic is deterministic; the *timings* (200–400 ms filter task, seconds for autosave) are estimates extrapolated from layer size and from the project's own 12 MP measurement in `docs/PERFORMANCE.md`.
- Safari's total canvas budget (~384 MB) is taken from a 2022 third-party write-up for Safari 15; it is device- and version-dependent and may differ on iOS 17+. The 16,777,216 px per-canvas cap is corroborated by the same source and by the error text it quotes, but I did not test it on a device in this run.
- `ag-psd`'s internal buffer lifetime was inferred, not read (it is a dependency, not repo code), so the PSD 2× peak is a conservative assumption.
- Content-aware fill's worst-case complexity depends on selection shape; I traced the loop but did not benchmark it.
- No runtime OOM was reproduced in this audit; every failure mode is derived from control flow and published browser limits.

---

## 13. Evidence index (file:line)

| Ref | File:line |
|---|---|
| Full-layer clone per history step | `src/core/HistoryManager.ts:48`, `:51-54`, `:81-92`, `:190-195`; `src/core/Layer.ts:537`, `:566` |
| 192 MB budget, 3-entry floor | `src/core/HistoryManager.ts:31`, `:35`, `:81-86` |
| History depth setting | `src/store/useSettingsStore.ts:34`, `src/App.tsx:99` |
| Layer canvas + throw on null ctx | `src/core/Layer.ts:104-107` |
| Per-composite masked-layer canvas | `src/core/Layer.ts:230-238`, `:258-259` |
| Per-composite clipping canvas | `src/core/Compositor.ts:162` |
| Per-composite adjustment readback + copy | `src/core/Compositor.ts:114-116`, `:151` |
| Inner-shadow canvas per composite | `src/core/Compositor.ts:276` |
| Group nodes skipped (no group pass) | `src/core/Compositor.ts:109` |
| Canvas release on merge | `src/core/Compositor.ts:408-410` |
| Stroke cache key (no contentVersion) | `src/core/Compositor.ts:35`, `:62` |
| Composite at doc resolution each frame | `src/components/viewport/CanvasRenderer.tsx:201`, `:207`, `:238`, `:292-305` |
| Per-pointer-move store writes | `src/components/viewport/DocumentViewport.tsx:445`, `:458`, `:488` |
| Canvas clamps | `src/utils/canvasHelper.ts:7-8`, `:15-28`, `:53-58` |
| Silent downscale on import | `src/core/io/ImageLoader.ts:74-80`, `:120-127`; `src/core/io/PsdHandler.ts:265` |
| Autosave interval + serialise + cap | `src/core/io/AutosaveManager.ts:135`, `:201`, `:209-217`, `:220`, `:231` |
| base64 PNG per layer | `src/core/io/ProjectSerializer.ts:157-162`, `:173`, `:212` |
| Autosave errors swallowed | `src/core/io/autosave.ts:8-11` |
| Autosave cleared on export | `src/App.tsx:395` |
| PSD parse on main thread, no pixel budget | `src/core/io/PsdHandler.ts:8`, `:11`, `:246`, `:266`, `:157`, `:191`; `:415` |
| Filter worker + copies | `src/components/modals/FilterGalleryModal.tsx:149`, `:151`, `:157`, `:159`; `src/core/workers/FilterRunner.ts:80`, `:137` |
| Convolution full-buffer alloc | `src/core/filters/Convolution.ts:14`, `:94` |
| AI main-thread work | `src/core/ai/SmartSegmentation.ts:33`, `:132`, `:251`, `:318-322`; `src/core/ai/SubjectMatte.ts:55`, `:202`, `:225`; `src/core/ai/MediaPipeSegmenter.ts:121` |
| Selection change pushes layer snapshot | `src/store/useEditorStore.ts:2637`, `:2662`, `:2546-2558` |
| Undo swaps layers without release | `src/store/useEditorStore.ts:2562-2573` |
| Bitmap closed only on success | `src/core/io/ImageLoader.ts:73-82` |
| ErrorBoundary scope | `src/components/common/ErrorBoundary.tsx:19-25` |
| Feature gaps | `src/types/editor.ts:79`, `:252-265`; `src/core/tools/BrushTool.ts:4-9`; `src/core/io/ImageExporter.ts:5`; `src/components/menubar/MenuBar.tsx:254-280`; `src/store/useEditorStore.ts:976-1001` |

External:

- [pqina.nl — Canvas area exceeds the maximum limit](https://pqina.nl/blog/canvas-area-exceeds-the-maximum-limit) (16,777,216 px cap; macOS `getImageData` `InvalidStateError`)
- [pqina.nl — Total canvas memory use exceeds the maximum limit](https://pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit/) (~384 MB total on iOS Safari 15; `getContext` returns `null` past it; must shrink canvases manually)
- [MDN — Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) (`QuotaExceededError`; Safari 1 GiB initial quota then prompt; 7-day proactive eviction)

---

## 14. Implementation status (2026-11-07, same day)

Landed in the working tree after this audit; every claim below is covered by a test in
`tests/engine/stability_hardening.test.ts` and, for the browser-only parts, re-checked against real canvas
modules in Chromium (dev server, dynamic `import()` of `src/core/*`).

| Item | Status | What changed |
| :--- | :--- | :--- |
| **F1** history = full clone per step | **Partially fixed** | Snapshots are copy-on-write: a layer's pixels are copied only when `contentVersion` changed since the previous snapshot, and snapshots are read-only. Property/selection-only entries now cost 0 bytes; a one-layer paint costs one layer instead of the document. |
| **F2** per-frame full-size allocations | **Fixed** | `Layer.getRenderCanvas` draws into a per-layer render target that is cleared and reused; clipping masks share one document-sized buffer per composite; the inner-shadow buffer is cached per layer (was allocated + recomposited every frame). Alpha-mask cache threshold raised 16 MP → 64 MP so 4096×4096 is cached instead of rebuilt per frame. |
| **F3** synchronous base64 autosave | **Partially fixed** | `ProjectSerializer.serializeAsync` encodes per layer through `toBlob` + `FileReader` (async, browser-side encode), caches each layer's data URL on `contentVersion` (unchanged layers are not re-encoded), yields to the browser between layers, and pre-flights `AUTOSAVE_MAX_PIXELS` (32 MP) before any work. The single-slot JSON layout and per-layer record splitting are unchanged. |
| **F8** undo leaks live canvases | **Fixed** | `undo`/`redo`/`jumpToHistory` release the replaced layers' canvases (`width = 0`, the WebKit remedy). |
| **F9** selection pushes a full snapshot | **Fixed** (as a consequence of F1) | Selection-only changes bump no `contentVersion`, so every layer is shared and the entry costs no pixels. |
| **F11** stroke cache keyed on size+colour | **Fixed** | The key now includes `contentVersion`, so painting invalidates the outline; `Compositor.mergeLayers` and transform/trim commits also invalidate the layer cache. |
| **F12** `ImageBitmap` leaked on failure | **Fixed** | Wrapped in `try/finally { bitmap?.close?.() }`. |
| **F13** autosave failures only in console | **Fixed** | `AutosaveManager` keeps `getLastError()`, and `autosave.ts` dispatches `photoeditooo:autosave-error`; `App` shows it as a toast. |
| **F14** export deletes the recovery slot | **Fixed** | Export no longer clears the autosave slot. |
| **F4** PSD parse on the main thread, no pixel budget | **Open** | `readPsd` still runs on the UI thread and `PsdHandler` still has no aggregate pixel budget. |
| **F5** AI/content-aware fill unbounded, uncancellable | **Open** | Still main-thread; no `AbortSignal`, no progress. |
| **F6** clamps 4× above Safari's per-canvas cap | **Open** | `MAX_CANVAS_AREA` is still 67 MP with no platform branch and no warning on silent downscale. |
| **F7** no OOM guard / rollback | **Open** | Layer construction still throws from event handlers; no document budget preflight, no `window.onerror` recovery offer. |
| **F10** filter apply copies 4× | **Open** | Same `getImageData`/`slice`/`ImageData` copies; only the worker path is unchanged. |

### 14.1 Measured effect of the history change (Chromium, real canvas)

400×400 layer = 640,000 bytes of RGBA:

| Sequence | Retained pixel bytes |
| :--- | ---: |
| First snapshot | 640,000 |
| + 10 property edits, then read the stack | **640,000** (previously 11 × 640,000 = 7.04 MB) |
| + painting one layer, then read the stack | 1,280,000 |

Undo/redo correctness was re-verified against the live store and renderer: paint → 255 alpha, undo → 0,
redo → 255, and the replaced document canvas reports `width === 0` after undo.

Autosave encoding, measured on the same build with `HTMLCanvasElement.prototype.toBlob` instrumented:
first snapshot 1 encode, immediate second snapshot **0** encodings, after editing the layer 1 encode.

### 14.2 Remaining work, in the order this audit recommends

1. **F1b — per-stroke pixel deltas.** History entries are still whole layers. A delta entry
   (`layerId + rect + before/after ImageData`) would make a 200×200 dab ~160 kB instead of a 64 MB layer copy
   at 4000×4000. This needs a stroke buffer (paint into a scratch canvas, composite on commit) or per-dab rect
   tracking in the tools; the current copy-on-write layer is what makes that change safe to attempt.
2. **F4** PSD parse in a worker + aggregate pixel budget.
3. **F6 + F7** platform-aware canvas budget, non-throwing guards, last-resort "download project" prompt.
4. **F5 + F10** worker/yield/cancel for AI, and dropping the redundant filter copies.
