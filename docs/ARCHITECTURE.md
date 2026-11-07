# PhotoEditooo — Architecture

Last updated: 2026-11-07

## Runtime overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ App.tsx                                                                      │
│  • open / import (local file, PSD, project, remote URL with consent)          │
│  • export (PNG/JPEG/WebP/PSD/project)                                        │
│  • autosave + crash recovery (IndexedDB)                                     │
│  • global modals, toasts, clipboard, drag & drop                             │
└───────────────┬──────────────────────────────────────────┬──────────────────┘
                │                                          │
        ┌───────▼────────┐                       ┌─────────▼─────────┐
        │ DocumentViewport│  pointer routing     │ Panels / MenuBar  │
        │  CanvasRenderer │◄────────────────────►│ ToolOptionsBar    │
        │  OverlayCanvas  │  store selectors      │ ToolDock / Palette│
        └───────┬────────┘                       └─────────┬─────────┘
                │                                          │
                └───────────────┬──────────────────────────┘
                                ▼
                    ┌───────────────────────┐
                    │ useEditorStore        │
                    │ (Zustand, single doc) │
                    │ document, layers,     │
                    │ history, selection,   │
                    │ tools, UI state       │
                    └───────┬───────────────┘
                            │
     ┌──────────────────────┼───────────────────────────┬────────────────────┐
     ▼                      ▼                           ▼                    ▼
┌─────────┐          ┌──────────────┐            ┌──────────────┐     ┌─────────────┐
│ Layer   │          │ Compositor   │            │ HistoryManager│    │ IO layer    │
│ canvas  │◄─────────┤ blend/clip/  │            │ snapshots +   │    │ ImageLoader │
│ mask    │          │ styles/adj.  │            │ memory budget │    │ Exporter    │
│ styles  │          └──────┬───────┘            └──────────────┘    │ Project     │
└─────────┘                 │                                        │ PSD         │
                            ▼                                        │ Autosave    │
                    ┌───────────────┐                                └──────┬──────┘
                    │ FilterRunner  │                                       │
                    │  └ Worker     │  image jobs (filters, adjustments)     │
                    └───────────────┘                                       ▼
                                                                    IndexedDB (autosave)
