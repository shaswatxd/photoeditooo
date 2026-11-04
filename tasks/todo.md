# Photoeditooo Hardening & Complete Engine Fix — Task Checklist

## Phase 1: Document Lifecycle & Data-Loss Protection
- [x] Task 1.1: Add `isDirty`, `lastSavedAt`, and `setDirty` to `useEditorStore.ts`
- [x] Task 1.2: Implement safe document replacement / initialization API that releases previous selection masks, canvases, and transform state
- [x] Task 1.3: Create custom in-app `ConfirmDiscardModal.tsx` for dirty document closing / replacing (no `window.confirm`)
- [x] Task 1.4: Update file loading in `App.tsx` and `DocumentTabs.tsx` to guard against losing dirty work without confirmation, and ensure failed loads preserve existing document
- [x] Task 1.5: Unit tests for document lifecycle, selection mask release, transform reset, and dirty state

## Phase 2: Project Serializer Validation & Opacity Fix
- [x] Task 2.1: Fix opacity zero parsing bug in `ProjectSerializer.ts` (`0` opacity preserved, finite number validation)
- [x] Task 2.2: Add strict BlendMode allowlist validation in `ProjectSerializer.ts`
- [x] Task 2.3: Reject `blob:` URLs in project files and handle image decode failures without silently producing blank layers
- [x] Task 2.4: Validate schema, dimensions, layer count, and bounds
- [x] Task 2.5: Unit tests for project serialization/deserialization with opacity 0, fractional opacity, blend modes, invalid data URLs, and error conditions

## Phase 3: Pointer Cancellation, Drawing & History Correctness
- [x] Task 3.1: Implement pre-stroke state preservation and rollback on `handlePointerCancel` across drawing tools
- [x] Task 3.2: Make layer property changes (visibility, opacity, blendMode, locked) undoable with debounced single history entry for sliders
- [x] Task 3.3: Implement adaptive memory budget in `HistoryManager.ts` to prevent unbounded memory allocation
- [x] Task 3.4: Unit tests for pointer cancellation, layer property undo/redo, and history memory budget

## Phase 4: Merge Down & Crop Correctness
- [x] Task 4.1: Implement appearance-preserving `mergeDown` with layer styles (drop shadow, stroke), offsets, opacity, and blend modes
- [x] Task 4.2: Implement destructive `executeCrop` that trims each layer's canvas to its intersection with the crop rect and updates offsets
- [x] Task 4.3: Handle edge cases: negative crop rects, out-of-bounds crops, zero dimensions
- [x] Task 4.4: Unit tests for merge down appearance preservation and crop trimming

## Phase 5: PSD Import/Export Interoperability
- [x] Task 5.1: Create bidirectional blend mode mapping between Canvas 2D and `ag-psd`
- [x] Task 5.2: Include blendMode in `PsdHandler.exportPsd`
- [x] Task 5.3: Support recursive group traversal and predictable layer flattening in `PsdHandler.parsePsd`
- [x] Task 5.4: Handle corrupted / truncated PSD buffers gracefully with descriptive errors
- [x] Task 5.5: Unit tests for PSD import/export blend modes, groups, and corrupted data

## Phase 6: Import Safety & Memory Budgets
- [x] Task 6.1: Add document-wide pixel and file size memory limits in `canvasHelper.ts` and `ImageLoader.ts`
- [x] Task 6.2: Optimize `MagicWandTool.ts` by removing inner-loop temporary array allocations and bounding queue size
- [x] Task 6.3: Optimize `HealingBrushTool.ts` by removing unused `isBoundary` buffer and resampling stroke points
- [x] Task 6.4: Unit tests for memory limits, magic wand performance, and healing brush optimizations

## Phase 7: Canvas Rendering & Export Performance
- [x] Task 7.1: Add stroke layer style caching in `Compositor.ts` to eliminate per-frame convolve canvas re-allocations
- [x] Task 7.2: Update `ImageExporter.ts` to use `canvas.toBlob` and object URLs instead of massive base64 strings
- [x] Task 7.3: Optimize selectors in `CanvasRenderer.tsx` and `App.tsx`
- [x] Task 7.4: Unit tests for blob export and layer style caching

## Phase 8: UI/UX & Accessibility Polish
- [x] Task 8.1: Remove duplicate `RGB / 8-bit` text in `App.tsx`
- [x] Task 8.2: Replace `alert()`, `prompt()` with custom in-app dialogs (`PromptModal.tsx`, `AboutModal.tsx`)
- [x] Task 8.3: Remove unused `gradient` from `ToolType` in `src/types/editor.ts`
- [x] Task 8.4: Verify all buttons have valid actions and accessible labels

## Phase 9: Security, Deployment & Documentation
- [x] Task 9.1: Harden `vercel.json` CSP by removing `'unsafe-inline'` and `'wasm-unsafe-eval'` from `script-src`
- [x] Task 9.2: Clarify PWA status (future roadmap) and update `README.md` and `SECURITY.md` with accurate capability matrix and test counts

## Phase 10: Validation & Build
- [x] Task 10.1: Run full Vitest test suite (`npm test`) — 138/138 tests passing across 26 test files
- [x] Task 10.2: Run production build (`npm run build`) — TypeScript check and Vite build successful
