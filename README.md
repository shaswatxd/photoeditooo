# PhotoEditooo 🎨

> Client-side, layer-based photo and graphic editing workstation for the browser.

[![Tests](https://img.shields.io/badge/tests-270%20passing-brightgreen.svg)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6.svg)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live application:** [https://photoeditooo.vercel.app](https://photoeditooo.vercel.app)

PhotoEditooo is a Photoshop/Photopea-inspired editor that runs entirely in the browser. It composites real
pixels, keeps an undo history, reads and writes layered PSD files, and never uploads your images.

---

## What's new in 1.3

- **Editable vector shape layers** — the rectangle and ellipse tools create real `shape` layers when *Editable* is on
  (the default). Fill, stroke, stroke width, corner radius and position stay editable in the Info panel and re-render
  from the vector definition; **Rasterize shape** converts to pixels on demand.
- **Real SVG export** — `File → Export → SVG` writes shapes as `<rect>`/`<ellipse>` and text as `<text>`, embeds raster
  layers and layer masks, pre-clips clipping masks, preserves groups, opacity and blend modes, and returns warnings for
  anything SVG cannot express (adjustment layers, curved text).
- **Curved text** — a curve slider in the text editor arcs a text layer from −100 to 100 with per-glyph rotation; the
  value is saved with the project.
- **Phone and tablet support** — the Filter Gallery, Layer Styles, Color Range, Curves, Levels and typography dialogs
  now fit phone screens (portrait and landscape), menus scroll and expand inline, and the command palette is reachable
  from a top-bar button, so every command is available without a keyboard.

## What's new in 1.2

- **Settings panel** (`Ctrl+,` or the gear in the top bar) with real, working preferences: workspace toggles, undo depth,
  background-worker switch, autosave interval, and third-party proxy consent.
- **Clean start screen** — menus, tool options, tool dock, panels, tabs and the status bar stay hidden until a
  document exists, so the launcher shows only New / Open / Sample / Presets and a Settings gear.
- **Developer credit**: “Developed by ShaswatCrafts” in Settings → About & Credits, the About dialog, the welcome screen,
  the status bar and the page metadata.

## What's new in 1.1

- **Selection modes** — add (`Shift`), subtract (`Alt`) and intersect (`Shift+Alt`) for marquee, lasso and magic wand.
- **Autosave and crash recovery** — the document is snapshotted into IndexedDB while dirty, with a recovery dialog.
- **Filters and adjustments run in a Web Worker** — full-resolution pixel work no longer blocks the UI, with cancel
  and a synchronous fallback.
- **Project fidelity fix** — masks, groups, adjustment layers, locks, clipping and layer ids now survive save/reload.
- **PSD groups, masks and clipping are preserved** on import and export, with explicit warnings for text, effects
  and adjustment layers.
- **Remote URL import privacy fix** — the CORS proxy is now opt-in with a disclosure dialog.
- **Rendering performance** — one composite per animation frame, and masked layers composite via cached alpha masks
  (95 ms → 1 ms per masked layer on a 6 MP document; see [docs/PERFORMANCE.md](docs/PERFORMANCE.md)).

Full list: [docs/CHANGELOG.md](docs/CHANGELOG.md).

---

## Features

### Layered raster engine

- Independent canvas buffer per layer, sub-pixel positioning, arbitrary canvas sizes.
- 12 blend modes: Normal, Multiply, Screen, Overlay, Darken, Lighten, Colour Dodge, Colour Burn, Hard Light,
  Soft Light, Difference, Exclusion. (Hue/Saturation/Colour/Luminosity are not available in Canvas 2D and are
  not offered.)
- Opacity, fill opacity, visibility, four lock modes, colour labels, rename, duplicate, reorder, merge down,
  merge visible, flatten, align.
- **Groups** with nesting and group visibility (group opacity/blend are stored but not yet composited — see
  [known limitations](#known-limitations)).
- **Layer masks** (paint black/white/grey, invert, enable/disable, crop-safe, PSD round-trip) and **clipping masks**.
- **Layer styles**: drop shadow, inner shadow, outer glow, stroke, colour overlay, gradient overlay.
- **Adjustment layers**: brightness/contrast, levels, curves, hue/saturation, invert, black & white, sepia,
  threshold, posterize.

### Selection

Rectangular/elliptical marquee, polygon lasso, magic wand (tolerance, contiguous/non-contiguous) with
add/subtract/intersect modes. Select all, deselect, inverse, colour range, feather, expand, contract, smooth,
border, transform selection, selection ↔ work path, quick-mask painting.

### Painting and retouching

Brush (size/hardness/opacity, quadratic stroke interpolation), eraser, clone stamp (Alt-set source), spot
healing, dodge/burn/sponge (shadow/midtone/highlight ranges), blur/sharpen/smudge, paint bucket (tolerance,
flood fill), gradients (linear/radial/angle/reflected/diamond, dither, blend mode), editable vector shapes
(rectangle with corner radius, ellipse — fill, stroke and stroke width), line and custom shapes, editable text
layers including curved text, pen paths with fill/stroke.

### Filters and colour

Filter Gallery with 12 worker-backed filters: Gaussian blur, box blur, motion blur, sharpen, high pass, add
noise, mosaic, posterize, find edges, emboss, solarize, vignette. Menu filters add ripple, twirl, colour
halftone, clouds. Adjustments include a Camera-Raw style panel (exposure, contrast, highlights, shadows,
brightness, temperature, tint, vibrance, saturation, hue), levels, curves, auto contrast, invert, desaturate,
sepia, threshold and posterize.

### Files

| Format | Import | Export |
| :--- | :--- | :--- |
| PNG | ✅ | ✅ (transparent) |
| JPEG | ✅ | ✅ (quality, white matte) |
| WebP | ✅ | ✅ (quality) |
| PSD | ✅ layers, groups, masks, clipping | ✅ layers, groups, masks, clipping |
| `.photoeditooo` project | ✅ v1.0 – v1.3 | ✅ |
| SVG | ✅ rasterised | ✅ vector shapes & text, raster layers embedded |

PSD text layers, layer effects and adjustment layers are **not** round-tripped; they are reported with warnings
instead of being dropped silently. Details: [docs/PSD_COMPATIBILITY.md](docs/PSD_COMPATIBILITY.md).

### Workspace

Rulers, guides, smart guides, snapping, grid, zoom/fit/actual-pixels, pan, fullscreen, command palette,
context menus, tooltips, document tab bar, responsive layout with collapsible panels, touch pinch-zoom and
two-finger pan, slide-out panels on phones, and a top-bar command-palette button for touch devices.

### Settings

Open with the gear in the top bar or `Ctrl+,`. Preferences are stored on this device:

| Section | Settings |
| :--- | :--- |
| General | Rulers, pixel grid, snap to guides, reset workspace, fit on screen |
| Performance | Background worker for filters (with automatic main-thread fallback), undo history steps (5–100) |
| Autosave | Enable/disable, interval (10/20/30/60 s), last snapshot time, delete autosave data |
| Privacy & Data | Third-party image proxy consent (off by default), delete snapshot, reset all settings |
| About & Credits | Version, license, feature list, **Developed by ShaswatCrafts** |

---

## Keyboard shortcuts

### Tools

| Key | Tool | Key | Tool |
| :--- | :--- | :--- | :--- |
| `V` | Move | `M` | Rectangular marquee |
| `L` | Lasso | `W` | Magic wand |
| `C` | Crop | `I` | Eyedropper |
| `J` | Spot healing | `B` | Brush |
| `S` | Clone stamp | `E` | Eraser |
| `O` | Dodge → Burn → Sponge | `R` | Blur → Sharpen → Smudge |
| `G` | Gradient → Paint bucket | `P` | Pen |
| `T` | Type | `U` | Shapes (cycle) |
| `H` | Hand | `Z` | Zoom |
| `Q` | Quick mask | `X` / `D` | Swap / reset colours |

### Editing

| Shortcut | Action | Shortcut | Action |
| :--- | :--- | :--- | :--- |
| `Ctrl+Z` | Undo | `Ctrl+Shift+Z` / `Ctrl+Y` | Redo |
| `Ctrl+J` | Duplicate layer | `Ctrl+Shift+J` | Layer via cut |
| `Ctrl+E` | Merge down | `Ctrl+Shift+E` | Merge visible |
| `Ctrl+G` | Group layers | `Ctrl+Alt+G` | Clipping mask |
| `Ctrl+T` | Free transform | `Enter` / `Esc` | Commit / cancel transform |
| `Ctrl+Shift+C` | Copy merged | `Ctrl+Shift+V` | Paste in place |
| `Ctrl+D` | Deselect | `Ctrl+Shift+I` | Invert selection |
| `Ctrl+L` / `Ctrl+M` | Levels / Curves | `Shift+F5` | Fill |
| `Alt+Delete` | Fill with foreground | `Ctrl+Delete` | Fill with background |
| `Delete` | Clear selection / layer | `Ctrl+Alt+F` | Filter Gallery |
| `[` / `]` | Brush size | `Ctrl+[` / `Ctrl+]` | Send backward / bring forward |
| `Ctrl+R` | Rulers | `F7` | Toggle panels |
| `Ctrl+0` | Fit on screen | `Ctrl+=` / `Ctrl+-` | Zoom in / out |
| `Ctrl+N` | New document | `Ctrl+W` | Close document |
| `Ctrl+Alt+I` | Image size | `Alt+H` | Start screen |
| `Ctrl+,` | Settings | `F1` | Shortcut reference |
| `F7` | Toggle panels | `Ctrl+2/3/4/5` | RGB / R / G / B channel |

---

## Privacy and security

- **Local by default.** Files you open are decoded in the browser. Nothing is uploaded, and there is no
  account, analytics, telemetry or third-party script.
- **Remote URL import**: the browser requests the image directly from its host, then tries a direct CORS
  `fetch`. If the host blocks both, PhotoEditooo asks for permission before sending the URL to the third-party
  proxy `images.weserv.nl`. You can also pre-approve this in Settings → Privacy & Data (off by default);
  declining leaves the document untouched.
- **Autosave stays on your device** (IndexedDB). It holds the current document so a crash or closed tab can be
  recovered locally.
- **Fonts**: choosing a non-system font fetches that font family from Google Fonts. System fonts and
  already-loaded fonts make no request.
- **CSP** restricts scripts to same-origin, blocks framing, and allowlists only the font hosts plus
  `https:` image sources.
- Exporting a file is the only way your work leaves the machine, and you choose the destination.

See [SECURITY.md](SECURITY.md) for the full model and reporting process.

---

## Getting started

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev       # http://localhost:3000
npm test          # Vitest unit suite
npm run build     # tsc + production bundle in dist/
npm run preview   # serve the production build
```

The app is a static bundle; `dist/` can be hosted anywhere. `vercel.json` contains security headers and a SPA
rewrite for Vercel, and `vite.config.ts` sets `base: './'` so subdirectory hosting works.

---

## Browser compatibility

| Browser | Status |
| :--- | :--- |
| Chrome / Edge (Chromium 110+) | Primary target; verified in this revision |
| Firefox (115+) | Expected to work (Canvas 2D, module workers, IndexedDB); not re-verified here |
| Safari (16.4+) | Expected to work; not verified |
| Mobile Safari / Chrome Android | Layout and pinch-zoom supported; not re-verified beyond a 440 px viewport |

Features degrade, they do not disappear: if `Worker` is unavailable, filters run on the main thread; if
IndexedDB is unavailable, autosave falls back to memory for the session.

---

## Known limitations

- Group opacity and group blend modes are stored and exported but **not applied** by the compositor.
- Adjustment layers are recomputed on every composite (no cache) and cannot be represented in PSD export.
- Filters are destructive; there are no smart filters.
- Text layers are rasterised on PSD import/export, and the following typography features are absent:
  letter-spacing UI, text on an arbitrary path (curved text follows a circular arc only), gradient/outline text,
  custom font upload.
- Vector shapes cover rectangles (with corner radius) and ellipses; lines and custom shapes still paint pixels, and
  boolean path operations are not implemented.
- Transform supports scale/rotate/flip only — no skew, distort, perspective or warp.
- SVG export writes the layer stack: shape and straight text layers stay vector, while adjustment layers and curved
  text are embedded as images and reported in the warning list. Work paths are not written to the file.
- No AI features are shipped: no background removal, subject selection, inpainting or generative fill.
- One document at a time; the tab bar is a shell for the current document.
- Selections are session-only: they are not saved with the project and are not part of the undo stack.
- PSD colour profiles and layer colour labels are not preserved.
- Composite rendering is CPU Canvas 2D; very large documents (8K) at high zoom are outside the comfortable range.

The full, itemised matrix lives in [docs/FEATURE_AUDIT.md](docs/FEATURE_AUDIT.md) and
[docs/ROADMAP.md](docs/ROADMAP.md).

---

## Architecture

```
React 18 + TypeScript + Vite + Zustand + Tailwind
  core/Layer.ts        per-layer canvas, mask, styles, text, adjustment payload
  core/Compositor.ts   bottom-up compositing (blend, clipping, masks, styles, adjustments)
  core/SelectionMask   rect/ellipse/lasso/raster selection + morphology
  core/HistoryManager  snapshot stack with entry + memory budgets
  core/filters         pure pixel kernels (shared main thread / worker)
  core/workers         image job core, worker entry, FilterRunner client
  core/io              ImageLoader, ImageExporter, ProjectSerializer, PsdHandler, AutosaveManager
  store               single Zustand store (document, layers, history, tools, UI)
```

Rendering is frame-coalesced; masked layers use cached alpha masks; heavy pixel work is offloaded to a worker.
Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full picture and
[docs/PERFORMANCE.md](docs/PERFORMANCE.md) for measurements.

## Documentation

| Document | Contents |
| :--- | :--- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Module map, render pipeline, state and persistence |
| [docs/FEATURE_AUDIT.md](docs/FEATURE_AUDIT.md) | Capability matrix with honest statuses |
| [docs/audit/FEATURE_AUDIT.md](docs/audit/FEATURE_AUDIT.md) | Detailed audit with limitations per feature |
| [docs/audit/ARCHITECTURE_AUDIT.md](docs/audit/ARCHITECTURE_AUDIT.md) | Defects found and architectural risks |
| [docs/PSD_COMPATIBILITY.md](docs/PSD_COMPATIBILITY.md) | What survives a PSD round-trip |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | Optimisations and measured numbers |
| [docs/AI_FEATURES.md](docs/AI_FEATURES.md) | AI status and the rules for adding it |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | Baseline, final results, what was and was not verified |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Prioritised remaining work |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Release history |

## Testing

```bash
npm test          # 270 tests / 45 suites
npx tsc --noEmit  # strict type check
npm run build     # production bundle
```

The suite covers compositing, blend modes, selection geometry, history budgets, filters, PSD round-trips,
project serialization, autosave, image-loader consent and the worker job pipeline. Canvas output is verified
manually in a browser because the test environment uses a headless canvas mock; see
[docs/TEST_REPORT.md](docs/TEST_REPORT.md) for exactly what was and was not executed.

## Credits

**Developed by ShaswatCrafts.**

PhotoEditooo is designed and built by ShaswatCrafts. The credit is shown in Settings → **About & Credits**,
the About dialog, the welcome screen and the status bar.

## License

MIT — see [LICENSE](LICENSE). © 2026 ShaswatCrafts.
