# Plan: Boolean Path Operations & Embedded Custom Fonts

## Task 1: Boolean Path Geometry Engine (`src/core/vector/pathBoolean.ts`)
- Flatten cubic Bézier `VectorPath`s adaptively to polygon rings.
- Run `polygon-clipping` (`union`, `difference`, `intersection`, `xor`).
- Simplify collinear points and convert resulting rings into `VectorPath[]` with clean anchors (`closed: true`).

## Task 2: Store & PathsPanel UI (`src/store/useEditorStore.ts`, `src/components/panels/PathsPanel.tsx`)
- Add `booleanPaths(op: BooleanPathOp, pathIdA: string, pathIdB: string): VectorPath[]` to `useEditorStore`.
- In `PathsPanel.tsx`, support selecting a second path (Shift/Ctrl-click or "Combine with" toolbar) and 4 crisp boolean buttons: **Unite**, **Subtract**, **Intersect**, **Exclude**.

## Task 3: Embedded Custom Fonts (`src/utils/customFonts.ts`, `src/core/io/ProjectSerializer.ts`)
- Cache uploaded font `ArrayBuffer`s in `customFonts.ts` and add `exportEmbeddedFonts`, `importEmbeddedFonts`, `registerCustomFontBytes` (for testing & project load), and base64 helpers.
- Add `embeddedFonts` to `SerializedProject` (`version: '1.6.0'`), serialize used custom fonts in `serialize()` and `serializeAsync()`, and restore them in `deserialize()`.

## Task 4: Verification & Tests
- Add `tests/engine/boolean_paths_and_embedded_fonts.test.ts` testing all 4 boolean ops (including curves & disjoint/overlapping cases) and custom font round-trip serialization + security limits (oversized/malformed base64).
- Run `npm test`, `npm run lint`, `npm run build`.
- Update `docs/ROADMAP.md`, `.planning/STATE.md`, and `SUMMARY.md`.
