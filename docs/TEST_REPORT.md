# Test Report

Date: 2026-11-07
Environment: Windows, Node.js 24.x, npm, Vitest 2.1.9, TypeScript 5.9.3, Vite 6.4.5, Chromium (automated
browser pane, production preview build)

## 1. Baseline (before any change)

| Check | Command | Result |
| :--- | :--- | :--- |
| Dependency tree | `npm ls --depth=0` | Clean, lockfile versions installed |
| Type check | `npx tsc --noEmit` | Pass (no output) |
| Unit tests | `npm test` | **207 passed / 37 files**, 0 failed |
| Production build | `npm run build` | Pass (`tsc && vite build`, 960 kB bundle) |

`npm ci` was not executed: dependencies were already installed and matched `package-lock.json` (`npm ls`
reported no missing/invalid packages). Reinstalling would have required a network round trip without changing
the tree. This is recorded here so the baseline is reproducible rather than implied.

Baseline failures: **none**, so every failure below would have been a regression.

## 2. Final state (1.2.0 pass)

| Check | Command | Result |
| :--- | :--- | :--- |
| Type check | `npx tsc --noEmit` | Pass (no output) |
| Unit tests | `npm test` | **258 passed / 44 files**, 0 failed, 0 skipped |
| Production build | `npm run build` | Pass in 5.37 s; worker emitted as `assets/imageFilter.worker-*.js` (13.6 kB) |

No test was deleted, skipped or weakened. One existing test was **updated** to match an intentional behaviour
change (see §4).

## 3. New tests added (39)

| File | Tests | Covers |
| :--- | ---: | :--- |
| `tests/engine/selection_modes_and_morphology.test.ts` | 10 | Euclidean disk dilation (exact pixel count), erosion, lasso topology preservation, analytic clamping, border band, spike removal, add/subtract/intersect accounting, replace mode, empty-draft handling |
| `tests/io/autosave_manager.test.ts` | 8 | snapshot write/read, dirty gating, interval scheduling, size guard, storage failure handling, clear, stop, IndexedDB fallback |
| `tests/io/project_fidelity.test.ts` | 5 | v1.1 schema fields, group/mask/adjustment/lock restore, dangling `groupId` cleanup, malformed mask rejection, text metadata sanitisation |
| `tests/io/image_loader_privacy.test.ts` | 4 | protocol validation, no third-party host is ever contacted, URL stays on direct + own relay, data-URL handling |
| `tests/engine/filter_worker_pipeline.test.ts` | 10 | posterize/solarize/mosaic kernels, unknown filter error, worker request execution, adjustment jobs, fallback runner, input-buffer immutability |
| `tests/io/psd_interoperability.test.ts` | +2 | group structure preservation (rewritten), groups + masks + clipping round-trip, warning generation |
| `tests/store/settings_store.test.ts` | 6 | defaults, undo-depth clamping, interval validation, partial updates, reset, sanitisation of corrupt persisted data |
| `tests/engine/history_capacity.test.ts` | 4 | live undo-depth changes, trimming + index correction, memory release, minimum of one entry |
| `tests/io/autosave_manager.test.ts` | +1 | timer restart when the interval setting changes |
| `tests/engine/filter_worker_pipeline.test.ts` | +1 | worker toggle honoured with synchronous fallback |

## 4. Changed expectations (with justification)

`tests/io/psd_interoperability.test.ts` previously asserted that group hierarchies were **flattened** into
`"Group / Child"` names and that a two-group document imported as exactly two layers. That behaviour was the
defect: it destroyed group structure. The test now asserts the intended behaviour — groups survive as group
layers with `groupId` links, nested to any depth — and the missing `group / mask / clipping` round-trip
coverage was added. The old assertion encoded lossy behaviour; the new one encodes the requirement.

## 5. Manual browser verification (production build)

Served with `npm run preview` and driven through the automated Chromium pane.