```

## Key modules

| Module | Responsibility |
| :--- | :--- |
| `src/store/useEditorStore.ts` | Single source of truth. Document, layers, selection, history facade, tool options, dialogs, viewport camera. Mutating actions push a history snapshot. |
| `src/core/Layer.ts` | Per-layer canvas, position, opacity/fill, blend mode, styles, grayscale mask, clipping flag, text payload (including `curve`), vector shape payload (`shapeData`), adjustment payload. Owns `contentVersion` used to invalidate cached render buffers. |
| `src/core/Compositor.ts` | Bottom-up compositing. Applies clipping masks, masks (via cached alpha canvases), drop shadow/glow/stroke/overlays/inner shadow, and adjustment layers. Also implements merge-down with style bounds. |
| `src/core/HistoryManager.ts` | Snapshot stack with entry count **and** byte budget (192 MB default). Snapshots clone layers including masks; eviction releases canvases. |
| `src/core/SelectionMask.ts` | Rect/ellipse/lasso/raster selection. Supports add/subtract/intersect, analytic expand/contract for primitives, Euclidean distance-transform morphology for irregular selections, separable feather, summed-area smoothing, border. |
| `src/core/filters/*` | Pure pixel kernels (`Convolution`, `Adjustments`). Shared by the main thread and the worker. |
| `src/core/workers/filterJob.ts` | Job definitions + `applyJobToPixels`; runs identically in the worker, the fallback and tests. |
| `src/core/workers/FilterRunner.ts` | Worker client: one lazily created module worker, transferable buffers, cancellation by termination, automatic synchronous fallback. |
| `src/core/io/ProjectSerializer.ts` | Versioned `.photoeditooo` format (v1.3): layer ids, masks, groups, adjustments, locks, fill, clipping, text, curved text, shape geometry, active layer. Validates data URLs, shape payloads and pixel budgets. |
| `src/core/io/AutosaveManager.ts` | Periodic local snapshots with a storage adapter (IndexedDB or memory), size guard, dirty tracking. |
| `src/core/io/PsdHandler.ts` | `ag-psd` import/export that preserves groups, masks and clipping, and reports everything it cannot preserve. |
| `src/core/io/SvgExporter.ts` | Layer stack → SVG: shapes as `<rect>`/`<ellipse>`, text as `<text>`, raster layers embedded as PNG, masks as `<mask>`, clipping pre-clipped, warnings for adjustment layers and curved text. |
| `src/utils/textLayout.ts` | Glyph placement along a circular arc for curved text (used by the canvas renderer; the SVG exporter warns because it cannot match the canvas arc exactly). |
| `src/core/io/ImageLoader.ts` | Local file decoding (ImageBitmap → object URL → data URL) and remote loading with an opt-in third-party proxy. |
| `src/store/useSettingsStore.ts` | Device-local preferences (workspace, history depth, worker, autosave, proxy consent) persisted in `localStorage` and clamped on load. |
| `src/components/modals/SettingsModal.tsx` | Settings UI: workspace, performance, autosave, privacy, about/credits. |
| `src/config/appInfo.ts` | Product identity: name, version, developer credit (`ShaswatCrafts`), license. |

## Render pipeline

1. A tool mutates the target canvas (`layer.ctx` or `layer.maskCtx`) and calls `layer.invalidateRenderCache()`.
2. The viewport bumps the layer array reference in the store.
3. `CanvasRenderer` schedules **at most one** `requestAnimationFrame` paint; the paint reads the latest store
   snapshot, so a burst of pointer events collapses into one composite.
4. `Compositor.compositeLayers` walks layers bottom→top:
   - masked layers use a cached alpha-mask canvas (`destination-in`),
   - clipping layers render into a document-sized buffer and clip against the base layer,
   - adjustment layers apply their kernel to the accumulated document buffer,
   - layer styles draw shadows/strokes/overlays around the layer pixels.
5. `OverlayCanvas` runs its own animation loop for marching ants, handles, guides and brush cursor.

## Heavy work placement

| Work | Where it runs | Fallback |
| :--- | :--- | :--- |
| Filter Gallery apply | Web Worker (`imageFilter.worker.ts`) | synchronous main-thread run |
| Adjustments preview | Web Worker, debounced 60 ms | synchronous main-thread run |
| Compositing | Main thread, rAF-coalesced | — |
| PSD encode/decode | Main thread (`ag-psd`) | — |
| Project serialization | Main thread | — |

## State and persistence

- `useEditorStore` holds one document. Layer objects are mutable; React is notified through array identity.
- History snapshots are independent layer clones; undo/redo swaps the whole layer array.
- `.photoeditooo` files are plain JSON with base64 PNG payloads for pixels and masks.
- Autosave writes the same serialized project into IndexedDB (`photoeditooo` → `autosave` → `current`), and is
  cleared on a successful export. Recovery is offered on the next launch.

## Privacy boundaries

- Local files never leave the browser.
- Remote URL import: direct request to the host, then a direct CORS fetch, then PhotoEditooo's own
  same-origin relay (`/api/proxy`). The relay fetches on the server, trusts the image's magic bytes rather
  than the declared content type, follows a page link to the photo it advertises (`og:image`,
  `twitter:image`, `image_src`, JSON-LD), and retries behind hotlink protection by varying Referer and
  User-Agent. Only if all of that fails, and only after the user confirms, the URL is sent to
  `images.weserv.nl` (which is also asked to transcode to JPEG when the browser cannot decode a format).
- Google Fonts stylesheets/font files are requested only when a non-system font family is selected.
- No analytics, telemetry or third-party scripts.

## Testing

- Vitest (node environment) with a mock canvas in `src/utils/canvasHelper.ts`.
- 50 suites / 326 tests as of this revision, covering compositing, history, selection geometry, filters,
  PSD round-trips, project serialization, autosave, image loader consent, relay byte sniffing and
  page-to-image resolution, and the worker job pipeline.
- Browser smoke tests are manual and documented in `docs/TEST_REPORT.md`.
