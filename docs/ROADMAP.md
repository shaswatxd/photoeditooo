# PhotoEditooo — Roadmap

Current planned work, trimmed to active and realistic items.

## Reliability and correctness

- **Selection undo history:** Record selection geometry changes in `HistoryManager` so undo/redo restores selections alongside layer edits.
- **Adjustment layer caching:** Cache intermediate adjustment results to reduce per-frame compositing cost when multiple adjustment layers are stacked.
- **Dirty-region viewport repaints:** Limit full-canvas repaints to modified regions during brush strokes.

## Performance and platform

- **Bundle size reduction:** Lazy-load heavy dialogs, static creator element data, and optional tool modules to shrink the initial entry chunk.
- **AI model management:** Default to lightweight segmentation models with an opt-in high-quality model, download progress indicator, and Cache Storage persistence.
- **Offline PWA support:** Web app manifest, icons, and a service worker that caches the app shell and models without disrupting unsaved work.
- **PSD worker offloading:** Move `ag-psd` parse/encode off the main thread for large PSD files.

## Editing capabilities

- **Vector and typography:** Boolean path operations using a dedicated path-geometry engine; custom font file upload with validation.
- **Transform:** Perspective, skew, distort, and warp grid transforms.
- **Brushes:** Brush presets, flow/smoothing controls, and custom tip import.
- **Export:** Multi-size batch export queue.

## Quality and accessibility

- **Keyboard and screen-reader accessibility:** Complete ARIA roles, focus traps, and keyboard navigation across menus, panels, and modals.
- **Automated CI checks:** Lint, type-check, unit tests, and production build on every pull request.
- **Visual regression testing:** Automated screenshot comparison for core editor surfaces and mobile viewports.
