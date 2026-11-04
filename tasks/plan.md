# Photoeditooo — Engine Fix, PSD Fidelity, Performance & Hardening Plan

## Master Architecture & Roadmap

This plan details the comprehensive hardening and engine overhaul for **photoeditooo**, addressing all 11 phases in the exact required execution order.

---

### Step 1: Document Lifecycle & Data-Loss Protection (Phase 1)
- **Centralized Document Lifecycle Engine**:
  - Unify `initDocument`, raster image opening (`openImage`), PSD opening (`openPsd`), project opening (`openProject`), sample project loading (`loadSampleProject`), and closing (`closeDocument`) through a centralized safe document transition routine (`setDocumentStateSafe`).
  - Automatically cleanup: clear `selectionMask` and release `maskCanvas` (width/height = 0), reset `transformState` and release `originalSnapshot` canvas, reset `cropRect`, clear tool interaction state, cancel in-flight pointer events.
  - Reset / retain guides cleanly per document. Keep active layer ID valid and synced with history.
- **Dirty / Saved State & Unsaved Changes Modal**:
  - Add `isDirty: boolean` and `lastSavedAt: number | null` to `useEditorStore`.
  - Mark `isDirty = true` on any layer change, stroke completion, transform commit, or property edit.
  - Reset `isDirty = false` on initial open/new and after successful export/save (`handleSaveFile`).
  - Create a custom in-app modal (`ConfirmDiscardModal.tsx`) for discarding unsaved changes when closing or replacing a dirty document. Never use `window.confirm`.
  - Never prompt if document is clean (`!isDirty`).
  - Safe import: If import fails (e.g. invalid file), do not discard or overwrite the currently active document.

### Step 2: Project Serializer Validation & Opacity Fix (Phase 2)
- **Opacity Bug Fix**:
  - Correct `Number(sLayer.opacity) || 1.0` -> `typeof sLayer.opacity === 'number' && Number.isFinite(sLayer.opacity) ? Math.max(0, Math.min(1, sLayer.opacity)) : ...`. Preserve `0` opacity.
