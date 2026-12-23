# Testing Guide

## Automated checks

Run the full verification suite from the project root:

```bash
npx tsc --noEmit   # TypeScript strict type check
npm test           # Vitest unit and integration suite
npm run build      # Production bundle verification
```

The Vitest suite runs in Node using the canvas mock in `src/utils/canvasHelper.ts`. It covers:

- Compositing, 16 blend modes, layer masks, clipping masks, layer styles, groups, and smart filters
- Copy-on-write history snapshots, pixel-patch deltas, and memory budgets
- Selection geometry, modes, morphology, and saved selections
- Worker filter kernels and adjustment pipelines
- PSD import/export (groups, masks, clipping, editable text, adjustment layers), SVG/TIFF/PDF export, and `.photoeditooo` project serialization
- Autosave, URL input validation, and `/api/proxy` SSRF and sniffing contracts
- Multi-document tabs, settings persistence, and editor store actions

## End-to-end smoke scripts

Scripts in `tests/e2e/` verify live browser and HTTP behavior against a built `dist/` bundle:

| Script | Purpose | How to run |
| :--- | :--- | :--- |
| `tests/e2e/interactions.mjs` | Editor flows in Chrome, and in Firefox and WebKit (the engine of Safari) with `BROWSER=firefox` or `BROWSER=webkit`. CI runs all three | `npm run build && npm run test:browser`; once for the other two: `npx playwright-core install firefox webkit` |
| `tests/e2e/proxy-smoke.mjs` | Exercises `/api/proxy` SSRF, HTML, and image-sniffing contracts locally | `npm run build && node tests/e2e/proxy-smoke.mjs` |
| `tests/e2e/critical-paths-audit.mjs` | Audits live editor flows via Chrome DevTools Protocol | Start `node scripts/serve-dist-with-api.mjs`, launch Chromium with `--remote-debugging-port=9223`, run `node tests/e2e/critical-paths-audit.mjs` |
| `tests/e2e/console-check.mjs` | Checks initial load for console errors or uncaught exceptions | Requires CDP on port 9223; `PAGE_URL=http://localhost:4176/ node tests/e2e/console-check.mjs` |
| `tests/e2e/relay-browser-check.mjs` | Verifies `/api/proxy` from inside a browser page context | Requires `serve-dist-with-api.mjs` and CDP on port 9224 |
| `tests/e2e/paste-url-check.mjs` | Verifies pasting an image URL triggers load via direct or relay path | Requires `serve-dist-with-api.mjs` and CDP on port 9223 |
| `tests/e2e/bg-smoke-test.mjs` | Runs on-device MediaPipe background removal against a sample image | Requires preview server + CDP on port 9223; `node tests/e2e/bg-smoke-test.mjs <image>` |

## Manual device verification checklist

When testing on physical phones and tablets (iOS Safari, Android Chrome):

1. **Canvas limits:** Verify iOS/iPadOS clamps documents above 4096 px per side (16.7 MP) with a visible toast instead of crashing.
2. **Touch gestures:** Verify one-finger painting, two-finger pinch-zoom and pan, and stylus pressure dynamics.
3. **Dialogs and drawers:** Open Filter Gallery, Layer Styles, Adjustments, Export, and Settings in both portrait and landscape viewports and verify primary buttons remain reachable.
4. **Export formats:** Verify PNG, JPEG, WebP, PSD, SVG, TIFF, PDF, and `.photoeditooo` exports open cleanly on the device.
5. **Autosave recovery:** Edit a document, wait for an autosave tick, close and reopen the tab, and confirm the recovery dialog restores the session.
