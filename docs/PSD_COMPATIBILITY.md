# PSD Compatibility Matrix

Engine: `ag-psd` 34.2.5 | Color mode: RGB / 8-bit

Anything not listed as preserved produces an import or export warning rather than being dropped silently.

## Import

| PSD construct | Result in PhotoEditooo | Fidelity |
| :--- | :--- | :--- |
| Raster layer pixels, position, size | Native raster layer | Preserved |
| Layer name, visibility, opacity | Native layer properties (name capped at 100 chars) | Preserved |
| Blend modes (all 16 Canvas 2D modes, including Hue/Saturation/Color/Luminosity and Pass Through) | Mapped to internal `BlendMode` | Preserved |
| Unsupported blend modes (Linear Dodge, Vivid Light, etc.) | Falls back to Normal with warning | Degraded |
| Layer groups and nested groups | Nested group layers (`isGroup`, `groupId`, `expanded`) | Preserved |
| Group opacity, blend mode, and visibility | Stored and applied by the compositor | Preserved |
| Raster layer mask and disabled state | Layer mask canvas and `maskEnabled` | Preserved |
| Vector mask | Skipped with warning | Not imported |
| Clipping mask | `clippingMask` flag | Preserved |
| Text layer | Imported as editable text layer (font, size, color, weight, alignment, tracking, leading); browser line-breaking and kerning differ from desktop engines and are reported | Editable with layout warning |
| Adjustment layers (Brightness/Contrast, Levels, Curves, Hue/Saturation, Invert, Black & White, Threshold, Posterize) | Imported as editable adjustment layers | Preserved |
| Layer effects / styles | Skipped with warning (base pixels kept) | Not imported |
| Smart objects | Bitmap representation imported with warning | Rasterized |
| Layer count > 100 | First 100 layers imported with warning | Truncated |
| File size > 100 MB | Rejected with error | Rejected |

## Export

| PhotoEditooo construct | PSD result | Fidelity |
| :--- | :--- | :--- |
| Raster layer pixels, position, size | PSD raster layer | Preserved |
| Layer name, visibility, opacity, blend mode (16 modes) | PSD equivalents | Preserved |
| Layer groups (nested) | PSD layer folders with opacity, visibility, and blend mode | Preserved |
| Layer mask and disabled state | PSD user layer mask | Preserved |
| Clipping mask | `clipping: true` | Preserved |
| Adjustment layers (8 of 9 core types; Sepia omitted with warning) | Native PSD adjustment layers | Preserved (except Sepia) |
| Smart filters | Baked into exported pixels with warning naming each filter | Baked |
| Layer styles (drop shadow, inner shadow, outer glow, stroke, color and gradient overlay) | Live PSD layer effects; blur and softness may render slightly differently in Photoshop | Preserved (export only) |
| Text layers | Editable PSD text with the rendered pixels alongside; text outline and shadow become layer effects. Photoshop uses its own font metrics once the text is edited | Editable |
| Warped or curved text | Exported as rasterized pixels with warning | Rasterized |
| Work paths, layer color labels, ICC profiles | Not written (sRGB assumed) | Not exported |

## Limits

| Limit | Value |
| :--- | :--- |
| Maximum PSD file size | 100 MB |
| Maximum imported layers | 100 |
| Maximum canvas edge | 16384 px (desktop/Android), 4096 px (iOS/iPadOS) |
| Maximum canvas area | 67 MP (desktop/Android), 16.7 MP (iOS/iPadOS) |

Verification tests: `tests/io/psd_interoperability.test.ts`, `tests/io/psd_adjustment_layers.test.ts`, `tests/io/psd_text_layers.test.ts`, and `tests/io/psd_text_effects_export.test.ts`.
