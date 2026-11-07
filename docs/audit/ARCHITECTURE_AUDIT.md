# PhotoEditooo — Architecture Audit

Audit date: 2026-11-07 · Baseline commit `70c8cfb`

## 1. Architecture as found

```
src/
  main.tsx / App.tsx         App shell: file open/save, drag & drop, clipboard, modals, autosave, recovery
  store/useEditorStore.ts    Single Zustand store (~2.4k lines): document, layers, history, tools, UI state
  core/
    Layer.ts                 Raster layer: canvas, styles, mask, clipping, text, adjustment payload
    Compositor.ts            Bottom-up compositing: blend modes, clipping, masks, layer styles, adjustments
    HistoryManager.ts        Snapshot stack with entry + memory budgets
    SelectionMask.ts         Rect/ellipse/lasso/raster selection model
    filters/                 Adjustments.ts, Convolution.ts (kernels, mosaic, motion blur, halftone…)
    io/                      ImageLoader, ImageExporter, ProjectSerializer, PsdHandler (+ AutosaveManager)
    tools/                   One class per tool, mutating Layer canvases directly
    workers/                 Image job core, worker entry, FilterRunner client (added in this session)
  components/
    viewport/                DocumentViewport (pointer/tool dispatch), CanvasRenderer, OverlayCanvas, Rulers
    panels/                  Layers, Channels, Paths, History, Colour, Properties
    modals/                  Dialogs (filter gallery, adjustments, levels, curves, layer styles, text…)
    menubar/, toolbar/, palette/, tooldock/
  hooks/useKeyboardShortcuts.ts
  utils/                     canvas helpers, font loader, custom shapes
```

Rendering path before this session:

`pointermove → tool mutates layer.canvas → store.setState({layers:[...]}) → React re-render →
CanvasRenderer effect → Compositor.compositeLayers (synchronously, per event)`.

## 2. Defects found (with evidence)

| # | Severity | Defect | Evidence | Resolution |
| :-- | :--- | :--- | :--- | :--- |
| 1 | P0 (data loss) | Project files dropped layer masks, groups, adjustment layers, fill opacity, locks, clipping and colour labels; layer ids were not serialised, so restoring a group was impossible even if `groupId` had been written | `ProjectSerializer.serialize` only wrote name/size/opacity/blend/x/y/styles/dataUrl | Rewritten schema v1.1; ids persisted; masks/groups/adjustments restored; regression tests added |
| 2 | P0 (privacy) | Remote URL import silently retried through `images.weserv.nl` when a host blocked CORS, while README/SECURITY claimed no data ever leaves the browser | `ImageLoader.loadUrlToLayer` proxy fallback | Proxy is now opt-in with an explicit consent dialog; direct fetch is attempted first; docs corrected |
| 3 | P0 (correctness) | `SelectionMask.expand()` replaced any lasso/magic-wand selection with its bounding **rectangle**; `contract()` had the same flaw | `expand/contract` called `setRect/setEllipse` unconditionally | Shape-preserving morphology (exact Euclidean distance transform) for irregular selections; analytic path kept for rect/ellipse |
| 4 | P0 (performance) | `border()` and `smooth()` were O(area × r²) with nested loops; a 4K document with a 50 px border could lock the tab | `SelectionMask.border/smooth` | Distance-transform border and summed-area-table smooth: O(area) |
| 5 | P0 (performance) | Masked layers performed **two** full-resolution `getImageData` calls plus a JS loop on **every composite**, and composites ran once per pointer event | `Layer.getRenderCanvas`, `CanvasRenderer` effect | Cached alpha-mask canvas + `destination-in` compositing; rAF-coalesced painting |
| 6 | P1 (UX freeze) | Filter Gallery applied kernels to the full layer synchronously on the main thread; no progress, no cancel | `FilterGalleryModal.handleApply` | Worker pipeline with transferables, cancel, progress state and synchronous fallback |
| 7 | P1 (UX freeze) | Adjustments preview recomputed the full-resolution image on every slider change | `AdjustmentsModal` preview effect | Debounced (60 ms) worker job with stale-result guard |
| 8 | P1 (missing feature) | No autosave or crash recovery at all; closing a tab lost unsaved work | No `indexedDB`/`localStorage` usage in `src` | `AutosaveManager` + IndexedDB store + recovery modal + unload warning |
| 9 | P1 (correctness) | Cropping a document cropped pixels but not layer masks, silently misaligning every mask | `CropTool.cropLayers` | Masks are cropped with the same region; render cache invalidated |
| 10 | P1 (correctness) | PSD groups were flattened into name prefixes (`Group / Child`); layer masks and clipping masks were discarded on import and export | `PsdHandler.extractLayersRecursive`, `exportPsd` | Real group tree, masks and clipping preserved both ways; unsupported data raises warnings |
| 11 | P2 (silent failure) | Google Font loading cached failures as successes and CSP blocked `fonts.googleapis.com`, so the advertised font library never loaded in production | `fontLoader.ts`, `vercel.json` | Loader reports failures and allows retry; CSP allowlists the two font hosts |
| 12 | P2 (memory accounting) | History memory estimates ignored masks; evicted entries leaked mask canvases | `HistoryManager` | Estimates and disposal now include masks |
| 13 | P2 (API misuse) | `requestDiscardConfirmation` executed the callback immediately when the document was clean, so it could not be reused as a generic confirmation | `useEditorStore.requestDiscardConfirmation` | Added `alwaysPrompt`, custom labels and tone; reused for the proxy consent dialog |

## 3. Architectural risks that remain

1. **Store monolith.** `useEditorStore.ts` mixes document state, tool state, dialogs and IO. It works, but any
   new document-scoped feature increases coupling. Splitting into `documentSlice`, `toolSlice`, `uiSlice`
   is the sensible next refactor.
2. **Imperative pixels + React state.** Tools mutate canvases and then bump a new array reference. The rAF
   coalescing added here makes this tolerable, but the correct long-term model is a render-version token
   with an explicit subscribe/render loop, not array identity.
3. **Compositing cost.** Every composite walks all layers, rebuilds style strokes (cached), rebuilds masked
   pixel buffers (now cached as alpha masks) and re-applies adjustment layers (uncached). Group opacity and
   group blend require an offscreen pass per group and are still unimplemented.
4. **Single document.** `DocumentTabs` is a UI shell for one document; multi-document work needs a document
   collection and per-document history.
5. **PSD model mismatch.** `ag-psd` supports text, effects, adjustment layers and smart objects; the editor
   model does not, so those remain lossy with warnings rather than silent.
6. **No visual regression tests.** Unit tests cover engine logic; the canvas output is verified manually
   (see `docs/TEST_REPORT.md`). A screenshot-based harness would be the next quality step.

## 4. Boundaries respected

- No existing tool was removed or replaced by a stub.
- No new runtime dependency was added.
- The Canvas 2D engine, layer model, selection model and design system were extended, not rewritten.
- Every new UI control is wired to a real operation (selection modes, recovery, proxy consent, filter cancel).