| Check | Method | Result |
| :--- | :--- | :--- |
| App boots, welcome screen renders | Navigate to `localhost:4173` | ✅ No error boundary, layout intact |
| New document | `initDocument({ 400×300 })` | ✅ 1 layer, history 1, doc size correct |
| Paint + undo + redo | Fill red, `pushHistory`, `undo`, `redo`, sample pixels | ✅ `[255,0,0,255]` → `[255,255,255,255]` → `[255,0,0,255]` |
| Layer mask compositing (new alpha-cache path) | Add mask, paint black block, `getRenderCanvas()`, sample | ✅ Masked area `[0,0,0,0]`, unmasked area `[255,255,255,255]`, returned canvas ≠ source canvas |
| Filter Gallery + worker | Open gallery, select Solarize, Apply | ✅ Red → black, history entry `Filter Gallery (solarize)`, worker chunk fetched (`assets/imageFilter.worker-*.js`) |
| Selection overlay | Clear selection, screenshot | ✅ Marching ants disappear, canvas repaints correctly |
| Autosave write (IndexedDB) | Paint a rectangle, wait one 20 s autosave tick, read `photoeditooo → autosave → current` | ✅ Snapshot rewritten with the document name and a 3.9 kB project payload |
| Crash recovery | Seed a v1.1 project into IndexedDB, reload, inspect the dialog, recover | ✅ Dialog shows name + timestamp; recovery opens `recovered-session` 320×240 with the `Recovered Layer` layer, closes the dialog, no error |
| Settings panel | Gear button, `Ctrl+,`, section rail, About section | ✅ Opens from both entry points, five sections render, “Developed by ShaswatCrafts” visible in About and in the footer |
| Settings persistence | Toggle rulers, reload the page | ✅ Editor state toggled, `localStorage` updated, value restored after reload |
| Worker preference | Disable the background worker, apply Solarize in the Filter Gallery | ✅ Filter still applied (red → black) through the fallback, history entry created; setting restored afterwards |
| About dialog credit | Open About | ✅ “Developed by ShaswatCrafts”, version `1.3.0`, MIT © 2026 ShaswatCrafts |
| Start screen chrome | Load with no document; then create one; then close it | ✅ No menus, tool options, tool dock, panels, tabs or status bar on the launcher (only the settings gear); all of them appear after Create and disappear again after Close |
| Start screen CTA / claims | Inspect the launcher on a touch layout | ✅ Single open action (“Open From Device”) plus a read-only “Supported files” card; feature chips list the graphics capabilities (layers, shapes & pen paths, typography, PSD) |
| Production UI (440×731 viewport) | Screenshot after edits | ✅ Tool dock, options bar (selection mode picker), tabs, status bar all render |

Performance measurements taken in the same session are recorded in `docs/PERFORMANCE.md` (6 MP mask apply:
95 ms → 1 ms; 12 MP filter: median frame gap 7 ms, worst 71 ms).

## 6. Not verified (stated explicitly)

- **Firefox, Safari, Edge** were not exercised. The code paths used (Canvas 2D `destination-in`, module
  workers, IndexedDB, `createImageBitmap`) are widely supported, but this has not been executed.
- **Real Photoshop-authored PSDs** were not available. Interop tests use files written by `ag-psd` in-process.
  Text/effects/smart-object behaviour against real Adobe files is therefore unverified beyond the documented
  matrix.
- **IndexedDB autosave across a real browser crash** was not reproduced by killing the tab; instead the snapshot was written by the live app and read back after a reload (see §5). The engine path is the same, but a genuine crash was not simulated.
- **Google Fonts loading** after the CSP change was not re-tested in a deployed environment. The loader now
  reports failure instead of caching it, and CSP allows the two hosts; this needs a deploy to confirm.
- **Touch gestures and mobile layouts** were not re-tested beyond the narrow viewport screenshot.
- **Large PSD (50–100 MB)** import was not timed.

## 7. Remaining known failures

None. All 270 tests pass and the build succeeds on this machine.

## 8. 1.3.0 pass — vector shapes, SVG export, curved text

Same date, after the vector/export work. Re-run from a clean working tree with the same toolchain.

| Check | Command | Result |
| :--- | :--- | :--- |
| Type check | `npx tsc --noEmit` | Pass (no output) |
| Unit tests | `npm test` | **270 passed / 45 files**, 0 failed, 0 skipped, 4.7 s |
| Production build | `npm run build` | Pass in 5.72 s; `assets/index-*.js` 1,027.80 kB (gzip 284.18 kB), worker 13.62 kB |

New coverage in `tests/engine/vector_shapes_and_svg.test.ts` (9 tests): shape geometry survives changes and bumps
`contentVersion`; the store creates/updates/commits shape layers with a single `Edit Shape` history entry; negative
drag rectangles normalise; curved-text layout arches both ways and returns nothing for straight text; SVG export emits
`<rect>`/`<ellipse>`/`<text>` with escaping and alignment, embeds raster + masks, warns on adjustment layers, and
pre-clips clipping masks. `tests/io/project_fidelity.test.ts` gained two tests: a shape layer and a curved-text layer
survive save/load, and a shape layer with invalid geometry degrades to a raster layer instead of an empty one.

