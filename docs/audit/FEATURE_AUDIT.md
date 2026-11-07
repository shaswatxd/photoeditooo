# PhotoEditooo — Feature Audit

Audit date: 2026-11-07
Auditor: implementation session (code reading + execution)
Baseline commit: `70c8cfb`

Status legend: **Working** = implemented and exercised end-to-end · **Partial** = core path works but the
feature is narrower than the Photoshop/Photopea equivalent · **Broken** = present in the UI but incorrect ·
**Missing** = no implementation.

## Verification method

1. Read every module under `src/core`, `src/store`, `src/components` and `src/hooks`.
2. Ran the repository's own checks before touching code (`npm test`, `npm run build`) and recorded the
   baseline: **207 tests / 37 files passing**, `tsc` clean, production build clean.
3. Executed the built application in a Chromium browser (production preview build) and drove the store and
   UI directly: created a document, painted pixels, verified undo/redo pixel values, added a layer mask and
   sampled the masked render, applied a Filter Gallery filter (worker chunk confirmed loaded), and inspected
   the rendered canvas.
4. Re-ran all checks after each change set; final state is recorded in `docs/TEST_REPORT.md`.

The presence of a menu item or button was never treated as evidence that the underlying operation works.

## Engine and document

| Feature | Existing implementation | Status | Known limitations | Priority | Recommendation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Layered canvas engine | `Layer` owns an `HTMLCanvasElement`; `Compositor.compositeLayers` paints bottom→top with opacity/blend | Working | Documents are composited on the CPU each frame | P1 | Keep Canvas 2D; add dirty-region rendering later |
| Blend modes | 12 Canvas 2D blend modes (normal, multiply, screen, overlay, darken, lighten, colour dodge/burn, hard/soft light, difference, exclusion) | Working | Hue / Saturation / Color / Luminosity are **not** implemented (Canvas 2D has no native equivalent) | P3 | Implement the four non-separable modes with per-pixel compositing |
| Groups | Real `Layer` groups with `groupId`, nesting, visibility and expanded state | Partial | The compositor skips group nodes and only honours group *visibility*; group opacity and group blend mode are stored but not applied | P3 | Render each group into an offscreen buffer, then composite with group opacity/blend |
| Layer masks | Paintable grayscale mask, enable/disable, invert, PSD import/export, project save | Working (improved) | No vector masks; mask density/feather not exposed | P3 | Add vector masks and mask properties |
| Clipping masks | `clippingMask` flag, `destination-in` against the base layer | Working | Only one base level is tracked (chained clipping resolves to the same base, which is correct) | P4 | Add release/apply semantics |
| Layer styles | Drop shadow, inner shadow, outer glow, stroke, colour overlay, gradient overlay | Partial | Missing inner glow, bevel & emboss, satin, pattern overlay; styles are rasterised by the compositor, not stored as PSD effects | P3 | Add remaining effects and PSD effect mapping |
| Adjustment layers | `type: 'adjustment'` layers applied by the compositor (brightness/contrast, levels, curves, hue/saturation, invert, black & white, sepia, threshold, posterize) | Partial | Full-resolution `getImageData` per adjustment layer per composite; no gradient map / colour lookup / channel mixer / selective colour | P4 | Cache adjustment output per document revision; add the missing adjustment types |
| History | `HistoryManager` snapshots layers with a 25-entry default and a 192 MB budget | Working (improved) | Memory estimate now includes masks; snapshot cloning is still O(pixels) per step | P1 | Add dirty-rect deltas for large documents |
| Project format | `.photoeditooo` JSON, now v1.1 with layer ids, masks, groups, adjustment data, locks, fill opacity, clipping, text metadata and active layer | Working (improved) | No selection/guides/paths persistence yet | P2 | Extend schema with workspace state |
| Autosave / crash recovery | **Was missing** (no IndexedDB usage anywhere) | Working (new) | 20 s interval, single recovery slot; no versioned project history | P2 | Add multiple snapshots and “Save As / recent projects” |
| Multi-document tabs | One document in the store; `DocumentTabs` renders a single tab plus Home | Partial | Opening a file replaces the current document | P2 | Introduce a document collection in the store |
| Guides / rulers / grid / snapping | Guides with snapping, smart guides, rulers, grid toggle | Working | Snap-to-grid toggle is not wired (grid is visual only) | P4 | Wire grid snapping |

## Tools

