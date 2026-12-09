# PhotoEditooo — Roadmap

Current planned work, trimmed to active and realistic items.

## Performance and platform

- **PSD worker offloading:** Profile large PSD open and export, then move the costly part off the main thread. A parse-only worker gave too little gain to ship.

## Quality and accessibility

- **Keyboard and screen-reader accessibility:** Complete ARIA roles, focus traps, and keyboard navigation across menus, panels, and modals.
- **Visual regression testing:** Automated screenshot comparison for core editor surfaces and mobile viewports.
