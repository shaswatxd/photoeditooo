# Feature Audit — Capability Matrix

Last updated: 2026-11-07 · Full evidence and defect list: [`docs/audit/FEATURE_AUDIT.md`](audit/FEATURE_AUDIT.md),
architecture findings: [`docs/audit/ARCHITECTURE_AUDIT.md`](audit/ARCHITECTURE_AUDIT.md)

Status: ✅ implemented and exercised · 🟡 partial · ⬜ missing · ⛔ intentionally out of scope

## Document and layers

| Capability | Status | Notes |
| :--- | :--- | :--- |
| Layered raster editing (unlimited layers within memory) | ✅ | Canvas 2D per layer |
| Opacity, fill opacity, visibility, locking (all / pixels / position / transparency) | ✅ | — |
| 12 blend modes | ✅ | Plus hue / saturation / colour / luminosity — 16 total, validated on load |
| Groups, nested groups, group visibility | ✅ | Group opacity/blend/mask are now composited through an offscreen buffer |
| Layer masks, clipping masks | ✅ | Vector masks missing |
| Layer styles (shadow, inner shadow, outer glow, stroke, colour overlay, gradient overlay) | 🟡 | 6 of 10 Photoshop effects |
| Adjustment layers | 🟡 | 9 types, recomputed each composite |
| Layer colour labels, rename, duplicate, reorder, merge down, merge visible, flatten | ✅ | — |
| Align layers | ✅ | Single active layer alignment |
| Distribute layers | ✅ | Horizontal / vertical centres across all pixel layers (Edit menu) |
| Layer search/filter | ⬜ | — |

## Selection

| Capability | Status |
| :--- | :--- |
| Rectangular / elliptical marquee, polygon lasso, magic wand | ✅ |
| Add / subtract / intersect modes + modifier keys | ✅ |
| Feather, expand, contract, smooth, border | ✅ |
| Select all, deselect, inverse, colour range | ✅ |
| Save / load selection | ✅ | Named, document-sized mask channel; recall from the selection menu |
| Quick selection, object selection, select subject, refine edge | 🟡 | Quick selection + select subject ✅; "Refine Edge" is a one-click smooth + feather, no docked workspace |
| Selection history (undo/redo of selection geometry) | ⬜ |
| Selection to mask (one click) | ⬜ |

## Painting and retouching

| Capability | Status |
| :--- | :--- |
| Brush, eraser, gradient, paint bucket, shapes, text, pen paths | ✅ |
| Editable vector shape layers (fill, stroke, corner radius) | ✅ | Rect & ellipse; lines/custom shapes still paint pixels; no boolean ops |
| Curved text (circular arc) | ✅ | −100…100 curve value, saved in the project |
| Clone stamp, spot healing, dodge/burn/sponge, blur/sharpen/smudge | ✅ |
| Brush presets, flow, spacing, pressure, custom tips | 🟡 | Stylus/touch pressure drives size + opacity, spacing adjustable; presets, flow and custom tips missing |
| Patch tool, content-aware fill, red-eye, object removal | ⬜ |

## Transform

| Capability | Status |
| :--- | :--- |
| Free transform (scale, rotate, flip), numeric state | ✅ |
| Skew, distort, perspective, warp grid | ⬜ |
| Liquify, puppet warp | ⬜ |

## Filters and colour

| Capability | Status |
| :--- | :--- |
| 12 gallery filters (worker-backed, cancelable) + menu filters (ripple, twirl, halftone, clouds) | ✅ |
| Levels, curves, camera-raw style adjustments, auto contrast, invert, desaturate, sepia, threshold, posterize | ✅ |
| Smart filters | ✅ | Filter Gallery can apply non-destructively; the stack is re-editable with its parameters, toggleable, removable and saved in the project (1.4) |
| Histogram panel | 🟡 |
| Gradient map, colour lookup, channel mixer, selective colour | ⬜ |

## Files and interoperability

| Capability | Status |
| :--- | :--- |
| PNG / JPEG / WebP export with quality | ✅ |
| TIFF export | ✅ | Baseline RGBA, 300 DPI tag, multi-strip; verified by decoding with Pillow |
| PDF export | ✅ | Single page, 300 DPI page size, Flate-compressed image; structure and stream verified |
| PSD import/export with groups, masks, clipping | ✅ |
| PSD adjustment layers | ✅ | 8 of 9 types round-trip as editable Photoshop adjustment layers |
| PSD text layers | ✅ | Imported as editable text; line breaking approximated and reported |
| PSD effects, smart objects | ⛔ (warned) | Smart filters are baked and named in the warning |
| `.photoeditooo` project v1.3 with masks, groups, adjustments, locks, shapes, curved text | ✅ |
| Autosave + crash recovery | ✅ |
| Multi-document workspace, recent projects, Save As, batch export | ⬜ |
| SVG import / export | 🟡 / ✅ | Import rasterises; export keeps shapes/text vector and embeds raster + masks |

## Platform and quality

| Capability | Status |
| :--- | :--- |
| Web Workers for heavy pixel work | ✅ |
| Browser canvas limits (iOS / Android / desktop) | ✅ | Limits detected per platform (iOS 16.7 MP, 4096 px per side), oversized imports warned instead of silently resized |
| WebGL / WebGPU / OffscreenCanvas | ⬜ |
| Undo/redo with memory budget | ✅ |
| Autosave, recovery, unload warning | ✅ |
| Settings panel (workspace, history depth, worker, autosave, proxy) | ✅ |
| Developer credit (ShaswatCrafts) | ✅ | Settings, About, welcome screen, status bar, meta |
| Keyboard shortcuts + command palette | ✅ |
| Responsive layout, touch gestures | 🟡 |
| Accessibility (focus traps, ARIA on dialogs) | 🟡 |
| Privacy: local processing, opt-in proxy, no telemetry | ✅ |
| AI features | ✅ | On-device MediaPipe segmentation (select subject, remove background) and exemplar-diffusion content-aware fill — local, no upload |
