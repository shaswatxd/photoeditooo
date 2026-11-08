# PhotoEditooo — Roadmap

Last updated: 2026-11-07

Priority order follows the project brief: reliability → performance → project management → layers/PSD →
selection/brush/transform → retouching/filters → typography/vector → AI → polish.

Legend: ✅ done in this revision · 🟡 partially done · ⬜ not started · ⛔ intentionally out of scope for now

## P0 — Reliability and correctness

| Item | State | Notes |
| :--- | :--- | :--- |
| Project file fidelity (masks, groups, adjustments, ids, shapes, curved text) | ✅ | Schema v1.3, backward compatible |
| Selection expand/contract correctness | ✅ | Shape-preserving morphology |
| Crop keeps masks aligned | ✅ | Verified by unit test |
| Destructive operations in undo/redo | 🟡 | Tools push history at stroke end; Adjustment layers mutate pixels inside the compositor only |
| Zero broken/fake controls in the shipped menus | ✅ | Audited; no new dead controls added |
| Audit documents | ✅ | `docs/audit/*` |

## P1 — Performance and memory

| Item | State | Notes |
| :--- | :--- | :--- |
| Frame-coalesced rendering | ✅ | One composite per animation frame |
| Cached masked-layer buffers | ✅ | Alpha-mask cache keyed on `contentVersion`; per-layer render target reused instead of allocating per frame |
| Web Worker for filters and adjustments | ✅ | Transferables, cancel, fallback |
| Linear-time selection morphology | ✅ | Distance transform + summed-area table |
| Copy-on-write undo history | ✅ | Pixels copied only for layers whose `contentVersion` changed; byte budget counts distinct buffers |
| Platform-aware canvas limits | ✅ | iOS/iPadOS 16.7 MP area cap and 4096 px per side, Android/desktop 67 MP; silent downscale is now reported |
| Reusable composite buffers | ✅ | One clipping buffer per composite, cached inner-shadow and stroke buffers |
| Per-stroke pixel-delta history | ✅ | Painting tools report their footprint; the entry stores the touched rectangle's before/after pixels (Chromium: 60 px stroke on 1600² = 6.7 % of a layer copy). Untracked edits still copy in full |
| Adjustment-layer result cache | ⬜ | Currently recomputed every composite |
| Dirty-region rendering | ⬜ | Full-viewport redraw today |
| WebGL / WebGPU compositor | ⬜ | Canvas 2D only |
| OffscreenCanvas compositing | ⬜ | Only filter maths is off-thread |
| Tiled rendering for 8K+ documents | ⬜ | — |
| PSD parse/encode off the main thread | ⬜ | `ag-psd` runs on the UI thread |

## P2 — Project management and workflow

| Item | State | Notes |
| :--- | :--- | :--- |
| Autosave + crash recovery | ✅ | IndexedDB, 20 s, recovery dialog; incremental per-layer encoding (`contentVersion` cache), async `toBlob`, pixel pre-flight and a visible failure toast |
| Unload warning with unsaved work | ✅ | `beforeunload` |
| Save / Save As / recent projects / thumbnails | 🟡 | Save + export exist; “Save As”, recents and thumbnails do not |
| Multiple open documents / tabs | ⬜ | One document; tabs are a shell |
| Versioned project snapshots (history of saves) | ⬜ | Single autosave slot |
| Batch export / export presets | 🟡 | One-click social presets (IG post/story, YouTube thumbnail, X banner) with fit-and-centre scaling; no multi-size batch queue yet |
| Print output: TIFF + PDF export | ✅ | Baseline RGBA TIFF and single-page PDF at 300 DPI; TIFF decoded with Pillow, PDF stream verified |
| Command palette | ✅ | Existing |
| Workspace preferences / customisable panels | 🟡 | Settings panel stores workspace, history, autosave and worker preferences; panels themselves are fixed |

## P3 — Layers, masks, selections and PSD

| Item | State | Notes |
| :--- | :--- | :--- |
| Groups with nesting | ✅ | Structure + visibility |
| Group opacity / group blend mode | ✅ | Offscreen group buffer per nesting level; opacity, blend mode and group masks are composited (verified in Chromium: 50% group over red → 127,0,128; multiply → exact product) |
| Layer masks + clipping masks | ✅ | Paint, invert, enable, crop, PSD round-trip |
| Vector masks | ⬜ | Paths exist but cannot mask |
| Layer effects: inner glow, bevel/emboss, satin, pattern overlay | ⬜ | Six of ten effects implemented |
| Selection modes + modify (feather/expand/contract/smooth/border) | ✅ | — |
| Quick selection / object selection / select subject | ⬜ | Requires a model; see `docs/AI_FEATURES.md` |
| Refine Edge / Select and Mask workspace | 🟡 | One-click smooth 2px + feather 2px from the selection menu; no docked workspace yet |
| Save / load selection | ✅ | Named document-sized mask channel, recall + delete from the selection menu |
| Selection history (undo/redo of selection geometry) | ⬜ | Selection changes are not part of the snapshot stack, so the modify commands create history entries that only restore layers |
| Selection to mask | 🟡 | Available via layer mask + fill; no one-click command |
| PSD group/mask/clipping round-trip | ✅ | With warnings for lossy constructs |
| PSD adjustment layers (non-destructive) | ✅ | 8 of 9 types written as real Photoshop adjustment layers and read back as editable layers; sepia has no equivalent and is reported |
| PSD text layers | ✅ | Imported as editable text (font, size, colour, weight, tracking, leading); Photoshop's own line breaking is approximated and reported |
| PSD effects / smart objects | ⛔ | Model mismatch; documented and warned. Smart filters are baked and named in the export warning, because Photoshop keeps them inside a smart object this writer cannot create |

