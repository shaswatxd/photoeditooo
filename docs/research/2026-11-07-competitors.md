# 2026-11-07 — Competitor + technique survey: in-browser professional photo editors

**Question answered:** what does "best in class" mean for a browser-based professional raster editor in 2026, what engineering techniques keep such an editor alive in a tab, and where does PhotoEditooo stand against both.

**Scope:** Photopea, Pixlr (Editor / E), Canva photo editor, Adobe Photoshop on the web, Fotor, Polarr (Pro, web), miniPaint (open-source reference). Version/date caveat: web products ship continuously; every claim below is pinned to a page fetched on **2026-11-07** and quoted in the source log (§7).

**Method and evidence tiers**

| Tier | Meaning | Used for |
| :--- | :--- | :--- |
| A — primary code | This repo's source, types, tests | PhotoEditooo's actual state |
| B — vendor documentation | The product's own pages, Adobe Help, Chrome/web.dev engineering posts | Competitor features, platform limits |
| C — secondary | Practitioner write-ups that reproduce a browser behaviour | Canvas limits where no vendor doc exists |
| D — inference | My reasoning from A/B/C | Marked as "inference" in text, never in a matrix cell |

Rules applied: a cell is filled only from a page that states it; where a vendor page is silent the cell says **not documented**, not "no". Prices are only written as numbers when the page rendered them as numbers (Pixlr did; Canva, Fotor, Polarr and Adobe did not — they render region-dependent prices client-side).

---

## 1. Snapshot matrix

### 1.1 Editing model

