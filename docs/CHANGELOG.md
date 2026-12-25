# Changelog

All notable changes to PhotoEditooo. The project follows a semantic-ish scheme: major for incompatible
project-format changes, minor for feature sets, patch for fixes.

## [Unreleased]

### Changed

- **More inviting phone layout:** the start screen opens with a large before and after photo, six picture tiles (Remove background, Remove object, Try looks, Light & color, Blur background, Add text) that open a photo straight on that tool, and an Open a photo button that stays within reach of the thumb. In the editor, Effects shows every look on your own photo, the open section is marked with a pill, and buttons and sheets have round corners. A photo shown whole stays whole when a toolbar gets taller. Larger screens look the same as before.
- **New layout on phones:** one row at the top (Home, Undo, Redo, Compare, menu, Save) and five named sections at the bottom (Adjust, Effects, AI, Add, Draw) next to Layers. Each shows only its own actions, and a tool's settings appear only while it is in use. Photo actions pick the photo by themselves when a text is selected. All other commands are in the ⋮ menu.
- **New look across the whole app:** neutral grays and white instead of blue, square boxes, one DIN typeface, joined rows of choices with the chosen one filled, sliders filled up to their handle, and plain larger titles in dialogs. Dialogs, menus and panels open with a short fade and no longer slide or bounce. The area around the photo is neutral gray, so it does not change how colors look.
- **Logo and app icons** are white on black, and the picture shown with shared links matches the new look.
- **Start screen:** a sample photo can be compared before and after editing, files can be dropped anywhere on the page, templates are shown in their own shape and by kind, cards are two in a row on phones, the tool guides are sorted into groups and open in a new tab, and credits and licences are in the footer. A template says it is opening. Card pictures are drawn one at a time, so a click or a scroll is answered in between.

### Added

- **My looks:** save the settings of Light & color under a name and use them on any photo. They come first in Effects on phones, and are in the Presets tab of Adjustments and in Actions. Saving looks needs a free account, which keeps them on every device.
- **Phone start screen:** Open from URL, Browse stock photos and Install app are buttons under the heading instead of links at the bottom.
- **Faster Blur background, Lens blur and Depth blur:** the blurring itself takes about a seventh of the time, with the same result.
- **AI tools can be cancelled** from the progress bar; the photo stays as it was.
- **Signing in with Google carries on:** the open photo comes back by itself and the tool that asked for the sign-in starts.
- **Faster first AI use:** on computers with a normal connection, the AI engine is made ready once a signed-in user opens a photo.
- **AI no longer gets stuck:** the first use of an AI tool now shows its engine downloading. A download that stops, or an engine that never answers, ends with a message instead of showing progress forever.
- **Free account for AI and professional files:** AI tools, saving PSD, PDF, TIFF and SVG files, and sizes above the original ask for a sign-in, then carry on with what was asked. Other editing, saving pictures at their own size, and saving a project file stay open to everyone. The open photo is saved on the device before going to Google.
- **Save to cloud** is in the Save window, and cloud projects are on the start screen.
- **Crop by corners and edges:** drag a corner or any part of an edge, move the box from its middle, or draw a new one. The size is shown while dragging, there are more ratios (Original, 4:5, 2:3, 3:4, 9:16, 3:2), and Esc cancels. The box now stays inside the picture; use Canvas size to make the picture larger.
- **Selections can be moved:** with a marquee or the lasso, drag from inside the selection, or press the arrow keys (Shift moves 10 px). A click without a drag clears the selection.
- **Panels on phones** open as a sheet below the photo instead of covering it, so layer changes can be seen as they are made. All panels are in one row of tabs.
- **Clone stamp works on touch:** press Set source, then tap the spot to copy. The brush shows what it will copy, and a cross marks where from.
- **Eraser has opacity and hardness.** Brush sizes go up to 500 px on every painting tool, with a field for an exact number, and a size change is shown on the photo.
- **Shift+click** draws a straight line from the end of the last stroke with the brush, eraser, clone stamp and healing brush.
- **More button for the brush:** Flow, Smooth, Spacing, Texture, Tip and Symmetry are now available on phones too, and the photo no longer jumps when the brush is picked.
- **Gaussian blur has a radius,** from 0.5 to 100 px, and no longer leaves dark edges next to transparent areas. Filters already saved in projects look the same as before.
- **Dialogs on phones are bottom sheets:** they open within reach of the thumb and close when their header is pulled down. Buttons, sliders and fields in dialogs are larger on touch screens.
- **Dialogs animate when they close,** unless reduced motion is on.

- **Actions record filters and color edits:** the Filter menu, Filter gallery, Adjustments, Levels, Curves, Color grading, and one-click edits such as Invert and Auto enhance. Playing the action repeats them on the selected layer. Brush strokes, crops, Looks and .cube files are still not recorded.

### Performance

