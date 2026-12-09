---
status: complete
id: 261209-nby
slug: boolean-path-operations-and-embedded-upl
date: 2026-12-09
---

# Summary: Boolean Path Operations & Embedded Uploaded Fonts

## What Was Built
1. **Boolean Path Geometry Engine (`src/core/vector/pathBoolean.ts`)**
   - Integrated `polygon-clipping` (Martinez-Rueda-Feito boolean geometry engine) with adaptive cubic Bézier flattening (`vectorPathToPolygon`) and collinear-cleaned ring-to-`VectorPath` conversion.
   - Supports **Unite** (`union`), **Subtract** (`subtract`), **Intersect** (`intersect`), and **Exclude** (`exclude`).
   - Wired `booleanPaths(op, pathIdA, pathIdB)` into `useEditorStore.ts` with undo history and added the Boolean Path Operations bar in `PathsPanel.tsx`.

2. **Embedded Custom Fonts in Project Files (`src/utils/customFonts.ts`, `src/core/io/ProjectSerializer.ts`)**
   - Cached uploaded font `ArrayBuffer`s in memory alongside IndexedDB persistence and added `exportEmbeddedFonts`, `importEmbeddedFonts`, `registerCustomFontBytes`, and validated base64 helpers (size limit `5 MB`, max `10` embedded fonts).
   - Bumped `PROJECT_FORMAT_VERSION` to `'1.6.0'`, embedded custom fonts referenced by text layers in `serialize()` and `serializeAsync()`, and restored them in `deserialize()` before rendering text layers.

3. **Tests & Docs**
   - Added 5 unit tests in `tests/engine/boolean_paths_and_embedded_fonts.test.ts`.
   - Updated `docs/ROADMAP.md` and `.planning/STATE.md`.

## Verification
- `npm test`: 124/124 test files, 759/759 tests passed.
- `npm run lint`: passed with 0 warnings.
- `npm run build`: `tsc && vite build` passed cleanly.
