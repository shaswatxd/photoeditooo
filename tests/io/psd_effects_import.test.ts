import { describe, it, expect } from 'vitest';
import { writePsd } from 'ag-psd';
import { Layer } from '../../src/core/Layer';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import { toPsdEffects } from '../../src/core/io/psdExportMeta';
import { fromPsdEffects, psdColorToHex } from '../../src/core/io/psdImportEffects';
import type { LayerStyles } from '../../src/types/editor';

const STYLES: LayerStyles = {
  dropShadow: { enabled: true, color: '#102030', blur: 8, offsetX: 6, offsetY: 10, opacity: 0.5 },
  innerShadow: { enabled: true, color: '#111111', blur: 4, offsetX: -2, offsetY: 2, opacity: 0.4 },
  outerGlow: { enabled: true, color: '#ffff00', blur: 12, opacity: 0.8 },
  stroke: { enabled: true, color: '#00ff00', size: 3, opacity: 1 },
  colorOverlay: { enabled: true, color: '#0000ff', opacity: 0.25 },
  gradientOverlay: { enabled: true, colors: ['#ff0000', '#00ff00', '#0000ff'], angle: 135, opacity: 0.9 },
};

function rasterLayer(name: string, styles?: LayerStyles): Layer {
  const layer = new Layer({ name, width: 32, height: 32, styles });
  const img = layer.ctx.createImageData(32, 32);
  for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] = 255;
  layer.ctx.putImageData(img, 0, 0);
  return layer;
}

describe('PSD layer effects → editor layer styles', () => {
  it('is the inverse of the export mapping', () => {
    const back = fromPsdEffects(toPsdEffects(STYLES));
    expect(back.unsupported).toEqual([]);
    expect(back.approximated).toEqual([]);
    const { dropShadow, innerShadow, gradientOverlay } = back.styles;
    expect(dropShadow?.offsetX).toBeCloseTo(6, 0);
    expect(dropShadow?.offsetY).toBeCloseTo(10, 0);
    expect(innerShadow?.offsetX).toBeCloseTo(-2, 0);
    expect(innerShadow?.offsetY).toBeCloseTo(2, 0);
    expect(back.styles).toMatchObject({
      dropShadow: { enabled: true, color: '#102030', blur: 8, opacity: 0.5 },
      outerGlow: STYLES.outerGlow,
      stroke: STYLES.stroke,
      colorOverlay: STYLES.colorOverlay,
    });
    expect(gradientOverlay).toEqual(STYLES.gradientOverlay);
  });

  it('survives a full export and re-import through PsdHandler', async () => {
    const { blob } = PsdHandler.exportToBlob(32, 32, [rasterLayer('Card', STYLES)]);
    const parsed = await PsdHandler.parsePsd(await blob.arrayBuffer());
    const card = parsed.layers.find((l) => l.name === 'Card')!;
    expect(card.styles.stroke).toEqual(STYLES.stroke);
    expect(card.styles.outerGlow).toEqual(STYLES.outerGlow);
    expect(card.styles.dropShadow?.enabled).toBe(true);
    expect(card.styles.gradientOverlay?.colors).toEqual(STYLES.gradientOverlay!.colors);
    expect(parsed.warnings.join(' ')).not.toContain('Layer effects');
  });

  it('uses the global light angle when the effect asks for it', () => {
    const { styles } = fromPsdEffects(
      {
        dropShadow: [
          {
            enabled: true,
            present: true,
            useGlobalLight: true,
            angle: 0,
            distance: { units: 'Pixels', value: 10 },
            color: { r: 0, g: 0, b: 0 },
          },
        ],
      },
      { globalAngle: 90 }
    );
    // Light from straight above: the shadow falls straight down.
    expect(styles.dropShadow?.offsetX).toBeCloseTo(0, 5);
    expect(styles.dropShadow?.offsetY).toBeCloseTo(10, 5);
  });

  it('keeps effects switched off when the fx eye is off', () => {
    const { styles } = fromPsdEffects({ ...toPsdEffects(STYLES), disabled: true });
    for (const style of Object.values(styles)) expect(style?.enabled).toBe(false);
  });

  it('skips effects Photoshop does not list and names the ones it cannot draw', () => {
    const result = fromPsdEffects({
      dropShadow: [{ present: false, enabled: false }],
      bevel: { present: true, enabled: true },
      satin: { present: true, enabled: true },
      innerGlow: { present: true, enabled: false },
      stroke: [
        { present: true, enabled: true, position: 'inside', size: { units: 'Pixels', value: 4 }, color: { r: 255, g: 0, b: 0 } },
        { present: true, enabled: true, size: { units: 'Pixels', value: 2 }, color: { r: 0, g: 0, b: 0 } },
      ],
    });
    expect(result.styles.dropShadow).toBeUndefined();
    expect(result.styles.stroke).toMatchObject({ color: '#ff0000', size: 4 });
    expect(result.unsupported).toEqual(['1 extra stroke', 'bevel and emboss', 'satin']);
    expect(result.approximated).toEqual(['inside stroke (drawn outside)']);
  });

  it('warns about unsupported effects on import', async () => {
    const buffer = writePsd({
      width: 16,
      height: 16,
      children: [
        {
          name: 'Bevelled',
          left: 0,
          top: 0,
          right: 16,
          bottom: 16,
          imageData: { width: 16, height: 16, data: new Uint8ClampedArray(16 * 16 * 4).fill(255) },
          effects: {
            bevel: { present: true, enabled: true, showInDialog: true, size: { units: 'Pixels', value: 5 } },
            stroke: [
              {
                present: true,
                enabled: true,
                showInDialog: true,
                fillType: 'color',
                position: 'outside',
                size: { units: 'Pixels', value: 2 },
                color: { r: 10, g: 20, b: 30 },
                opacity: 1,
                blendMode: 'normal',
              },
            ],
          },
        },
      ],
    });
    const parsed = await PsdHandler.parsePsd(buffer);
    const layer = parsed.layers.find((l) => l.name === 'Bevelled')!;
    expect(layer.styles.stroke).toMatchObject({ color: '#0a141e', size: 2 });
    expect(parsed.warnings.join(' ')).toContain('not supported here and skipped: bevel and emboss');
  });

  it('reads colours in the models Photoshop writes', () => {
    expect(psdColorToHex({ r: 255, g: 128, b: 0 }, '#000000')).toBe('#ff8000');
    expect(psdColorToHex({ fr: 1, fg: 0, fb: 0.5 }, '#000000')).toBe('#ff0080');
    expect(psdColorToHex({ k: 255 }, '#ffffff')).toBe('#000000');
    expect(psdColorToHex(undefined, '#abcdef')).toBe('#abcdef');
  });
});