- **Quick selection on large photos:** on a 12 MP photo, dragging is about twice as fast and finishing a stroke about four times as fast. It picks the same pixels as before, and every pixel selection uses less memory.
- **Lighter start screen:** its cards now load small copies of their photos, about 0.6 MB instead of 4.8 MB. The full photo is loaded when a project is opened. The tool options and side panel are loaded ahead, so on a slow connection they no longer appear long after the photo. Opening a sample or template pauses the card photos still loading, and on a first visit the offline copy starts 10 seconds later.
- **Depth blur and Select sky on the graphics chip:** on computers with WebGPU, measuring depth takes about 0.5 s instead of 5–6 s once the model is loaded, and sky edges are more accurate. The first use downloads a 50 MB model instead of 27 MB. Phones, slow or data-saver connections and computers without WebGPU keep the CPU version, which also takes over if the GPU fails.

### Fixed

- **The last letter of the Bloom sample's title is no longer cut off** on Android and other devices without the Georgia font. Text in samples and templates gets smaller when the font on the device is too wide for it.
- **Safari:** leaving the page while it is still loading no longer reloads it instead.
- **Number fields in Safari:** clicking or tapping into a field did not select its number, so typing 45 into 100 gave 10450. Typing now replaces the number, as in other browsers.
- **Quick selection** only picked matching colors under the brush. It now grows out to the edges of the object, looks at the whole picture instead of the active layer, shows the brush, and has a Tolerance setting. A cancelled stroke no longer changes the selection.
- **Number fields** across the editor turned 45 into 045, or into 645 or 6445 in the text size of the Info panel and in Batch, when cleared first. A minus sign could not be typed, so an angle of -15° became 15°. Fields can now be cleared, take negative numbers, and apply their limits when left.
- **Layer opacity and fill:** clearing the field to type a new number hid the layer and left a number like 040. The field now stays empty until a number is typed, and leaving it unchanged no longer adds a History step.
- **Recovery:** closing the "Recover unsaved session" dialog, or tapping outside it, deleted the saved session. Only "Discard snapshot" deletes it now.
- **Start screen:** when a file the editor loads ahead failed to download, the page reloaded by itself. It is now asked for again quietly.
- **Selection tools** refused to work on locked layers, although selecting changes nothing.
- **Keyboard shortcuts** stopped working after choosing Layers, Channels or Paths in the Window menu.
- **Phones:** the delete layer button was cut off at the edge of the screen, and the buttons in the top bar were too small for a finger.
- **Brush, clone stamp and history brush opacity:** a stroke at 50% built up to solid paint wherever it crossed itself. It now stays at 50%.
- **Clone stamp** copied its own fresh paint in a trail, softened fine detail, and lost its alignment after a pinch zoom.
- **Healing brush** left gaps in fast strokes, ignored the selection, and showed nothing while painting.
- **Fast strokes** follow the pointer more closely.
- **Eraser** erased layers whose transparency is locked.
- **Dialogs on phones:** controls were cut off or overlapping in Edit text, Add texture, Select and mask, and Resize for social media.
- **Filter gallery preview** showed blurs much stronger than the applied result.
- **Screen readers:** sliders and fields that had no name in dialogs now have one.
- **Checkboxes** in several dialogs touched their labels.
- **Typing in dialogs stopped after one character:** in Image size, Watermark and other dialogs, focus jumped to the Close button after each change, so typing 640 as a width left 6.
- **Open from URL:** Escape closes the dialog after a link fails to load, and the cursor returns to the address field.
- **Actions:** recording now says which edits it can record, instead of ending with nothing saved and no reason.
- **Black & White, Sepia and Threshold adjustment layers:** Black & White left the photo in color, and the other two worked on red, green and blue separately, which gave wrong colors. Projects that use these layers will look different.
- **Built-in actions:** the Warm Vintage vignette and color balance and the Crisp B&W sharpening had no effect, and the Soft Dream Glow blur was far weaker than its 12 px label.
- **Invert, Black and white, Gaussian blur and Sharpen** from the command palette, and the Ctrl+I and Ctrl+Shift+U shortcuts, changed the whole layer even when part of it was selected.
- **Layers panel:** the % sign after Opacity was cut off at the edge of the window.
- **Editor vanished on slow connections:** while parts of the editor were still downloading, everything but the status bar disappeared and the bar jumped to the top of the window. The start-up screen now says "Loading editor…", and opening a photo keeps the editor on screen while the options bar and side panel load.

### Photos

- Start-screen templates are built from real CC0 photos.
- The built-in stock library is now 30 CC0 or public-domain photographs, three per category, replacing the generated gradient art. Sources are in `public/stock/CREDITS.md`.
- The stock photo list loads the next page by itself as you scroll.

### PSD export

- Text layers export as editable Photoshop text; warped and curved text stays pixels, with a warning.
- Layer styles export as live Photoshop layer effects.
- Fixed: smart filters were reported as baked into the PSD but the unfiltered pixels were written.

