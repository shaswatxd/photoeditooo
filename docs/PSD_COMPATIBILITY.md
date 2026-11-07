# PSD Compatibility Matrix

Last updated: 2026-11-07 · Engine: `ag-psd` 34.1.0 · Colour mode: RGB / 8-bit

This matrix describes what the current implementation actually does. Anything not listed as **Preserved** is
reported to the user with a warning at import or export time — nothing is dropped silently.

## Import

| PSD construct | Result in PhotoEditooo | Fidelity |
| :--- | :--- | :--- |
| Raster layer pixels, position, size | Native raster layer | Preserved |
| Layer name | Layer name (truncated to 100 chars) | Preserved |
| Layer visibility | `visible` | Preserved |
| Layer opacity | `opacity` (0–1) | Preserved |
| Blend mode (normal, multiply, screen, overlay, darken, lighten, colour dodge/burn, hard/soft light, difference, exclusion, pass through) | Mapped to the Canvas 2D equivalent | Preserved |
| Unsupported blend modes (hue, saturation, colour, luminosity, linear dodge, …) | Falls back to Normal + warning | Degraded |
| Layer groups / nested groups | Real nested group layers (`isGroup`, `groupId`, `expanded`) | Preserved (structure) |
| Group opacity / group blend mode | Stored on the group, **not applied by the compositor yet** | Stored, not rendered + warning |
| Group visibility | Applied (children hidden with the group) | Preserved |
| Raster layer mask | Layer mask canvas + enabled flag | Preserved |
| Vector mask | Skipped + warning | Not imported |
| Clipping mask | `clippingMask` flag | Preserved |
| Text layer | Rasterised pixels; the editable text payload is **not** reconstructed | Raster only + warning |
| Adjustment layer | Flattened into the raster pixels ag-psd provides | Flattened + warning |
| Layer effects / layer styles | Ignored; the pixel content is used as-is | Not imported + warning |
| Smart objects | Only the pixel representation is available | Not preserved + warning (see note) |
| Layer count > 100 | First 100 layers imported | Truncated + warning |
| PSD > 100 MB | Rejected with an error | Rejected |

Note: smart objects are not decoded as separate documents; whatever bitmap `ag-psd` exposes is what you get.

## Export

| PhotoEditooo construct | PSD result | Fidelity |
| :--- | :--- | :--- |
| Raster layer pixels, position, size | PSD raster layer | Preserved |
| Layer name / visibility / opacity / blend mode | PSD equivalents | Preserved |
| Layer groups (nested, any depth) | PSD layer folders | Preserved |
| Group opacity / visibility / blend mode | Written to the PSD folder | Preserved in the file (not applied in-app) |
| Layer mask | PSD user layer mask (position-relative) | Preserved |
| Mask disabled state | `mask.disabled` | Preserved |
| Clipping mask | `clipping: true` | Preserved |
| Adjustment layer | **Omitted** + warning | Not exported |
| Layer styles | Not written as PSD effects; only the base pixels are exported | Not exported + warning |
| Text layer | Exported as raster pixels; no text descriptor | Raster only + warning |
| Vector paths / work paths | Not exported | Not exported |
| Layer colour labels | Not exported | Not exported |
| Document colour profile | sRGB assumed | Not preserved |

## Round-trip summary

- **Pixel-perfect:** raster layers, masks, clipping, opacity, visibility, standard blend modes, group structure.
- **Structural but not visual:** group opacity/blend (stored, not composited in-app); disabled masks.
- **Lossy:** text, adjustment layers, layer styles, vector masks, smart objects, unsupported blend modes,
  colour profiles.

If you need an exact visual match for a document that contains adjustment layers or styles, export a flattened
PNG (or flatten the image first) and keep the layered `.photoeditooo` file as the editable master.

## Limits

| Limit | Value |
| :--- | :--- |
| Maximum PSD file size | 100 MB |
| Maximum imported layers | 100 |
| Maximum canvas edge | 16384 px |
| Maximum canvas area | ~67 MP (clamped, preserving aspect ratio) |
| Project file layer limit | 100 |
| Project pixel budget (incl. masks) | 64,000,000 pixels |

## Verification

Round-trip tests live in `tests/io/psd_interoperability.test.ts`:

1. Blend-mode mapping both directions.
2. Invalid/truncated buffer rejection.
3. Export → import with blend modes, opacity, visibility.
4. Group hierarchy preserved as real groups.
5. Groups + layer masks + clipping round-trip.
6. Warning generation for adjustment layers and layer styles.