| Feature | Existing implementation | Status | Known limitations | Priority |
| :--- | :--- | :--- | :--- | :--- |
| Brush | Quadratic interpolation, size/opacity/hardness, mask painting, selection clipping | Partial | No flow, spacing, pressure, smoothing, brush presets or custom tips | P4 |
| Eraser | Alpha erase, size/hardness, mask erase | Partial | No eraser presets | P4 |
| Clone stamp | Alt-set source, aligned offset, selection clipping | Partial | No rotation/scale, no non-aligned mode | P5 |
| Spot healing | Boundary texture sampling, selection clipping | Partial | Spot variant only; no source-point healing brush | P5 |
| Dodge / burn / sponge | Range (shadows/midtones/highlights), exposure, sponge flow | Working | No “protect tones” option | P5 |
| Blur / sharpen / smudge | Local convolution brush, smudge buffer | Partial | No strength falloff profiles | P5 |
| Paint bucket | BFS flood fill, tolerance, selection clip | Working | No contiguous “all layers” sampling | P5 |
| Gradient | Linear/radial/angle/reflected/diamond, dither, blend mode | Working | — | P4 |
| Shapes | Rectangle, ellipse, line, custom vector shapes; fill/stroke | Partial | Shapes rasterise straight into the layer (no editable shape layers) | P6 |
| Text | Editable text layers, font family/size/bold/italic/align/line height | Partial | No letter spacing UI, text-on-path, curved text, gradient/outline text, custom font upload | P6 |
| Pen / paths | Bezier work paths, fill, stroke, path→selection, selection→path | Partial | No anchor editing handles in the viewport | P6 |
| Marquee / lasso / magic wand | Rect/ellipse marquee, polygon lasso, wand with tolerance/contiguous | Working (improved) | No quick selection, object selection, select subject, refine-edge workspace | P3 |
| Selection modes | **Was missing** (new shapes always replaced the old selection) | Working (new) | Modifiers: Shift add, Alt subtract, Shift+Alt intersect; toolbar picker | P3 |
| Modify selection | Border, smooth, expand, contract, feather | Working (improved) | Expand/contract previously collapsed lasso/wand selections into their bounding box | P3 |
| Crop | Destructive crop with aspect presets, rule-of-thirds | Working (improved) | Crop now also crops layer masks (previously misaligned) | P2 |
| Free transform | 8 handles, rotate handle, numeric state, commit/cancel | Partial | No skew, distort, perspective, warp grid, puppet warp | P4 |
| Move / eyedropper / hand / zoom | Implemented | Working | — | — |
| Quick mask | Enter/exit quick mask, paint mask, convert | Partial | Brush-only editing of the quick mask | P3 |

## Filters, adjustments and colour

| Feature | Implementation | Status | Notes |
| :--- | :--- | :--- | :--- |
| Filter Gallery | 12 filters (Gaussian/box/motion blur, sharpen, high pass, noise, mosaic, posterize, find edges, emboss, solarize, vignette) | Working (improved for motion blur + posterize) | Now runs in a Web Worker with cancel and a synchronous fallback |
| Menu filters | Ripple, twirl, halftone, clouds, noise, vignette, motion blur | Working | Applied directly to the active layer, undoable |
| Camera Raw style adjustments | Exposure, contrast, highlights, shadows, brightness, temperature, tint, vibrance, saturation, hue | Working (improved) | Preview is now debounced and computed in the worker |
| Levels / curves | Modal editors with histogram-ish UI | Working | — |
| Auto contrast / invert / desaturate / sepia / threshold / posterize | Menu actions | Working | — |
| Smart filters | None | Missing | Filters remain destructive |
| Missing filter set | Lens blur, surface blur, smart sharpen, oil paint, watercolour, sketch, cartoon, halftone colour, reduce noise, median, dust & scratches, film grain, glow, chromatic aberration, lens distortion | Missing | Listed in the roadmap |
| Histogram panel | Not present as a panel | Partial | Levels/curves show their own histogram |

## Files, PSD and privacy

| Feature | Implementation | Status | Notes |
| :--- | :--- | :--- | :--- |
| PSD import | `ag-psd`, groups preserved as real groups, layer masks and clipping imported | Working (improved) | Text rasterised, adjustment layers flattened, effects ignored — each now produces a warning |
| PSD export | Layer tree with groups, masks, clipping, opacity, blend, visibility | Working (improved) | Adjustment layers omitted with a warning; layer styles are not exported as effects; text layers exported as pixels |
| PNG / JPEG / WebP export | `toBlob` with quality control | Working | JPEG mattes white |
| SVG import | Decoded through the image pipeline | Partial | Rasterised on import, no SVG export |
| Remote URL import | Direct load → same-origin `fetch` → third-party proxy | Working (fixed) | The proxy is now **opt-in with a disclosure dialog**; previously it was used silently |
| Project file security | Schema validation, version gate, layer/pixel caps, data-URL allowlist, blob rejection | Working (improved) | Masks are validated with the same rules |
| Google Fonts | Loaded on demand when a non-system font is chosen | Working (fixed) | Loader previously cached failures as successes; CSP now allowlists `fonts.googleapis.com` / `fonts.gstatic.com` |

## Product and workspace

| Feature | Implementation | Status | Notes | Priority |
| :--- | :--- | :--- | :--- | :--- |
| Settings panel | Persisted Zustand store + modal with five sections | Working (new) | Workspace, performance, autosave, privacy, about; values sanitised on load | P2 |
| Developer credit | “Developed by ShaswatCrafts” in Settings, About, welcome footer, status bar, meta author | Working (new) | Centralised in `src/config/appInfo.ts` | — |
| Autosave / crash recovery | IndexedDB snapshots + recovery dialog | Working (1.1) | Interval and enable/disable are now configurable | P2 |

## Missing product areas (no fake implementations were added)

- AI features of any kind (background removal, subject selection, inpainting, upscaling, generative fill).
- Content-aware fill / patch tool / object removal.
- Brush preset manager and custom brush import/export.
- Smart objects, vector masks, text-on-path.
- WebGL/WebGPU compositor, OffscreenCanvas, tiled rendering.
- Multi-document workspace, recent projects, “Save As”, batch export.
- Command palette exists; panel customisation/workspace presets do not.

These are tracked with priorities in `docs/ROADMAP.md`; nothing in the UI claims they exist.
