# PhotoEditooo — Roadmap

Current planned work, trimmed to active and realistic items.

## Reliability and correctness

- **Adjustment layer caching:** Cache intermediate adjustment results to reduce per-frame compositing cost when multiple adjustment layers are stacked.
- **Dirty-region viewport repaints:** Limit full-canvas repaints to modified regions during brush strokes.

## Performance and platform

- **PSD worker offloading:** Profile large PSD open and export, then move the costly part off the main thread. A parse-only worker gave too little gain to ship.

## Editing capabilities

- **Vector and typography:** Boolean path operations using a dedicated path-geometry engine; embedding uploaded fonts in project files.
- **Transform:** Warp grid transform, and on-canvas handles for perspective.

## Quality and accessibility

- **Keyboard and screen-reader accessibility:** Complete ARIA roles, focus traps, and keyboard navigation across menus, panels, and modals.
- **Visual regression testing:** Automated screenshot comparison for core editor surfaces and mobile viewports.