## P4 — Brush, transform, retouching

| Item | State | Notes |
| :--- | :--- | :--- |
| Brush flow / spacing / pressure / smoothing | 🟡 | Stylus/touch pressure scales size + opacity, spacing slider added; flow and smoothing missing |
| Brush presets, custom tips, import/export | ⬜ | — |
| Free transform with handles | ✅ | 8 handles + rotate |
| Skew / distort / perspective / warp grid | ⬜ | — |
| Liquify / puppet warp | ⬜ | — |
| Healing, patch, content-aware fill | 🟡 / ⬜ / ✅ | Spot healing + exemplar-diffusion content-aware fill exist; patch tool missing |
| Dodge / burn / sponge / smudge | ✅ | — |
| Red-eye removal | ✅ | Filter → Red Eye Removal, selection-aware, leaves pure-red graphics and skin untouched |

## P5 — Filters and colour

| Item | State | Notes |
| :--- | :--- | :--- |
| Filter gallery with worker + cancel | ✅ | 12 filters |
| Smart filters (non-destructive) | ✅ | Gallery can add a filter to a layer's stack (`sf n` badge), re-edit it with its parameters, toggle or remove it; stack survives the project file (format 1.4) |
| Lens/surface blur, smart sharpen, reduce noise, median, dust & scratches | ⬜ | — |
| Oil paint, watercolour, sketch, cartoon, halftone colour | ⬜ | Halftone (mono) exists |
| Film grain, glow, chromatic aberration, lens distortion | ⬜ | — |
| Histogram panel | 🟡 | Levels/curves embed histograms; no dedicated panel |
| Gradient map, colour lookup, channel mixer, selective colour | ⬜ | — |
| Adjustment layers for all adjustments | 🟡 | Nine types implemented |
| Presets for adjustments/filters | ⬜ | — |

## P6 — Typography and vector

| Item | State | Notes |
| :--- | :--- | :--- |
| Editable text layers | ✅ | Family, size, bold/italic, align, line height |
| Letter spacing, paragraph spacing, vertical alignment | 🟡 | `letterSpacing` exists in the type but has no UI/renderer |
| Curved text (circular arc) | ✅ | `curve` −100…100, per-glyph rotation |
| Text on arbitrary path | ⬜ | Curved text follows a circular arc only |
| Gradient/outline/shadow text | ⬜ | — |
| Custom font upload + validation | ⬜ | Google Fonts only |
| SVG import | 🟡 | Rasterised |
| SVG export | ✅ | Shapes/text stay vector, raster + masks embedded, warnings for adjustments and curved text |
| Editable vector shape layers | ✅ | Rect (corner radius) & ellipse; fill/stroke editable; rasterize action |
| Boolean path operations (union / subtract / intersect) | ⬜ | Needs a real path-geometry engine; not faked |
| Pattern fills / frames / stickers | ⬜ | — |

## P7 — AI (optional, local-first)

| Item | State |
| :--- | :--- |
| Background removal, subject selection, inpainting, upscaling, sky replacement | ⬜ (not implemented; no misleading UI) |
| Generative fill / expand | ⛔ (cloud-only in practice) |

See `docs/AI_FEATURES.md` for the acceptance requirements any future AI work must meet.

## P8 — Polish, accessibility, documentation

| Item | State |
| :--- | :--- |
| Accurate README / SECURITY / compatibility docs | ✅ |
| Audit, architecture, performance, test reports | ✅ |
| Keyboard accessibility and focus handling | 🟡 | Shortcuts exist; dialog focus traps are partial |
| Responsive layouts (desktop/tablet/phone) | ✅ | Verified at 360×800, 390×844, 412×915 and 780×360 (Chromium); dialogs, menus and the palette fit; iOS/Android devices not physically tested |
| Empty states and error feedback | ✅ | Toasts, error boundary, per-dialog errors |
| Visual regression tests | ⬜ |

## Suggested next three increments

1. **Group compositing pass** (offscreen group buffer, group opacity/blend) — closes the largest visual
   fidelity gap introduced by real PSD groups.
2. **Adjustment-layer caching + dirty-rect compositing** — the remaining compositor hot spots.
3. **Selection save/load + refine-edge panel** — high user value, no model dependency.
