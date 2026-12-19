# PhotoEditooo

In-browser layered photo and raster image editor built with React, TypeScript, Vite, Zustand, and Tailwind CSS. It runs a Canvas 2D compositing engine with non-destructive masks, smart filters, adjustment layers, multi-document tabs, on-device MediaPipe subject segmentation, and PSD import/export.

Live application: https://photoeditooo.vercel.app

![PhotoEditooo editor workspace](docs/screenshots/editor.png)

Additional screenshots: [Welcome screen](docs/screenshots/welcome.png) · [Settings modal](docs/screenshots/modal.png) · [Mobile viewport](docs/screenshots/mobile.png)

## Features

| Area | Supported | Not supported |
| :--- | :--- | :--- |
| Layers and compositing | Raster, text, vector shape, smart object (lossless transforms), adjustment, and nested group layers; 27 blend modes; opacity and fill opacity; layer masks, clipping masks, Alpha channels, and group compositing; 9 layer styles | Vector masks, WebGL/WebGPU compositing |
| Selection | Marquee, polygon lasso, magic wand, quick selection, color range, on-device Select Subject and Remove Background, Select and Mask, saved selections, quick mask | Cloud generative fill |
| Painting and retouching | Brush (pressure dynamics, spacing, .ABR brush import), eraser, clone stamp, spot healing, patch, remove object (on-device texture fill, with an optional AI fill on devices with at least 4 GB memory), dodge/burn/sponge, blur/sharpen/smudge, paint bucket, gradient, liquify, red-eye removal | Puppet warp |
| Filters and color | Web Worker filter gallery (23 filters), non-destructive smart filters, 14 adjustment layer types, levels, curves, color balance, selective color, gradient map, histogram panel | Full sensor demosaicing (RAW/DNG opens embedded preview or TIFF layer) |
| Typography and vector | Editable text layers, curved/warped text, Google Fonts loader, custom font upload, editable rectangle and ellipse shape layers, pen paths with direct anchor & Bezier handle editing, boolean path operations | Editable line and custom shapes |
| Workspace | Multi-document tabs, copy-on-write undo history, actions/macros recorder (with built-in presets and JSON import/export), rulers, guides, snapping, command palette, IndexedDB autosave and crash recovery, responsive mobile layout | Custom dockable panel layouts |

## Supported file formats

| Format | Import | Export |
| :--- | :--- | :--- |
| PNG | Supported | Supported (with alpha) |
| JPEG | Supported | Supported (quality, matte) |
| WebP | Supported | Supported (quality) |
| AVIF | Supported (browser dependent) | Supported (browser dependent, quality) |
| BMP | Supported (browser dependent) | Supported (24-bit BGR / 32-bit BGRA, DPI header) |
| PSD | Supported (layers, groups, masks, clipping, editable text, adjustment layers) | Supported (layers, groups, masks, clipping, editable text, layer effects, adjustment layers) |
| SVG | Supported (rasterized on import) | Supported (vector shapes and text, embedded raster layers) |
| HEIC / HEIF | Supported (first image, decoded on device) | Not supported |
| RAW / DNG (CR2, NEF, ARW, ORF, RW2) | Supported (embedded JPEG preview or TIFF fallback) | Not supported |
| TIFF | Supported (largest page) | Supported (baseline RGBA, 300 DPI) |
| PDF | Supported (one page at a time at 72, 150 or 300 DPI, rendered on device with PDF.js) | Supported (single-page flattened image) |
| `.photoeditooo` | Supported (v1.0 to v1.5) | Supported (v1.5) |

See [docs/PSD_COMPATIBILITY.md](docs/PSD_COMPATIBILITY.md) for PSD round-trip details.

## Quick start

Requires Node.js 20 to 24 and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000 in a Chromium, Firefox, or Safari browser.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Copy MediaPipe WASM assets and start the Vite dev server with the local `/api/proxy` relay |
| `npm test` | Run the Vitest unit test suite |
| `npm run build` | Type-check (`tsc`) and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |

End-to-end smoke scripts live in `tests/e2e/` (for example, `node tests/e2e/proxy-smoke.mjs`). See [docs/TESTING.md](docs/TESTING.md) for details.

## Project structure

```text
api/               Same-origin image relay (/api/proxy) for Open from URL
public/            Static icons, robots/sitemap, and self-hosted MediaPipe models
scripts/           Build and local dev helper scripts
src/
  components/      UI shell, menus, panels, modals, tool dock, viewport
  config/          App metadata (version sourced from package.json)
  core/            Layer, Compositor, HistoryManager, SelectionMask, AI, filters, IO, tools, workers
  hooks/           Keyboard shortcuts and pointer hooks
  store/           Zustand editor, settings, and progress stores
  types/           Shared TypeScript types
  utils/           Canvas limits, fonts, layout, and color utilities
tests/             Vitest unit suite and tests/e2e/ smoke scripts
docs/              Architecture, PSD compatibility, performance, testing, roadmap, changelog
```

## Known limitations

- Active and named selections are saved inside `.photoeditooo` files (format 1.5). Uploaded fonts used by text layers are embedded in project files.
- Compositing is Canvas 2D on the CPU; large documents (8K+) can be slow.
- PSD import does not read layer effects. Neither direction preserves vector masks, smart objects, or ICC color profiles; unsupported items produce warnings.
- Text layers imported from PSD use browser font metrics and line breaking rather than original desktop layout engines; PSD export writes straight text as editable type and warped or curved text as pixels.
- Vector shapes are editable for rectangles and ellipses; lines and custom shapes rasterize on commit.
- Remote URL import via `/api/proxy` is subject to the host's response limits (4.3 MB on Vercel serverless deployments).

## Privacy

- Local files (images, PDFs, PSDs, and `.photoeditooo` projects) are decoded and edited in the browser and are never uploaded.
- Autosave snapshots are stored locally in IndexedDB on your device.
- "Open from URL" requests the image directly first, then falls back to this deployment's same-origin `/api/proxy` endpoint when a host lacks CORS headers. No third-party image proxy is used.
- Selecting a non-system font requests that family from Google Fonts.

See [SECURITY.md](SECURITY.md) for the full security model.

## License

MIT. Developed by ShaswatCrafts. See [LICENSE](LICENSE).