| Product | Layers | Masks | Adjustment layers | Smart objects | Vector / type | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Photopea** | Yes — plus Channels, Paths, Layer Styles, Layer Comps ([homepage](https://www.photopea.com/)) | Yes (Layer Styles + Masks are first-class chapters in its manual) | Yes (stated on homepage) | Yes (stated on homepage) | Yes — vector graphics editable in-app; "Vectorize Bitmap" | Full Photoshop-class document model |
| **Photoshop on the web** | Yes, incl. all 10 layer styles and layer actions such as *Convert to smart object*, *Create clipping mask* ([Adobe compare table](https://helpx.adobe.com/photoshop/web/get-set-up/learn-the-basics/compare-photoshop-web-and-desktop-features.html), updated 2025-10-28) | Yes, plus Select and Mask workspace | Yes — 11 types; **Levels and Curves "limited functionality"** | Yes, "Limited functionality" | Shapes + horizontal type; **no pen tool, no text on path, no vertical type** | Real layer model, trimmed toolset |
| **Pixlr E** | Yes, with a full Layer menu (new/duplicate/rasterize/merge/flatten) ([pixlr.com/editor](https://pixlr.com/editor)) | Yes — AI smart mask, add/use/remove/invert mask, extract mask as layer, mask→selection | **Not documented** — adjustments live in an Adjust menu, no adjustment-layer entry in the layer menu | **Not documented** | Shape tool (pixel *or* vector), text layers; frame tool | Strong raster layers, shallow non-destructive model |
| **Canva photo editor** | Design-canvas objects; the product page documents filters, adjustments, Smart Crop, Magic Eraser, not layers/masks ([canva.com/photo-editor](https://www.canva.com/photo-editor/)) | No layer-mask concept documented | No | No | Text, shapes, stickers, frames at design level | Layout tool with photo editing attached |
| **Fotor** | Not a layer stack — its own tool list sells "Image to Layer: turn a flat image into editable layers" as a *converter* ([fotor.com/pricing](https://www.fotor.com/pricing/)) | Not documented | Not documented | Not documented | Text, stickers, frames, collage | Flat editor + AI toolbox |
| **Polarr Pro (web)** | "Layers" = Text / Shape / Preset overlay / Custom overlay, 12 blend modes ([polarr.com/web](https://www.polarr.com/web)) | Yes — brush (edge-aware), color, radial, gradient, luminance, depth; unlimited stacking | No (global adjustments + local masks instead) | No | Text and shapes with blending | Photo tuner with local masks, not a compositor |
| **miniPaint** | Yes — multi-layer, merge/flatten, transparency ([README](https://github.com/viliusle/miniPaint)) | Not documented | No | No | Text tool, shapes, borders | Honest hobby-grade layers |
| **PhotoEditooo** | Layers, groups (flat), clipping, 12 blend modes, 6/10 layer styles ([docs/FEATURE_AUDIT.md](../FEATURE_AUDIT.md)) | Layer + clipping masks; no vector masks | 9 types, **recomputed every composite** | No | Editable shapes (rect/ellipse), curved text, no boolean ops | Layer model is real; non-destructive depth is thin |

### 1.2 AI

| Product | Shipped AI (as documented) | Source |
| :--- | :--- | :--- |
| Photopea | One-click background removal; "replace any part of an image with a new content through a text description" | [photopea.com](https://www.photopea.com/) |
| Photoshop web | Generative Fill, Generative Expand, Harmonize, Generative Upscale, Generate Image, Generate Similar, Reference image — Firefly-backed | [Adobe compare](https://helpx.adobe.com/photoshop/web/get-set-up/learn-the-basics/compare-photoshop-web-and-desktop-features.html); [product page](https://www.adobe.com/products/photoshop/online.html) |
| Pixlr | Select Subject, AI smart mask, cutout tool, AI super sharp, AI remove noise; metered by AI credits | [pixlr.com/editor](https://pixlr.com/editor), [pricing](https://pixlr.com/pricing/) |
| Canva | Magic Eraser, Magic Edit (prompt add/replace), Background Remover, Pixel Eraser, Background Generator, Magic Media, Magic Layers, object detection on click | [canva.com/photo-editor](https://www.canva.com/photo-editor/) |
| Fotor | AI Replace, AI Expand (outpainting), background remover, object/person removal, text-to-image, AI batch edit | [fotor.com](https://www.fotor.com/), [pricing](https://www.fotor.com/pricing/) |
| Polarr | "Dozens of advanced AI enabled tools", face detection; batch RAW AI workflow is a separate product (Polarr Next, beta) | [polarr.com](https://www.polarr.com/), [polarr.com/web](https://www.polarr.com/web) |
| miniPaint | None documented | [README](https://github.com/viliusle/miniPaint) |
| PhotoEditooo | MediaPipe Image Segmenter (self-hosted `.tflite`, GPU→CPU fallback) for subject/background; saliency-based `selectSubject`; exemplar-diffusion `contentAwareFill` — **but `docs/AI_FEATURES.md` still says "no AI features"** | `src/core/ai/MediaPipeSegmenter.ts:1-12`, `SmartSegmentation.ts:20,202,241` |

### 1.3 Files, export, delivery

| Product | Import | Export | Offline / PWA | Collaboration / cloud |
| :--- | :--- | :--- | :--- | :--- |
| Photopea | PSD/PSB, AI, PDF, XCF, Sketch, XD, PXD, CDR, EPS, TIFF, SVG, ICO, JP2/JPX, TGA, DDS (manifest `file_handlers`) + Figma, INDD, 40 more, RAW (DNG/CR2/CR3/NEF/ARW/RW2/RAF/ORF/FFF) | PSD is "the main format"; Save/Save As + batch via scripts documented | **Yes** — installable PWA; "disconnect from the internet and keep using it completely offline" | Storage endpoints: local device, Google Drive, Dropbox, OneDrive, Peadrive; teams with Read/Write sharing — **not real-time co-editing** |
| Photoshop web | PSD, PSDC, PNG, JPEG, TIFF, HEIC, PSB, RAW, WebP | PSD, PNG, JPEG, TIFF, WebP (no RAW export) | Not claimed on the product page; account-bound cloud app | Creative Cloud documents, sharing, comments (Adobe ecosystem) |
| Pixlr E | Common raster; **PXZ** is the project format ("save it as PXZ… from the local temporary cache") | Quick export PNG, export layers as PNG, print | No offline claim; project cache is local-temporary | Pixlr account across web/desktop/mobile; no real-time editing documented |
| Canva | Upload formats governed by Canva's upload requirements (page not machine-readable at fetch time); Image Converter tool | Image converter, download/share to social | **Yes** — "Canva Offline" is a Pro feature | **Real-time collaboration and comments** — its main differentiator |
| Fotor | Raster uploads; batch editor | Free: JPG/PNG/PDF. Paid: HD JPG/PNG/PDF + transparent PNG | No; native apps for iOS/Android/Windows/Mac instead | Cloud projects, 512 MB on free tier / 2 GB–500 GB paid |
| Polarr | JPEG/PNG family on Pro web (no RAW entry in the Pro feature table; RAW belongs to Polarr Next) | Format/compression/resize/metadata controls; batch export is Pro | Not claimed for web | Polarr account sync across platforms |
| miniPaint | Images, directories, URLs, data URLs, clipboard | PNG, JPG, BMP, WEBP, animated GIF, TIFF, JSON (layers), print | Fully client-side, no server; no PWA claim in README | None |
| PhotoEditooo | PNG/JPEG/WebP, PSD (ag-psd 34.1.0), project v1.3 | PNG/JPEG/WebP, PSD, SVG; no TIFF/PDF/AVIF | Local-first, no upload; **no service worker / PWA in `src/`** | None — single-document, local only |

### 1.4 Performance approach (what is actually documented)

| Product | Documented technique |
| :--- | :--- |
| Photopea | WebGL acceleration since 2015: "pixel data of each layer are stored in WebGL memory", blending for all modes, masking/layer-style weighted average and the viewport (zoom, grid, selection) on the GPU. Same document redrew in **850 ms → 55 ms** at 2048×1152 with 10 full-size layers + 3 effects ([blog.photopea.com/photopea-1-3](https://blog.photopea.com/photopea-1-3.html)) |
| Photoshop web | C++ ported with Emscripten; **WASM threads** (dynamic multithreading called "a critical requirement"); SIMD (Halide: 3–4× average, 80–160× in cases); **OPFS used to page document data disk↔memory while panning** (mmap substitute); Display P3 canvas; Lit web components; Workbox service worker precaching JS/WASM — "decreased the time spent on code initialization by 75%" ([web.dev/articles/ps-on-the-web](https://web.dev/articles/ps-on-the-web)) |
| Pixlr / Canva / Fotor / Polarr | **Not documented publicly** — no engineering post found in this pass. Do not assume WebGL or WASM either way |
| miniPaint | README documents no WebGL/WASM/worker architecture; plain canvas app |
| PhotoEditooo | rAF-coalesced composites, cached alpha-mask canvases (95 ms → 1 ms per masked layer at 6 MP), one worker for filter maths with transferables, **no** WebGL compositing, **no** OffscreenCanvas, **no** tiling, PSD parse on the main thread (`docs/PERFORMANCE.md`, `src/core/workers/FilterRunner.ts`) |

### 1.5 Pricing (2026-11-07) and weaknesses

| Product | Pricing as published | Notable weaknesses |
| :--- | :--- | :--- |
| Photopea | Free core — "enjoy all the premium features without spending a dime"; no consumer subscription found on the site | Effectively a one-developer product (Chrome's post: "developed by Ivan Kutskir", started 2012) — bus factor; sharing is file/team based, not live co-editing; GPU path can silently fall back to CPU when WebGL cannot handle the image size (vendor + community reports) |
| Photoshop web | Free to start on the web; full toolset rides on Photoshop plans. Exact price is rendered per region — **not captured** | Long list of desktop features absent: pen tool, magic wand, polygon lasso, history brush, patch tool, blur tool, text on path, vertical type, actions, smart filters, filter gallery, neural filters, lens correction, warp, puppet warp ([Adobe compare](https://helpx.adobe.com/photoshop/web/get-set-up/learn-the-basics/compare-photoshop-web-and-desktop-features.html)). The free quick-action uploader on the same product page caps at **40 MB and 8,000×8,000 px** |
| Pixlr | **$2.49/mo** Plus, **$9.99/mo** Premium, **$24.99/mo** Ultra (monthly; yearly −20%) ([pricing](https://pixlr.com/pricing/)) | AI is credit-metered (80 credits on Plus); no documented adjustment layers or smart objects; free tier is ad-supported |
| Canva | Free / Pro / Business / Enterprise tiers; numbers not rendered server-side — **not captured** | Not a compositor: no layer masks, adjustment layers, smart objects, PSD round-trip; editing is bound to a design canvas and its asset model |
| Fotor | Basic free (512 MB cloud, JPG/PNG/PDF); Pro / Pro+ / Max with credits. **Numbers rendered as "–" — not captured** | Flat editor (its own "Image to Layer" tool exists precisely because there is no layer stack); watermark-free export is paid; AI credits gate the headline features |
| Polarr | Free vs Pro feature split published; **prices not captured** | Photography-tuner model: no PSD, no adjustment layers, no smart objects, no vector editing depth; web/desktop roadmap is opaque |
| miniPaint | Free, MIT | No PSD, no masks documented, no colour management, no large-document strategy |
| PhotoEditooo | Free, MIT, self-hosted | See §4 — the gaps are non-destructive depth, generative AI, format breadth, GPU/tiling, collaboration, retouch depth |

---

## 2. What "best in class" actually means in 2026

Five things recur across every serious product, and are therefore table stakes rather than differentiators:

1. **A real document model, not a filter pipeline.** Every product that competes for professional users has layers; the ones that win on fidelity also have masks and *some* non-destructive construct (Photopea: adjustment layers + smart objects; Photoshop web: 11 adjustment types + limited smart objects; Pixlr: masks but no adjustment layers; Polarr: stacked local masks instead of adjustment layers).
2. **AI is a feature row now, not a research project.** Five of six commercial products ship prompt-driven editing or one-click cutout, and four meter it with credits. The only product with no AI is the open-source reference.
3. **Format breadth is a moat.** Photopea's differentiator is not its brush engine, it is that it opens AI/XD/Sketch/Figma/INDD/CDR/RAW in a tab. Photoshop web leans on PSD/PSB/RAW/HEIC/TIFF. Nobody wins professional trust with PNG/JPEG alone.
4. **The browser is treated as a hostile runtime.** The two most credible engineering stories (Photopea's WebGL layer storage; Photoshop's WASM threads + OPFS paging + P3 canvas) are both about moving pixels off the JS heap and out of a single canvas.
5. **Collaboration is where the cloud products separate.** Canva's real-time editing and comments, Photoshop's cloud documents, Photopea's team-shared Peadrive. Local-only is a privacy selling point and a collaboration ceiling at the same time.

---

## 3. Stability techniques a tab-based editor needs

Each row: the technique, the evidence, and what PhotoEditooo does today (tier A, from source).

### 3.1 Canvas size and memory ceilings

**Technique: probe the device's real canvas limits instead of hard-coding one number; cap total canvas memory, not just one canvas.**

- Browsers do not expose their canvas limits and give no feedback when a canvas is unusable — that is the stated reason `canvas-size` exists, and it ships per-platform test results ([github.com/jhildenbiddle/canvas-size](https://github.com/jhildenbiddle/canvas-size)).
- iOS Safari rejects any canvas with **more than 16,777,216 pixels** (area, not per-edge): a 4097×4096 canvas warns `Canvas area exceeds the maximum limit (width * height > 16777216)`. On macOS Safari the canvas is created but `getImageData()` over the limit throws `InvalidStateError` and invalidates the canvas ([pqina.nl](https://pqina.nl/blog/canvas-area-exceeds-the-maximum-limit), tier C, 2022).
- Safari also enforces a **total** canvas memory budget (roughly 384 MB on iOS 15): once exceeded, `getContext('2d')` returns `null` and canvases silently draw transparent. The workaround is explicit release — set `canvas.width = canvas.height = 1` and clear — because Safari retains detached canvases ([pqina.nl](https://pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit), tier C).
- PhotoEditooo today: one global `MAX_CANVAS_DIMENSION = 16384` and `MAX_CANVAS_AREA = 67_108_864` (67 MP) applied by `clampDimensions()` (`src/utils/canvasHelper.ts:6-25`). 67 MP is **4× the iOS Safari area limit**, so a legal document in our app is an illegal canvas on iPhone/iPad. No total-canvas-memory accounting exists.

**Technique: tile the document; composite only the visible region.**

- The strongest public evidence that large documents need an out-of-core path is Photoshop's: "a critical need for Photoshop is the ability to dynamically move data from on-disk to in-memory as the user pans around… memory mapping via `mmap`… until origin private file system access handles were developed" ([web.dev](https://web.dev/articles/ps-on-the-web)).
- PhotoEditooo: no tiling, no dirty-region rendering — every paint redraws the whole viewport (`docs/PERFORMANCE.md`, "What is still slow" items 5–6).

### 3.2 Storage

**Technique: OPFS for project bytes; IndexedDB only for small metadata.**

- The platform guidance is explicit: "For file-based content, use the Origin Private File System (OPFS). For other data, use IndexedDB" ([web.dev/articles/storage-for-the-web](https://web.dev/articles/storage-for-the-web)).
- OPFS is designed for this: it is "highly optimized for performance", and inside a worker it exposes **synchronous in-place** `read`/`write`/`truncate`/`flush` via `createSyncAccessHandle()` — the pattern WASM/C-style code needs ([web.dev/articles/origin-private-file-system](https://web.dev/articles/origin-private-file-system)).
- PhotoEditooo: autosave is a **single-slot IndexedDB record whose payload is one JSON string** (`src/core/io/AutosaveManager.ts:5-9,35-38`). A layered 4K document becomes one large string, serialized on the main thread, with no partial write and no versioning.

**Technique: request persistent storage and plan for eviction.**

- By default all of this is "best effort" and the browser may evict it; `navigator.storage.persist()` moves the origin to persistent. Safari additionally imposes a **seven-day cap on all script-writable storage** (IndexedDB, Cache API, service worker registrations) unless the site is an installed PWA ([web.dev/articles/storage-for-the-web](https://web.dev/articles/storage-for-the-web)).
- Practical consequence: an IndexedDB-only autosave is not durable on Safari for a user who returns after a week — and "crash recovery" that silently loses the recovery copy is worse than none. Check `navigator.storage.estimate()` and surface `usageDetails.fileSystem` for OPFS ([OPFS article](https://web.dev/articles/origin-private-file-system)).

### 3.3 Compute

**Technique: a worker pool sized to the device, with transferables — not one worker.**

- `navigator.hardwareConcurrency` reports the logical processors the browser is willing to let you use, and MDN's own example builds a pool of that size ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/hardwareConcurrency)).
- PhotoEditooo: exactly one `Worker` instance for all filter/adjustment jobs (`src/core/workers/FilterRunner.ts:26,64-70`). Two concurrent jobs serialize; a 12-core machine uses one core.

**Technique: OffscreenCanvas so compositing does not block input.**

- `OffscreenCanvas` decouples the canvas from the DOM, is transferable, and can render inside a worker; `transferControlToOffscreen()` hands a visible canvas to a worker, where `requestAnimationFrame` is available. It also fires `contextlost`/`contextrestored`, which is the hook for GPU resets ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas)).
- PhotoEditooo: no OffscreenCanvas anywhere in `src/` (grep: zero hits); compositing is on the UI thread by design (`docs/PERFORMANCE.md`).

**Technique: WebGL/WebGPU for blending, with an explicit CPU fallback.**

- Photopea's model is the reference: keep per-layer pixels in GPU memory and do blending, masking and viewport composition there — 850 ms → 55 ms on the same document ([blog](https://blog.photopea.com/photopea-1-3.html)).
- PhotoEditooo: the only WebGL use is MediaPipe's GPU delegate (`src/core/ai/MediaPipeSegmenter.ts:96`); compositing is Canvas 2D.

### 3.4 Codecs and large-image I/O

**Technique: WebCodecs / `ImageDecoder` for decode, encode and frame-accurate export instead of bundling codecs in WASM.**

- WebCodecs exposes the browser's hardware-accelerated decoders/encoders, does the heavy lifting asynchronously off the main thread, and is meant to be driven from a worker; `VideoFrame` is a `CanvasImageSource` and accepts a canvas, so canvas→encoded-file is direct. Frames must be `close()`d or memory grows ([developer.chrome.com — WebCodecs](https://developer.chrome.com/docs/web-platform/best-practices/webcodecs)).
- PhotoEditooo: no WebCodecs, no `ImageDecoder` (grep: zero hits). PSD encode/decode runs on the main thread.

### 3.5 Crash detection, recovery, safe mode

**Technique: treat `visibilitychange` → hidden as the end of the session, keep a heartbeat, and check `document.wasDiscarded` on boot.**

- The platform is blunt about this: the `unload` event "is never recommended because it's unreliable"; `beforeunload` should only warn about unsaved changes; the transition to **hidden** "is often the last state change that is reliably observable", so persist state there. `document.wasDiscarded` tells you at load time that the browser discarded your tab under memory pressure, and `freeze` is where you must close IndexedDB connections ([Page Lifecycle API](https://developer.chrome.com/articles/page-lifecycle-api), updated 2026-10-16).
- **No platform API reports a tab crash.** A crash is therefore inferred, not observed: a "session in progress" marker plus a periodically refreshed timestamp in storage means that on next boot an unclosed marker = crash/kill, and the app can offer recovery or enter a reduced "safe mode" (no GPU path, no heavy caches). This part is **inference** from the lifecycle guarantees above, not a quoted vendor statement.
- PhotoEditooo: zero `visibilitychange` / `pagehide` / `wasDiscarded` handlers in `src/` (grep: zero hits). Autosave runs on a 20 s timer (`docs/ROADMAP.md`), so a crash loses up to 20 s and a backgrounded tab keeps a timer the browser may freeze.

### 3.6 Memory telemetry

**Technique: measure the whole page, on a schedule, and only where the platform allows it.**

- `performance.measureUserAgentSpecificMemory()` estimates total page memory (JS + DOM + workers, with per-URL attribution), unlike the legacy `performance.memory` heap number; it requires **cross-origin isolation** (COOP+COEP) and is Chromium-only, so it must be telemetry, never a gate ([web.dev](https://web.dev/articles/monitor-total-page-memory-usage)).
- PhotoEditooo: uses `navigator.deviceMemory` only to pick a segmentation model (`src/core/ai/SubjectMatte.ts:23-26`); no memory telemetry, and the app is not cross-origin isolated.

---

## 4. Gap analysis — the six to close first

Ranked by "does its absence make us look non-professional next to the products above", not by implementation cost.

1. **Non-destructive pipeline that survives PSD.** Our adjustment layers are recomputed every composite and **omitted on PSD export**; text exports as pixels; layer styles and smart objects are dropped with a warning; group opacity/blend is stored but not composited ([docs/PSD_COMPATIBILITY.md](../PSD_COMPATIBILITY.md), [docs/FEATURE_AUDIT.md](../FEATURE_AUDIT.md)). Photoshop web ships 11 adjustment-layer types and all 10 layer styles; Photopea ships adjustment layers + smart objects. A professional who round-trips a PSD through us loses the editability they came for.
2. **Prompt-driven generative edit.** Photopea (text-prompt replace), Photoshop web (Generative Fill/Expand/Harmonize/Upscale), Canva (Magic Edit/Media), Fotor (AI Replace/Expand), Pixlr (AI credits) all ship it. We have MediaPipe segmentation plus a heuristic exemplar-diffusion fill — real, but a different category. This is the single most visible "2026 product" gap.
3. **Format and colour breadth.** Photopea opens AI/XD/Sketch/Figma/INDD/CDR/RAW; Photoshop web imports PSD/PSB/RAW/HEIC/TIFF. We import PNG/JPEG/WebP/PSD and assume sRGB 8-bit ([docs/PSD_COMPATIBILITY.md](../PSD_COMPATIBILITY.md)). Missing: RAW, HEIC, TIFF, PDF, vector-format import; TIFF/PDF/AVIF export; ICC profiles and 16-bit. Photopea also advertises 8/16/32-bit and ICC-defined colour spaces ([Photopea manual](https://www.photopea.com/learn/)).
4. **A GPU/tiled compositor for large documents.** No WebGL compositing, no tiling, no OffscreenCanvas, no dirty regions, PSD parsing on the UI thread ([docs/PERFORMANCE.md](../PERFORMANCE.md)). Photopea keeps layer pixels in WebGL memory; Photoshop uses WASM threads + OPFS paging. Without this, "8K document with 60 layers" is not a supportable claim.
5. **Collaboration and cloud versions.** Canva: real-time editing + comments. Photoshop: cloud documents. Photopea: team-shared Peadrive with read/write permissions. We are single-document, local-only, with one autosave slot and no share link ([docs/ROADMAP.md](../ROADMAP.md) P2). Local-first is a legitimate position — but then "share a link, get comments" must be answered some other way.
6. **Retouch, transform and vector depth.** Liquify exists in Photopea, Photoshop web, Pixlr E and Polarr; puppet/perspective warp in Photopea and Photoshop desktop; patch tool in Photoshop desktop. We have none of those, plus no brush dynamics/presets, no vector masks, no boolean path ops, no layer search, no distribute ([docs/FEATURE_AUDIT.md](../FEATURE_AUDIT.md)). These are the tools a retoucher reaches for hourly.

Deliberately **not** in the six: multi-document tabs, batch export, histogram panel, red-eye. They matter, but no competitor wins a comparison on them.

---

## 5. The three stability techniques we are most likely missing

1. **Device-probed canvas budgets + a total-canvas-memory ceiling + explicit canvas release.** We hard-code 16384 px / 67 MP (`src/utils/canvasHelper.ts:6-7`); iOS Safari caps area at 16.7 MP and total canvas memory around 384 MB, then silently returns `null` contexts. Fix: probe with `canvas-size`, budget bytes (w×h×4) across all live canvases, release canvases explicitly on eviction. Sources: [canvas-size](https://github.com/jhildenbiddle/canvas-size), [area limit](https://pqina.nl/blog/canvas-area-exceeds-the-maximum-limit), [total memory](https://pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit).
2. **OPFS-backed project storage + `navigator.storage.persist()`.** Our autosave is one IndexedDB slot holding one JSON string; Safari caps script-writable storage at seven days of non-use unless installed as a PWA, and default storage is evictable. Source: [storage-for-the-web](https://web.dev/articles/storage-for-the-web), [OPFS](https://web.dev/articles/origin-private-file-system).
3. **Crash detection and safe mode.** We register no `visibilitychange`, `pagehide` or `wasDiscarded` handlers; recovery depends on a 20 s timer that a frozen background tab will not run. Fix: heartbeat + dirty marker written on `hidden`, crash inferred at boot, then a reduced mode (CPU compositor, small history, no model warm-up). Source: [Page Lifecycle API](https://developer.chrome.com/articles/page-lifecycle-api).

Runner-up worth scheduling next: worker pool sized by `hardwareConcurrency` (we run one worker — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/hardwareConcurrency)), and OffscreenCanvas for compositing ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas)).

---

## 6. Repo evidence used (tier A)

| Claim | Location |
| :--- | :--- |
| Canvas caps 16384 px / 67 MP applied globally | `src/utils/canvasHelper.ts:6-25` |
| Single filter worker, not a pool | `src/core/workers/FilterRunner.ts:26,64-70` |
| Autosave = one IndexedDB slot, JSON payload | `src/core/io/AutosaveManager.ts:5-9,35-38` |
| No OffscreenCanvas / OPFS / WebCodecs / lifecycle listeners | grep over `src/`, `api/` — zero hits each |
| WebGL only via MediaPipe GPU delegate | `src/core/ai/MediaPipeSegmenter.ts:96` |
| Adjustment layers recomputed per composite; no WebGL/tiling/dirty rects; PSD on main thread | `docs/PERFORMANCE.md` |
| Adjustment layers omitted on PSD export; text rasterised; smart objects dropped | `docs/PSD_COMPATIBILITY.md` |
| 9 adjustment-layer types; 6/10 layer styles; no vector masks/liquify/warp | `docs/FEATURE_AUDIT.md` |
| AI docs stale vs code | `docs/AI_FEATURES.md` vs `src/core/ai/*` |

---

## 7. Source log (all fetched 2026-11-07)

| Source | Supports | Tier |
| :--- | :--- | :--- |
| [web.dev — Photoshop's journey to the web](https://web.dev/articles/ps-on-the-web) | WASM/Emscripten port, dynamic multithreading, SIMD figures, OPFS paging, P3 canvas, Workbox 75% init reduction, Lit | B |
| [Adobe — Compare Photoshop web and desktop](https://helpx.adobe.com/photoshop/web/get-set-up/learn-the-basics/compare-photoshop-web-and-desktop-features.html) | Exact web/desktop feature deltas, formats, AI list (page updated 2025-10-28) | B |
| [Adobe — Photoshop online product page](https://www.adobe.com/products/photoshop/online.html) | Generative Fill/Expand, Firefly, 30,000+ fonts, 40 MB / 8,000×8,000 quick-action limits | B |
| [Photopea homepage](https://www.photopea.com/) | Layers/masks/styles/smart objects/adjustment layers, AI cutout + prompt replace, formats, RAW | B |
| [Photopea learn — introduction](https://www.photopea.com/learn/) | Offline use, ICC colour spaces, 8/16/32-bit | B |
| [Photopea learn — storages](https://www.photopea.com/learn/storages) | Google Drive/Dropbox/OneDrive/Peadrive, team sharing permissions | B |
| [Chrome for Developers — Photopea & File Handling API](https://developer.chrome.com/blog/how-photopea-uses-the-file-handling-api) | Installable PWA, production manifest `file_handlers` list (PSD/PSB/AI/XD/Sketch/…), single-developer origin | B |
| [Photopea blog 1.3](https://blog.photopea.com/photopea-1-3.html) | WebGL layer storage, blending/masking on GPU, 850→55 ms benchmark | B |
| [Pixlr E editor](https://pixlr.com/editor) | Layer/mask/selection/adjustment menu inventory, PXZ, AI filters, export | B |
| [Pixlr pricing](https://pixlr.com/pricing/) | $2.49 / $9.99 / $24.99 per month, credits, yearly −20% | B |
| [Canva photo editor](https://www.canva.com/photo-editor/) | Magic Eraser/Edit, BG remover, Magic Media, perspective, real-time collaboration | B |
| [Canva Pro](https://www.canva.com/pro/) | Canva Offline, Magic Layers, 40+ AI tools, tier structure | B |
| [Fotor homepage](https://www.fotor.com/) | AI Replace/Expand, bg removal, object removal, batch, collage | B |
| [Fotor pricing](https://www.fotor.com/pricing/) | Free/Pro/Pro+/Max, 512 MB free cloud, JPG/PNG/PDF vs HD+transparent, "Image to Layer" | B |
| [Polarr](https://www.polarr.com/) | Product line: Polarr, Polarr Pro (Win/Web), Polarr Next (batch RAW in browser), 24FPS | B |
| [Polarr Pro web feature table](https://www.polarr.com/web) | Mask types, "Layers" scope, 12 blend modes, curves/HSL/LUT, free vs Pro split | B |
| [miniPaint README](https://github.com/viliusle/miniPaint) | Features, save formats, MIT, no WebGL/WASM claims | B |
| [canvas-size](https://github.com/jhildenbiddle/canvas-size) | Browsers expose no canvas limits and no failure feedback; per-platform test suite | B |
| [pqina — canvas area limit](https://pqina.nl/blog/canvas-area-exceeds-the-maximum-limit) | iOS Safari 16,777,216 px area cap, exact console message, macOS getImageData InvalidStateError | C |
| [pqina — total canvas memory](https://pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit) | Safari total canvas memory (~384 MB on iOS 15), `getContext` returns null, release workaround | C |
| [web.dev — OPFS](https://web.dev/articles/origin-private-file-system) | OPFS semantics, sync access handles in workers, quota via `estimate()`, `usageDetails.fileSystem` | B |
| [web.dev — storage for the web](https://web.dev/articles/storage-for-the-web) | OPFS-for-files guidance, quotas per browser, eviction, `persist()`, Safari 7-day cap | B |
| [web.dev — Page Lifecycle API](https://developer.chrome.com/articles/page-lifecycle-api) | hidden as last reliable signal, `unload` unreliable, `freeze`/`resume`, `document.wasDiscarded`, close IDB on freeze | B |
| [web.dev — measureUserAgentSpecificMemory](https://web.dev/articles/monitor-total-page-memory-usage) | Whole-page memory measurement, COOP/COEP requirement, Chromium-only | B |
| [Chrome — WebCodecs](https://developer.chrome.com/docs/web-platform/best-practices/webcodecs) | Async off-main-thread codecs, worker usage, `VideoFrame.close()`, `transferControlToOffscreen` | B |
| [MDN — OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) | Transferable canvas, worker rendering, `contextlost`/`contextrestored` | B |
| [MDN — hardwareConcurrency](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/hardwareConcurrency) | Pool sizing, browser may under-report cores | B |

---

## 8. Open items (not verified in this pass)

- **Pixlr / Canva / Fotor / Polarr performance architecture** — no public engineering documentation found; do not assume WebGL, WASM or workers. Worth one follow-up each (engineering blogs, job posts, devtools traces) if performance parity claims are ever made publicly.
- **Prices for Canva, Fotor, Polarr, Photoshop** — rendered client-side by region; capture from a fixed region/currency session before publishing any comparison table.
- **Canva upload formats incl. PSD** — the upload-requirements help page did not render server-side. Verify before claiming Canva cannot open PSD.
- **Pixlr PSD import** — absent from the menu inventory, but import dialogs were not enumerated; unverified.
- **Photopea export format list** — the homepage lists opens, not saves. Enumerate from the Save dialog before claiming a specific export set.
- **Adobe's 40 MB / 8,000×8,000 limits** — these appear in the error strings of the free quick-action widget on the product page; do not attribute them to the full editor without checking the editor's own limits.
- **`docs/AI_FEATURES.md` and `docs/ROADMAP.md` are stale** — both say AI and content-aware fill are unimplemented while `src/core/ai/` ships MediaPipe segmentation, saliency subject selection and an exemplar-diffusion fill. Fix the docs before any external comparison quotes them.

---

## 9. Status after the 2026-11-07 feature wave

| Gap (§4) | Before | Now |
| :--- | :--- | :--- |
| 3. Format and colour breadth | PNG/JPEG/WebP + PSD out, no print output | **TIFF and PDF export added** (300 DPI, Flate-compressed PDF, TIFF decoded with Pillow). Import breadth, ICC and 16-bit are unchanged. |
| 6. Retouch, transform and vector depth | No distribute, no brush dynamics | **Distribute layers** (horizontal/vertical) and **stylus pressure + spacing** for brush and eraser. Liquify, warp, patch and vector masks are still missing. |
| Quality: placeholder commands | "Save Selection" and "Refine Edge" only showed a toast | **Save/load/delete selection** is a real channel model; **Refine Edge** runs smooth + feather. |

Gaps 1 (non-destructive PSD round-trip), 2 (prompt-driven generative edit), 4 (GPU/tiled compositor) and
5 (collaboration/cloud) are unchanged and remain the largest distance to Photopea / Photoshop web.