Browser smoke test (production preview, Chromium pane):

| Check | Method | Result |
| :--- | :--- | :--- |
| Editable shape creation | Shape tool, drag a 538 × 358 box on a 1280 × 720 document | ✅ `Rectangle 1` shape layer, blue fill / blue stroke rendered, `Editable` on by default |
| Shape Properties first | Open Panels → Info with the shape selected | ✅ “Shape Properties” block sits above Document Details, shows fill, stroke, width, radius, position and **Rasterize shape** |
| Live vector edit | Set corner radius to 24 in the Info panel | ✅ Canvas re-renders with rounded corners; project/export state follows |
| SVG export | File → Export as SVG | ✅ `youtube-thumbnail.svg`, 28,185 bytes: one embedded PNG (background) + `<rect x="196" y="167" width="536" height="356" rx="24" ry="24" fill="#3b82f6" stroke="#1d4ed8" stroke-width="2"/>` |
| Curved text control | Type tool → click canvas | ✅ Character & Paragraph Typography dialog opens with the curve slider and live preview |

## 9. Mobile and touch audit (phone-sized viewports)

The production build was loaded in same-origin 360×800, 390×844, 412×915 and 780×360 (landscape) frames in
Chromium, driven with `PointerEvent` sequences carrying `pointerType: 'touch'`. This exercises real layout and the
real touch code path, but it is **not** a physical iOS/Android device and not Safari.

| Check | Method | Result |
| :--- | :--- | :--- |
| No horizontal overflow | welcome + editor at all four sizes | ✅ `documentElement.scrollWidth` equals the viewport width in every case |
| Status bar visible | measure the status strip bottom | ✅ equals the viewport height at 360/390/412/780 widths (dvh shell) |
| Touch drawing | shape tool, one-finger drag at 390 wide | ✅ creates `Rectangle 1` shape layer; history entry `New Shape: Rectangle 1` |
| Pinch zoom | two touch pointers 60 → 140 px apart | ✅ zoom label 29% → 67%, document redraws |
| Filter apply | Filter Gallery → Solarize → Apply at 390 wide | ✅ history shows `Filter Gallery (solarize)`; no error state |
| Undo / redo | Edit menu after the filter apply | ✅ Undo re-enables Redo; Redo restores the state |
| Export from a phone viewport | File → SVG / PSD / project | ✅ `instagram-post.svg` 36,555 B, `instagram-post.psd` 153,918 B, `instagram-post.photoeditooo` 44,575 B |
| Project payload | parse the saved JSON | ✅ `version: 1.3.0`, shape layer keeps `shapeData` (kind/fill/stroke/strokeWidth/cornerRadius) |
| Filter Gallery layout | 360×800 and 780×360 | ✅ dialog 342×736 / 741×331, preview 181 px at 50%, categories + parameters + Apply all inside the viewport |
| Layer Styles from the drawer | Panels → fx at 360 wide | ✅ drawer closes, dialog 338×538, styles stack above parameters, OK visible; landscape 318 px tall with OK visible |
| Typography dialog | Type tool tap at 360 and 780 wide | ✅ 328×614 / 780×331; body scrolls, Apply visible |
| Command palette on touch | top-bar search button, 360 wide | ✅ 336×392, 2,679 px of results scroll inside a 320 px list; `Image Size...` opens its dialog |
| Mobile More menu | 360 wide | ✅ 240×596 scrollable; Image/Layer open inline (17 Image entries), `All Commands` present |
| Landscape menus | 780×360 | ✅ dropdown height capped at 312 px and scrolls; submenus inline below 1024 px |

Issues found and fixed during this audit: Filter Gallery was clipped on phones, Layer Styles opened behind the drawer,
the command palette was unreachable without a keyboard, long menus were not scrollable, submenus flew off-screen,
the shell used `100vh` instead of `dvh`, and four dialogs lacked a max-height on short screens.

Not verified: real iOS Safari and Android Chrome on hardware, safe-area insets on notched devices, on-screen
keyboard resizing, and touch pressure/tilt. Those need a device pass before claiming store-level mobile support.