### Added (since the previous unreleased batch)

- **Pro Preferences & UI/UX polish:** Redesigned Settings (`SettingsModal`) into a clean Preferences dialog with live cross-section search, grouped cards with icon badges, segmented interval pills (`10s`–`60s`), a live History memory budget meter, privacy guarantees grid, and `EscapeToCancel`. Added smooth entrance animations (`modal-enter`, `backdrop-enter`, `sheet-enter` with `prefers-reduced-motion` support) and refined range slider styling across modals and panels.
- **Looks presets:** Added 12 curated color/tonal presets (`Vivid`, `B&W`, `Noir`, `Sepia`, `Warm`, `Cool`, `Fade`, `Matte`, `Vintage`, `Cinematic`, `High Contrast`, `Soft`) built on `Adjustments` with 0–100% intensity blending (`src/core/filters/looks.ts`), accessible via `Image > Adjustments > Looks Presets...` and the Command Palette with live thumbnail previews (`LooksModal`).
- **Mobile bottom toolbar:** Below `768px`, a fixed-slot bottom bar (`MobileBottomToolbar`) replaces the left tool dock with 44px+ tap targets for Move, Brush, Eraser, Marquee, Crop, Text, Undo, Redo, Layers, and a "More" bottom sheet sharing the full tool list, color swatches, and Quick Mask toggle.
- **Multi-layer selection:** Ctrl/Cmd+click toggles layers, Shift+click selects a contiguous range, and touch long-press toggles a layer into the selection (`LayersPanel`). Bulk Delete, Duplicate, Show/Hide, Merge Selected (keeping the bottom-most selected layer's position), Group, and Move-tool translate each record one undoable history step.

### Fixed (since the previous unreleased batch)

- **Android local browser file picker:** Removed custom unknown extensions (`.photoeditooo`, `.psd`) from `accept` on mobile/touch and placed a direct transparent `<input type="file">` overlay inside the WelcomeScreen "Open From Device" button so Android OEM/local browsers and WebViews open the native file chooser directly on tap.
- **Android modal tap responsiveness, file picker & menu touch race:** Preloaded WelcomeScreen lazy modals (`ElementsModal`, `StockPhotosModal`, `OpenUrlModal`) on idle and `pointerdown`, added a loading fallback overlay while modal chunks load, enlarged WelcomeScreen buttons to 44px+ tap targets, switched the WelcomeScreen file picker to a native `<label htmlFor>` + `sr-only` `<input type="file">` so Android/WebViews reliably open the device picker, and guarded `MenuDropdown` hover handlers to mouse pointers so Android touch taps never double-toggle menus or submenus.

- **Curves changed the image when untouched:** the curve between control points used cosine easing, so even the default diagonal was an S-curve. OK in an untouched Curves dialog raised contrast across the layer. Curves now use monotone cubic (Fritsch–Carlson) interpolation. A straight line stays straight, and curves with more points never overshoot between them. Existing Curves adjustment layers now render as their points describe, which is slightly less contrasty than before.
- **Selections are undo steps:** Rectangular and Elliptical Marquee, Lasso (freehand and polygonal) and Magic Wand now record history steps, like Quick Selection already did. Deselect (Ctrl+D, Escape, Select and Edit menus, context menu, command palette) is one undoable step that restores the selection.
- **No empty steps from untouched dialogs:** OK or Apply in Levels, Curves, Adjustments, Color Grading, Layer Styles and Canvas Size no longer records a step when nothing changed. A step that undo could not tell apart from the current state is skipped (`HistoryManager` `skipIfUnchanged`), and doing so never discards the redo branch.
- **Trim:** reports "Nothing to trim" instead of claiming success when there are no transparent borders.

### Added

- **Undo/Redo buttons:** One-tap undo and redo in the tool options bar, enabled only when a step is available. Touch devices previously had to open the Edit menu.
- **Multi-finger tap gestures:** Two-finger tap undoes and three-finger tap redoes on the canvas. Pinch-zoom, two-finger pan, and a finger joining a stroke late are never treated as taps (`src/core/tools/TouchTapGesture.ts`).
- **Collapsible panel group:** The History / Color / Info / Histogram group can be collapsed to give the Layers panel the full sidebar height; the choice is remembered.

### Fixed

- **Stale deploys:** A tab opened before a deploy no longer crashes into the generic error screen when it lazy-loads a removed chunk. An empty editor reloads onto the new build; with a document open, an "updated" screen autosaves and reloads, and the work is offered for recovery (`src/utils/staleBuild.ts`).
- **Missing static files:** `vercel.json` no longer rewrites missing `/assets/`, `/models/`, `/mediapipe/`, `/data/`, `/stock/`, and `/icons/` files to `index.html`, and the service worker never caches HTML under an asset URL.
- **Stray paint on pinch:** The dab left by the first finger when a second finger starts a pinch is rolled back instead of staying on the layer without a history entry.
- **Sample image claims:** The sample artwork no longer advertises RAW support or "60 FPS 4K HDR"; it lists features the editor has.
- **Redo after in-place edits:** Redo restored the old image for 19 of 29 tested menu actions (every Filter menu item, Invert, Desaturate, Sepia, Threshold, Posterize, Auto Contrast, Fill, Clear Selection, Content-Aware Fill, flips). Those edits wrote pixels without bumping `contentVersion`, so history shared the previous step's pixels. `Layer` now counts writes on its 2D contexts and `HistoryManager.pushState` and the autosave serializer settle them first, which also stops autosave from saving stale pixels.
- **Rotate 180°:** Image → Image Rotation → 180° produced an 800×1200 document with a misplaced layer (both turns read the pre-rotation size). Rotations and flips now read fresh state, record one history step (Rotate 180° / 90° CCW were two or three steps), and turn or mirror layer masks along with the pixels (`src/core/layerGeometry.ts`).
- **Empty history steps:** Alt-clicking a Clone Stamp source, or painting on a locked layer, no longer records an empty step.
- **Escape in dialogs:** Escape now cancels Layer Styles, Filter Gallery, Color Range, Color Grading, Select and Mask, Liquify, Stock Photos, Elements, and Social Resizer (previews are reverted), and editor shortcuts no longer run behind an open dialog. Escape used to clear the selection Select and Mask was refining.

## [2.2.0] — 2026-11-24

### Added

- **Selection undo/redo history:** `HistoryManager` now snapshots and restores active rectangular, elliptical, lasso, and raster selections across undo, redo, and history jumps.
- **PWA support:** Added `manifest.webmanifest`, PNG icons (180/192/512/maskable), and a service worker (`public/sw.js`) that precaches the app shell and caches AI models on first use without interrupting unsaved sessions.
- **Shared UI primitives and design tokens:** Unified CSS custom properties in `src/index.css` and `tailwind.config.js`, added a readable type scale (11px minimum), focus-trap modal primitives in `src/components/ui`, and app-wide `:focus-visible` indicators.
- **ESLint, Prettier, and CI:** Added ESLint 9 (`typescript-eslint`, `react-hooks`, `jsx-a11y`), Prettier, and `.github/workflows/ci.yml` running lint, type-check, tests, and build on every PR.
- **Social metadata:** Added a 1200x630 `public/og-image.png` and aligned `<title>`, Open Graph, and Twitter tags.

### Changed

- **Bundle size and lazy loading:** Lazy-loaded workspace chrome (`DocumentViewport`, `RightSidebar`, `ToolOptionsBar`, `MenuBar`, `CommandPalette`, `ToolDock`, `GlobalContextMenu`) and moved the 88 KB creator elements catalog to `public/data/creator-elements.json`, reducing the main entry bundle from 493.75 kB to 223.88 kB (-55%) and `ElementsModal` from 103.21 kB to 56.59 kB.
- **AI segmentation defaults:** Subject segmentation now defaults to lightweight on-device models (`selfie_segmenter` / `deeplab_v3`) cached in Cache Storage; the 16 MB multiclass model is opt-in via Settings -> Performance.
- **Stock photo attribution and fallbacks:** Stock photo cards now display author, source, and license metadata plus a retry control when previews fail to load.
- **Documentation and repo cleanup:** Removed planning/agent clutter, moved smoke scripts to `tests/e2e/`, sourced `APP_VERSION` directly from `package.json`, and aligned `README.md`, `SECURITY.md`, and `docs/*` with the codebase.

### Security

- **Hardened `/api/proxy`:** Added same-origin/Sec-Fetch-Site validation, pluggable per-IP token-bucket rate limiting (`api/_lib/rateLimit.mjs`), and an honest `PhotoEditooo-ImageRelay` User-Agent (removed hotlink spoofing retries).
- **SVG sanitization:** Added DOMPurify SVG-profile sanitization (`src/utils/sanitizeSvg.ts`) for custom and catalog SVGs in `ElementsModal`.
- **CSP hardening:** Added `object-src 'none'` in `vercel.json` and documented `https:` directives in `SECURITY.md`.

### Fixed

- **SVG blend mode export:** Mapped `hue`, `saturation`, `color`, and `luminosity` to CSS `mix-blend-mode` in `SvgExporter.ts`.

## [2.1.0] — 2026-11-10

### Added

- **Red-eye removal** (Filter → Red Eye Removal). It finds the flash-red pupil by shape — a red channel clearly
  ahead of both others while green and blue are still present — so a pure red graphic is left alone, and it only
  touches pixels inside an active selection. The red channel is pulled down to the level of the other two with a
  slight blend so the pupil keeps its tonal shape.
- **Social export presets** (File → Export for Social). Instagram Post, Instagram Story/Reel, YouTube Thumbnail and
  X/Twitter Banner export in one click: the composite is scaled to *fit* the preset and centred, so nothing is
  cropped and the aspect ratio never distorts. Verified in Chromium: a 1920×1080 document renders into a 1080×1080
  canvas with the artwork centred and a transparent letterbox.

- **PSD text layers stay editable.** A text layer is imported as a real text layer (content, font family, size,
  colour, weight, alignment, tracking and leading) instead of being flattened to pixels — so it can be retyped or
  restyled in the editor afterwards. Files that store no usable bounds get a box measured from the text itself,
  and mixed style runs or warped text are reported rather than silently approximated. Photoshop's own line
  breaking and kerning are not reproduced, which the import warning says.
- **Smart filters can be re-edited.** The layer menu now lists `Edit <filter>…` for every stack entry; it reopens
  the Filter Gallery on that entry with its parameters loaded, and the primary button becomes *Update Smart
  Filter*. Updating rewrites the same entry in one undo step instead of stacking a second copy.

- **PSD adjustment layers are non-destructive in both directions.** Brightness/Contrast, Levels, Curves,
  Hue/Saturation, Invert, Black & White, Threshold and Posterize are now written as real Photoshop adjustment
  layers (no pixels, appearance flag set) instead of being dropped, and a PSD that contains them is imported as
  editable adjustment layers with their parameters intact instead of being flattened to raster. Curves travel as
  control points sampled from the layer's LUT. Sepia has no Photoshop adjustment-layer equivalent, so it is
  reported instead of being written as something that looks different; Black & White is written with the default
  mix and says so.
- **Smart filters are no longer lost silently on PSD export.** They still have to be baked — Photoshop keeps
  smart filters inside a smart object, and this writer cannot create smart objects — but the export warning now
  names every filter and says the result was baked into the pixels.

- **Group compositing**: layer groups now render through an offscreen buffer per nesting level, so group opacity,
  group blend mode and group masks actually apply. Verified in Chromium: a 50% group over red composites to
  `127,0,128`, a multiply group produces the exact product, and a masked group is transparent on the masked side.
- **Smart filters (non-destructive)**: Filter Gallery has a *Smart filter* option that records the filter on the
  layer instead of baking pixels. The stack renders at composite time, is cached on `contentVersion` + the stack,
  survived by the project file (format 1.4), and can be toggled or removed from the layer menu (`sf n` badge).

- **Platform-aware canvas limits.** The app now detects iOS/iPadOS, Android and desktop and applies the real
  ceiling: iOS/iPadOS is capped at 16,777,216 px (4096 px per side), Android/desktop at 67 MP. Oversized imports,
  PSDs and project files are still brought into range, but the resize is now reported as a warning instead of
  happening silently.
- **Readable failure instead of a dead button.** A refused canvas buffer raises `CanvasBudgetError`, which the app
  shows as a toast (document size, buffer size and the browser's budget) instead of an exception lost in a click
  handler.
- **PDF export fallback for older iOS Safari.** Without `CompressionStream` the PDF embeds a JPEG stream
  (`/DCTDecode`) instead of tens of megabytes of raw pixels; modern browsers keep the lossless `/FlateDecode`
  path.

- **TIFF export** (`File → Export as TIFF`) — baseline RGBA TIFF at 300 DPI, multi-strip so large documents
  do not become one allocation, alpha written as unassociated. Verified by decoding the output with Pillow
  (dimensions, DPI and every sampled pixel match).
- **PDF export** (`File → Export as PDF`) — single page sized from the requested DPI, composite flattened over
  white and embedded as a Flate-compressed image XObject; Info dictionary carries the document name.
  Verified by decompressing the stream (byte count and pixels match) and checking every xref offset.
- **Saved selections** (`Save Selection` / `Load Selection` / `Delete Saved Selection`) — the current selection
  is captured as a named, document-sized channel and can be recalled later. Replaces the previous
  placeholder that only printed a toast.
- **Distribute layers** horizontally / vertically (Edit menu) — evens out layer centres between the outermost
  layers, skips locked layers, and is undoable.
- **Brush dynamics** — stylus/touch pressure now scales dab size and opacity, with a spacing control and a
  Pressure toggle in the brush options bar. A mouse stroke is unaffected (mouse pressure is always 0.5).
- **Real Refine Edge** — the selection-menu command now runs a smooth + feather pass instead of a placeholder
  toast.

### Removed

- **The third-party image proxy is gone.** Settings → Privacy & Data no longer offers an "Allow third-party image
  proxy" switch, and the consent dialog it triggered is removed with it. A remote image is now loaded directly,
  through a CORS `fetch`, or through the editor's own same-origin relay (`/api/proxy`) — the URL never leaves the
  browser or this deployment. A host that blocks all three fails with an actionable message (paste the image, or
  save it and use "Open from Computer") instead of offering a detour through someone else's server.

### Changed

- **Brush strokes no longer cost a whole-layer copy in undo history.** A painting tool now reports the
  rectangle it touched (`Layer.markPixelsDirty` / `markStamp` / `markSegment`), the viewport hands its
  pre-stroke snapshot to `pushHistory`, and the history entry stores that rectangle's pixels before and after
  the stroke instead of the full layer. Measured in Chromium on a 1600×1600 document (10.24 MB per layer):
  one 60 px stroke stored **684 kB (6.7 % of a layer copy)**, six strokes together **1.47 MB instead of
  61 MB**, and stepping back through the whole stack reproduced every intermediate state byte-for-byte.
  Untracked edits (filters, transforms, adjustments, shapes) keep the old full-copy behaviour, so correctness
  never depends on a tool remembering to report.
- Undo history no longer copies the whole document on every step. Snapshots are copy-on-write: a layer's
  pixels are copied only when its `contentVersion` changed since the previous snapshot, snapshots are
  read-only, and the byte budget now counts distinct pixel buffers instead of summing per-entry estimates.
  Measured in Chromium on a 400×400 layer (640 kB): ten property edits added **0 bytes** (previously 10 full
  clones), and painting one layer added one layer.
- History memory pressure can now trim down to two entries even when `minEntries` asks for more, and
  `isOverBudget()` reports the case where even two entries are too large instead of growing silently.
- Autosave encodes **incrementally and asynchronously**: each layer's PNG is produced with `toBlob` and cached
  on `contentVersion`, so only changed layers are re-encoded (measured 1 → 0 → 1 encodes across an unchanged
  save and a single-layer edit). Bytes are pre-flighted against a 32 MP budget before any encoding starts.
- The masked-layer alpha cache threshold moved from 16 MP to 64 MP, so a 4096×4096 document is cached instead
  of being rebuilt on every frame.
- The version number now lives only in **Settings** (header, About tab and footer). It no longer appears on the
  menu bar, the Start screen badge or the status bar, and `APP_VERSION` finally matches `package.json`
  (2.1.0 instead of the stale 1.3.0 project-format number).

### Fixed

- **A failed URL import now says what actually went wrong.** When the relay refuses a URL it returns a precise reason (bot wall, page without a photo, hotlink protection, size, blocked host), but the app only surfaced a few of those statuses and otherwise reported "the host blocked access (CORS policy)" — which sent people looking for a CORS problem that did not exist. Every relay reason is now shown verbatim, and a link that is a page rather than an image file says so and explains the fix ("Copy image address"). The relay also recognises proof-of-work / captcha interstitials (Anubis, Cloudflare) instead of following them and treating the challenge page as a broken image.
- Adjustment parameters survive a copy: `Layer` used to deep-copy them through JSON, which turned a curve's
  `Uint8Array` LUT into a `{"0": …}` object and silently exported an identity curve. Typed arrays are now copied
  as bytes.
- A cancelled stroke now rolls back the buffer it actually painted into: painting on a layer mask used to
  restore the layer's own pixels and leave the half-finished mask stroke behind.
- Compositing no longer allocates full-size canvases per frame: masked layers draw into a reusable per-layer
  render target, clipping masks share one document-sized buffer per composite, and the inner-shadow style is
  cached per layer keyed on `contentVersion` + parameters.
- Undo, redo and jump-to-history release the replaced document canvases (`width = 0`), which is the only
  reliable way to make WebKit free them; snapshot eviction keeps buffers that a surviving entry still shares.
- A styled layer no longer renders a stale outline after painting: the stroke cache key includes
  `contentVersion`, and transform/trim/merge commits invalidate the layer cache.
- Autosave failures now reach the user as a toast (`photoeditooo:autosave-error`) with a persistent
  `getLastError()`, instead of a `console.warn` nobody reads; an oversized document is refused before the
  expensive encode and does not retry on every tick.
- Exporting no longer deletes the autosave recovery slot.
- `ImageLoader` always closes the `ImageBitmap` decode buffer, including when layer creation throws.
- **Any image URL now opens.** The same-origin relay (`/api/proxy`) no longer trusts the upstream
  `Content-Type`: it sniffs magic bytes, so CDNs that serve JPEG/PNG as `application/octet-stream` or
  `text/plain` work instead of failing on a `nosniff` mismatch.
- The relay resolves **web page links** to the photo they advertise (`og:image`, `og:image:secure_url`,
  `twitter:image`, `link rel=image_src`, JSON-LD, first real `<img>`), so pasting an article, product page
  or Pin opens its picture.
- The relay retries behind **hotlink protection** by varying `Referer` and `User-Agent`, and follows up to
  five redirects while re-validating every hop against the SSRF guard.
- `vite dev` now mounts the relay, so "Open from URL" behaves locally exactly as it does on Vercel.
- Google Images and Bing Images result URLs are unwrapped to the real file before loading.
- Remote images are requested with `referrerPolicy: no-referrer`; the third-party proxy fallback is also
  asked to transcode to JPEG when the browser cannot decode the served format.
- **File → Open from URL...** is available while a document is open (it used to exist only on the Start
  screen).

## [1.3.0] — 2026-11-07

### Added

- **Editable vector shape layers** — the rectangle and ellipse tools now create `shape` layers that keep their
  geometry (`kind`, fill, stroke, stroke width, corner radius) instead of baking pixels. Every property is editable
  from the Info panel and re-renders from the vector definition, so edges stay sharp at any size;
  **Rasterize shape** converts the layer to pixels when a destructive edit is wanted.
- **Real SVG export** (`File → Export → SVG`) — shape layers become `<rect>` / `<ellipse>`, text layers become
  `<text>` with font family, size, weight, style, alignment and multi-line `<tspan>`s. Raster layers are embedded as
  PNG, layer masks become SVG `<mask>` elements, clipping masks are pre-clipped against their base layer, group
  nesting is preserved, and layer opacity / blend modes map to SVG attributes and CSS `mix-blend-mode`.
  Anything SVG cannot express (adjustment layers, curved text) is embedded as an image and reported in the
  warning list returned with the export.
- **Curved text** — text layers take a curve value from −100 to 100, exposed as a slider in the text editor. Glyphs
  are laid out along a circular arc with per-glyph rotation, and the value is stored in the project file.
- **Shape Properties** section in the Info panel: live fill, stroke, stroke width and corner radius editing, layer
  position readout, and a rasterize action.

### Changed

- The Info panel now shows shape properties *first* when a vector shape is selected — that is what the panel is
  opened for — instead of burying them under the document and layer blocks.
- Project format is now 1.3.0: `shapeData` and the text `curve` value are persisted. Files written by older 1.x
  builds still load, and shape layers without a valid `shapeData` payload degrade to raster layers instead of
  producing empty geometry.
- `npm test` now covers vector shapes, curved-text layout and the SVG exporter (270 tests across 45 suites).

### Fixed (phones, tablets and short screens)

- **Filter Gallery on a phone** was unusable: the fixed 760 px dialog pushed the filter list out of the clipped box,
  leaving only the preview. The dialog now stacks (preview above categories/parameters), fits 360 px wide and
  360 px tall landscape, and starts at 50% preview zoom so the whole layer is visible.
- **Layer Styles** opened behind the mobile panel drawer; opening any dialog now closes the drawer first. The dialog
  itself is responsive (94vw, stacked styles list, scrollable body) and keeps Cancel/OK visible on short screens.
- **Command palette** was unreachable on a touch-only device (Ctrl+K / F1 only). It now opens from a top-bar search
  button and from *More → All Commands*, scrolls, and fits short screens. Image Size, Trim, Flatten, Merge Visible,
  Merge Down and the four Arrange commands were added so the palette covers more of the menus.
- **Menus** no longer run off the screen: dropdowns scroll inside the viewport (dvh-based height), submenus expand
  inline below 1024 px instead of flying out to the right, and on <520 px phones *More* now contains the complete
  Image and Layer menus as inline submenus instead of five hand-picked entries.
- **App shell height** uses `100dvh` (with a `100vh` fallback) so the status bar is not hidden behind the iOS/Android
  address bar.
- Color Range, Curves, Levels and the typography dialog got max-height + internal scrolling, so their action buttons
  stay reachable in landscape.
- Notch/scrollbar notes: menus and dialogs cap themselves to the visual viewport, and the canvas keeps
  `touch-action: none` so pinch-zoom drives the document zoom instead of the page.

### Notes

- Boolean path operations (union / subtract / intersect) are intentionally **not** implemented. They need a robust
  path-geometry engine; shipping an approximation would silently corrupt shapes. The plan is to add a real engine
  before exposing the feature.
- SVG export writes the layer stack. Work paths from the Pen tool are editing aids, not document content, so they
  are not written to the file.

## [1.2.0] — 2026-11-07

### Added

- **Settings panel** (`Ctrl+,`, the gear in the top bar, More → Settings, or the command palette) with five sections
  and working preferences: workspace toggles, undo depth, background-worker switch, autosave interval, proxy consent
  and data cleanup.
- **Developer credit** — “Developed by ShaswatCrafts” is shown in Settings → About & Credits, the About dialog, the
  welcome screen footer, the status bar and the page metadata (`<meta name="author">`).
- `FilterRunner.setWorkerEnabled()` so the worker preference can be turned off at runtime without breaking filters.
- `HistoryManager.setMaxEntries()` and `AutosaveManager.setIntervalMs()` to apply settings live.

### Changed

- The start screen is now a clean launcher: menu bar, tool options, tool dock, right panels, document tabs and the
  status bar stay hidden until a document exists. A single Settings gear remains available in the corner.
- On touch devices the start screen has **one** open action (“Open From Device”); the second “tap to choose” drop
  zone was replaced with a read-only supported-files card. Desktop keeps the drag & drop zone.
- The start screen now states what “graphic editor” covers (layers & masks, shapes & pen paths, editable
  typography, PSD import/export) instead of leaving the claim unexplained.
- Settings are persisted in `localStorage` and sanitised on load, so corrupt or stale values fall back to defaults.
- Workspace toggles (rulers, grid, snapping) are now remembered per device and stay in sync with the View menu.
- The standing image-proxy consent from Settings is respected by the URL importer (the per-request dialog still applies
  when the setting is off).
- README, test report and feature audit updated for the new version.

## [1.1.0] — 2026-11-07

### Added

- **Selection modes** — Add (`Shift`), Subtract (`Alt`) and Intersect (`Shift+Alt`) for the rectangular and
  elliptical marquee, lasso and magic wand, plus a mode picker in the tool options bar. New selections now
  combine with the existing one instead of silently replacing it.
- **Autosave and crash recovery** — the live document is serialized into IndexedDB every 20 s while dirty, with
  a recovery dialog on the next launch, a size guard, and a native unload warning for unsaved work.
- **Web Worker filter pipeline** — Filter Gallery and the Adjustments preview run full-resolution pixel work in
  a module worker with transferable buffers, progress state, cancel, and a synchronous fallback.
- **Motion Blur** and **Posterize** in the Filter Gallery (both backed by existing kernels).
- **PSD group, mask and clipping preservation** on both import and export, with explicit warnings for anything
  that cannot be represented.
- **Third-party proxy consent dialog** for remote URL imports that need a CORS workaround.
- New documentation set: `docs/ARCHITECTURE.md`, `docs/PERFORMANCE.md`, `docs/PSD_COMPATIBILITY.md`,
  `docs/AI_FEATURES.md`, `docs/TEST_REPORT.md`, `docs/ROADMAP.md`, `docs/FEATURE_AUDIT.md`,
  `docs/audit/FEATURE_AUDIT.md`, `docs/audit/ARCHITECTURE_AUDIT.md`.

### Fixed

- Project files (`.photoeditooo`) no longer lose masks, groups, adjustment layers, clipping masks, fill opacity,
  locks, colour labels or the active layer. Layer ids are now serialized, which is required for group links to
  survive a reload.
- Expanding or contracting a lasso / magic-wand selection no longer collapses it into its bounding rectangle.
- Cropping a document now crops layer masks with the same region instead of leaving them misaligned.
- Masked layers no longer round-trip two full-resolution `getImageData` calls (and a JS pixel loop) per frame;
  the result is visually identical and ~95× faster on a 6 MP document.
- The viewport no longer composites once per pointer event; paints are coalesced to one per animation frame.
- `Selection → Border` and `Selection → Smooth` are now O(area) instead of O(area × radius²), removing a
  multi-second freeze on large documents.
- Remote URL import no longer silently forwards the URL to `images.weserv.nl`.
- Google Font loading now reports failures instead of caching them as successes, and the CSP allows the font
  hosts so the advertised font library actually loads in production.
- History memory accounting includes layer masks and releases them on eviction.
- The discard-confirmation dialog can now be reused as a generic confirmation (`alwaysPrompt`, custom labels,
  warning tone) instead of firing its callback immediately on a clean document.
- PSD import no longer silently truncates at 100 layers — the truncation is reported.

### Changed

- Filter Gallery apply is asynchronous: the dialog shows an applying state, the measured duration, errors, and
  a working Cancel that leaves the layer untouched.
- Adjustments preview is debounced (60 ms) and stale results are discarded.
- Project files are written as compact JSON (v1.1.0) instead of pretty-printed JSON.
- PSD export of text layers is raster-only, and adjustment layers are omitted with a warning rather than
  exported as empty layers.

### Performance

- Masked-layer compositing: 95 ms → 1 ms steady state on a 6.0 MP layer (measured in Chromium).
- 12 MP Gaussian Blur via the worker: median frame gap 7 ms, worst 71 ms during the operation.
- One composite per animation frame instead of one per pointer event.

### Privacy

- README and SECURITY.md now describe actual behaviour: local files never leave the browser, remote URLs are
  fetched directly, the CORS proxy is opt-in, Google Fonts is requested only for non-system fonts, and autosave
  data stays in IndexedDB on the device.

## [1.0.0]

- Initial public feature set: layered Canvas 2D editor, 12 blend modes, layer styles, masks, clipping, brush /
  eraser / clone / healing / dodge / burn / sponge / blur / sharpen / smudge, marquee / lasso / magic wand,
  crop, free transform, text, shapes, pen paths, gradient, paint bucket, levels, curves, camera-raw style
  adjustments, filter gallery, PSD import/export, PNG/JPEG/WebP export, `.photoeditooo` projects, guides,
  rulers, snapping, command palette, keyboard shortcuts, responsive dark UI.