- **Schema & Security Hardening**:
  - Validate schema: document version, dimensions, coordinates, max layers limit (up to 100).
  - Strict allowlist for blend modes: map/validate against valid `BlendMode` literals (`source-over`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color-dodge`, `color-burn`, `hard-light`, `soft-light`, `difference`, `exclusion`). Reject or fallback unknown strings safely.
  - Reject `blob:` URLs in project files to prevent session-expired broken projects; only accept valid data URLs.
  - Image decode error handling: If an embedded image fails to decode, throw a descriptive error or report layer failure instead of silently producing an empty transparent canvas.
  - Maintain backward compatibility with 1.0.0 projects.

### Step 3: Pointer Cancellation, Undo & History Correctness (Phase 3)
- **Deterministic Pointer Cancellation**:
  - In `handlePointerCancel` and tool classes (`BaseTool`, `BrushTool`, `EraserTool`, `CloneStampTool`, `HealingBrushTool`, `DodgeBurnTool`):
  - Store pre-stroke snapshot canvas on `onPointerDown`. On pointer cancel, restore pre-stroke canvas, release pointer capture, reset stroke points and flags, and do not create dangling corrupted history states.
  - For selection/crop/transform: clear temporary drag rects/handles and revert to initial state.
- **Debounced / Boundary Layer Property History**:
  - Undo/redo for layer properties: visibility, opacity, blend mode, locked.
  - For continuous opacity slider adjustments: debounce / commit on pointer-up / change-end so a slider drag creates exactly ONE history entry.
  - Preserve active layer ID and doc dimensions across undo/redo.
- **Adaptive Memory Budget in HistoryManager**:
  - Calculate memory footprint (width * height * 4) for layer snapshots.
  - Set a maximum history memory budget (e.g., 192 MB) and dynamically prune oldest history states if the memory budget is exceeded, maintaining at least a minimum safe number of entries.

### Step 4: Merge Down & Crop Semantics (Phase 4)
- **Visual-Preserving Merge Down**:
  - When merging Layer N into Layer N-1:
  - Account for layer offsets (`x`, `y`), dimensions, and expansion so pixels are never clipped outside the bottom layer's initial rect.
  - Composite layer styles (drop shadow, stroke) of the top layer onto an intermediate buffer before compositing onto the bottom layer with correct blend mode and opacity.
  - Create a new combined canvas for the merged layer with the union bounding box, update layer offset, and record a clean undo history snapshot.
- **Destructive Crop**:
  - Calculate exact intersection of each layer with the crop rectangle.
  - Copy the retained pixels into a new correctly sized canvas for each layer, recalculating `layer.x` and `layer.y` relative to `(cropRect.x, cropRect.y)`.
  - Discard pixels outside the crop boundary to release memory.
  - Handle negative crop rects, out-of-bounds crop rects, and empty crops safely.

### Step 5: PSD Import/Export Interoperability (Phase 5)
- **Bidirectional Blend Mode Mapping**:
  - Canvas 2D <-> `ag-psd` mapping table:
    - `source-over` <-> `'normal'`
    - `color-dodge` <-> `'color dodge'`
    - `color-burn` <-> `'color burn'`
    - `hard-light` <-> `'hard light'`
    - `soft-light` <-> `'soft light'`
    - `multiply`, `screen`, `overlay`, `darken`, `lighten`, `difference`, `exclusion` <-> identical strings.
  - Pass `blendMode` in `exportPsd` layer definitions.
- **Group Hierarchy & Fallback**:
  - Recursively parse `ag-psd` children. Flatten nested groups predictably into raster layers with clear layer naming if nested folders cannot be represented directly, or preserve layers without losing canvases.
  - Graceful handling of corrupted/truncated PSD buffers with friendly error messages.

### Step 6: Import Safety & Memory Budgets (Phase 6)
- **Document-Wide Memory & Dimension Budget**:
  - Aggregate decoded pixel limit (e.g. 32M pixels aggregate across layers for mobile/desktop stability).
  - File byte size pre-check: 50MB for raster/project, 100MB for PSD.
  - ImageLoader: Prefer `createImageBitmap` or `URL.createObjectURL` with cleanup over Base64 `readAsDataURL` where supported.
- **Algorithm Optimization**:
  - `MagicWandTool`: Remove inner-loop temporary arrays in 4-neighbor BFS search. Bound queue size.
  - `HealingBrushTool`: Remove unused `isBoundary` buffer. Resample stroke points. Eliminate tens of thousands of temporary object allocations in inner loop.

### Step 7: Canvas Rendering & Export Performance (Phase 7)
- **Rendering Pipeline Optimizations**:
  - Stroke style cache in `Compositor` to avoid re-generating the expensive 32-step convolution canvas on every composite frame when unchanged.
  - Use `canvas.toBlob` in `ImageExporter.downloadImage` instead of huge base64 `toDataURL` strings, with `URL.createObjectURL` and `URL.revokeObjectURL`.
  - Narrow Zustand selectors in `App.tsx` and `CanvasRenderer.tsx` to prevent redundant re-renders on unrelated state changes.

### Step 8: UI/UX & Accessibility Polish (Phase 8)
- Remove duplicate `RGB / 8-bit` text in status bar.
- Replace remaining `alert()`, `prompt()`, `confirm()` with custom in-app modals (`PromptModal`, `ConfirmDiscardModal`, `AboutModal`).
- Remove orphan `gradient` from `ToolType`.
- Ensure all visible buttons and menu items trigger valid actions.

### Step 9: Security, Deployment & Documentation (Phases 9 & 10)
- Update `vercel.json` CSP: remove `'unsafe-inline'` and `'wasm-unsafe-eval'` from `script-src`. Keep only necessary directives.
- Synchronize `README.md`, `SECURITY.md`, `tasks/plan.md`, and `tasks/todo.md` with honest, verified capabilities and exact test counts.

### Step 10: Comprehensive Regression Testing & Production Build (Phase 11)
- Write new Vitest test suites:
  - Document lifecycle & dirty state tests.
  - ProjectSerializer roundtrip & opacity/validation tests.
  - Pointer cancellation & history memory budget tests.
  - Merge down & destructive crop tests.
  - PSD blend mode & group parsing tests.
  - Memory budget & performance optimization tests.
- Run all test suites (target > 120 passing tests).
- Run production build `npm run build`.
