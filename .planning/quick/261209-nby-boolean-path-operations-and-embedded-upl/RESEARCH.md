# Research: Boolean Path Operations & Embedded Custom Fonts

## 1. Boolean Path Operations
- `VectorPath` (`src/types/editor.ts`) stores `{ id, name, anchors: PathAnchor[], closed: boolean }`, where each `PathAnchor` has `{ x, y, cp1?, cp2? }`.
- `PathsPanel.tsx` displays the list of paths and footer actions (Fill, Stroke, Load as Selection, Make Work Path, New, Delete).
- Using `polygon-clipping` (a dedicated Martinez-Rueda-Feito boolean geometry engine) lets us flatten cubic Bézier segments adaptively into polygons, compute exact `union`, `subtract` (`difference`), `intersect` (`intersection`), and `exclude` (`xor`), and convert resulting rings back into clean `VectorPath` objects (preserving multi-contour results as separate paths or unified paths).

## 2. Embedding Uploaded Fonts in Project Files
- `src/utils/customFonts.ts` stores user-uploaded fonts via `FontFace` + IndexedDB (`photoeditooo-fonts`), but currently discards the raw `ArrayBuffer` from memory after `register()` and `persist()`.
- By caching the raw `ArrayBuffer` in memory (`fontBuffers: Map<string, ArrayBuffer>`) on upload and on `restoreCustomFonts()`, we can expose:
  - `getCustomFontBuffer(family: string): ArrayBuffer | undefined`
  - `exportEmbeddedFonts(usedFamilies: Iterable<string>): Array<{ family: string; dataBase64: string }>`
  - `importEmbeddedFonts(fonts: Array<{ family: string; dataBase64: string }>): Promise<string[]>` (validates size <= `MAX_FONT_BYTES`, decodes base64 safely, registers via `FontFace` and caches buffer so re-saving preserves the embedded font too!).
- `ProjectSerializer.ts` bumps `PROJECT_FORMAT_VERSION` to `'1.6.0'`, adds optional `embeddedFonts?: Array<{ family: string; dataBase64: string }>` to `SerializedProject` (max 10 fonts, 5 MB each), embeds only custom fonts referenced by text layers in `serialize()` / `serializeAsync()`, and restores them in `deserialize()` before rendering text layers!
