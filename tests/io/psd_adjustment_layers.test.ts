import { describe, it, expect } from 'vitest';
import { readPsd } from 'ag-psd';
import { Layer } from '../../src/core/Layer';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import {
  toPsdAdjustment,
  fromPsdAdjustment,
  lutToCurvePoints,
  curvePointsToLut,
} from '../../src/core/io/psdAdjustments';
import { AdjustmentData } from '../../src/types/editor';

function adjustmentLayer(name: string, data: AdjustmentData): Layer {
  return new Layer({
    name,
    width: 32,
    height: 32,
    type: 'adjustment',
    adjustment: data,
  });
}

function rasterLayer(name = 'photo'): Layer {
  const layer = new Layer({ name, width: 32, height: 32 });
  const img = layer.ctx.createImageData(32, 32);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 200;
    img.data[i + 1] = 40;
    img.data[i + 2] = 128;
    img.data[i + 3] = 255;
  }
  layer.ctx.putImageData(img, 0, 0);
  return layer;
}

/** Exports and reads the PSD back through ag-psd, as Photoshop would. */
async function roundTrip(layers: Layer[]) {
  const { blob, warnings } = PsdHandler.exportToBlob(32, 32, layers);
  const buffer = await blob.arrayBuffer();
  const psd = readPsd(buffer, { skipThumbnail: true });
  return { psd, buffer, warnings };
}

describe('PSD adjustment-layer export', () => {
  it('writes brightness/contrast as a real PSD adjustment layer', async () => {
    const adj = adjustmentLayer('Bright', {
      type: 'brightness-contrast',
      params: { brightness: 25, contrast: -10 },
    });
    const { psd, warnings } = await roundTrip([rasterLayer(), adj]);

    const node = psd.children!.find((c) => c.name === 'Bright');
    expect(node).toBeDefined();
    expect(node!.adjustment).toMatchObject({
      type: 'brightness/contrast',
      brightness: 25,
      contrast: -10,
    });
    // No pixels of its own: Photoshop flags it as appearance-only.
    expect(node!.canvas).toBeUndefined();
    expect(warnings.some((w) => w.includes('editable Photoshop adjustment layers'))).toBe(true);
  });

  it('writes levels with the four points and the gamma', async () => {
    const adj = adjustmentLayer('Levels', {
      type: 'levels',
      params: { inBlack: 12, inGamma: 1.4, inWhite: 233, outBlack: 5, outWhite: 250 },
    });
    const { psd } = await roundTrip([rasterLayer(), adj]);

    const node = psd.children!.find((c) => c.name === 'Levels')!;
    const adjLayer = node.adjustment as any;
    expect(adjLayer.type).toBe('levels');
    expect(adjLayer.channels[0]).toMatchObject({
      shadowInput: 12,
      midtoneInput: 1.4,
      highlightInput: 233,
      shadowOutput: 5,
      highlightOutput: 250,
    });
  });

  it('writes hue/saturation, invert, threshold and posterize', async () => {
    const layers = [
      rasterLayer(),
      adjustmentLayer('HueSat', { type: 'hue-saturation', params: { hue: 45, saturation: -30 } }),
      adjustmentLayer('Inv', { type: 'invert', params: {} }),
      adjustmentLayer('Thr', { type: 'threshold', params: { threshold: 96 } }),
      adjustmentLayer('Post', { type: 'posterize', params: { levels: 5 } }),
    ];
    const { psd } = await roundTrip(layers);
    const byName = new Map(psd.children!.map((c) => [c.name, c.adjustment as any]));

    expect(byName.get('HueSat')).toMatchObject({
      type: 'hue/saturation',
      master: { hue: 45, saturation: -30 },
    });
    expect(byName.get('Inv')).toMatchObject({ type: 'invert' });
    expect(byName.get('Thr')).toMatchObject({ type: 'threshold', level: 96 });
    expect(byName.get('Post')).toMatchObject({ type: 'posterize', levels: 5 });
  });

  it('writes curves from a lookup table as control points', async () => {
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = Math.min(255, Math.round(i * 0.6 + 40));
    const adj = adjustmentLayer('Curve', { type: 'curves', params: { masterLut: lut } });

    const { psd } = await roundTrip([rasterLayer(), adj]);
    const curve = psd.children!.find((c) => c.name === 'Curve')!.adjustment as any;

    expect(curve.type).toBe('curves');
    const points = curve.channels[0];
    expect(points.length).toBe(17);
    expect(points[0]).toMatchObject({ input: 0 });
    expect(points[16]).toMatchObject({ input: 255 });
    // The reference LUT is affine, so the sampled curve tracks it closely.
    expect(Math.abs(points[8].output - lut[128])).toBeLessThanOrEqual(2);
  });

  it('keeps black & white but says the mix is not ours', async () => {
    const adj = adjustmentLayer('BW', { type: 'black-white', params: {} });
    const { psd, warnings } = await roundTrip([rasterLayer(), adj]);

    expect(psd.children!.find((c) => c.name === 'BW')!.adjustment).toMatchObject({
      type: 'black & white',
    });
    expect(warnings.some((w) => w.includes('default mix'))).toBe(true);
  });

  it('refuses sepia with a warning instead of writing something different', async () => {
    const adj = adjustmentLayer('Sepia', { type: 'sepia', params: {} });
    const { psd, warnings } = await roundTrip([rasterLayer(), adj]);

    expect(psd.children!.some((c) => c.name === 'Sepia')).toBe(false);
    expect(warnings.some((w) => w.includes('Sepia') && w.includes('no Photoshop adjustment-layer equivalent'))).toBe(
      true
    );
  });

  it('bakes smart filters but says so instead of dropping them silently', async () => {
    const filtered = rasterLayer('filtered');
    filtered.addFilter({
      id: 'fx_1',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
      enabled: true,
      name: 'Posterize',
    });

    const { psd, warnings } = await roundTrip([filtered]);
    const node = psd.children!.find((c) => c.name === 'filtered')!;

    // A smart filter cannot be written as a PSD smart filter, so the layer is
    // still a plain raster with its pixels intact…
    expect(node.canvas).toBeDefined();
    expect(node.adjustment).toBeUndefined();
    // …and the user is told exactly what happened.
    expect(warnings.some((w) => w.includes('smart filters') && w.includes('Posterize'))).toBe(true);
    expect(warnings.some((w) => w.includes('baked into the pixels'))).toBe(true);
  });

  it('keeps adjustment layers inside their group', async () => {
    const group = new Layer({ name: 'Group', width: 32, height: 32, isGroup: true, type: 'group' });
    const adj = adjustmentLayer('Inner', {
      type: 'brightness-contrast',
      params: { brightness: 5, contrast: 5 },
    });
    adj.groupId = group.id;
    const { psd } = await roundTrip([rasterLayer(), group, adj]);

    const groupNode = psd.children!.find((c) => c.name === 'Group')!;
    expect(groupNode.children?.some((c) => c.name === 'Inner')).toBe(true);
  });
});

describe('PSD adjustment-layer import', () => {
  it('round-trips every supported type back into an editable adjustment layer', async () => {
    const layers = [
      rasterLayer(),
      adjustmentLayer('Bright', {
        type: 'brightness-contrast',
        params: { brightness: 25, contrast: -10 },
      }),
      adjustmentLayer('Levels', {
        type: 'levels',
        params: { inBlack: 12, inGamma: 1.4, inWhite: 233, outBlack: 5, outWhite: 250 },
      }),
      adjustmentLayer('HueSat', { type: 'hue-saturation', params: { hue: 45, saturation: -30 } }),
      adjustmentLayer('Inv', { type: 'invert', params: {} }),
      adjustmentLayer('Thr', { type: 'threshold', params: { threshold: 96 } }),
      adjustmentLayer('Post', { type: 'posterize', params: { levels: 5 } }),
    ];
    const { buffer } = await roundTrip(layers);

    const imported = await PsdHandler.parsePsd(buffer);
    const byName = new Map(imported.layers.map((l) => [l.name, l]));

    expect(byName.get('photo')?.type).toBe('raster');

    const bright = byName.get('Bright')!;
    expect(bright.type).toBe('adjustment');
    expect(bright.adjustment).toMatchObject({
      type: 'brightness-contrast',
      params: { brightness: 25, contrast: -10 },
    });

    const levels = byName.get('Levels')!;
    expect(levels.adjustment?.params).toMatchObject({
      inBlack: 12,
      inGamma: 1.4,
      inWhite: 233,
      outBlack: 5,
      outWhite: 250,
    });

    expect(byName.get('HueSat')?.adjustment).toMatchObject({
      type: 'hue-saturation',
      params: { hue: 45, saturation: -30 },
    });
    expect(byName.get('Inv')?.adjustment?.type).toBe('invert');
    expect(byName.get('Thr')?.adjustment?.params).toMatchObject({ threshold: 96 });
    expect(byName.get('Post')?.adjustment?.params).toMatchObject({ levels: 5 });
  });

  it('restores curves as control points the compositor can apply', async () => {
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = Math.min(255, Math.round(i * 0.6 + 40));
    const { buffer } = await roundTrip([
      rasterLayer(),
      adjustmentLayer('Curve', { type: 'curves', params: { masterLut: lut } }),
    ]);

    const imported = await PsdHandler.parsePsd(buffer);
    const curve = imported.layers.find((l) => l.name === 'Curve')!;
    expect(curve.type).toBe('adjustment');
    expect(curve.adjustment?.type).toBe('curves');
    const points = curve.adjustment?.params.points as { x: number; y: number }[];
    expect(points.length).toBeGreaterThan(1);

    // The compositor path builds a LUT from the points when masterLut is absent.
    const rebuilt = curvePointsToLut(points.map((p) => ({ input: p.x, output: p.y })));
    expect(Math.abs(rebuilt[128] - lut[128])).toBeLessThanOrEqual(3);
  });
});

describe('Curve point ↔ LUT helpers', () => {
  it('samples a monotonic LUT without losing its endpoints', () => {
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = 255 - i;
    const points = lutToCurvePoints(lut);
    expect(points[0]).toEqual({ input: 0, output: 255 });
    expect(points[points.length - 1]).toEqual({ input: 255, output: 0 });
  });

  it('rebuilds an identity curve from two points', () => {
    const lut = curvePointsToLut([
      { input: 0, output: 0 },
      { input: 255, output: 255 },
    ]);
    expect(lut[0]).toBe(0);
    expect(lut[128]).toBe(128);
    expect(lut[255]).toBe(255);
  });

  it('maps an unsupported adjustment type to a warning, not a wrong layer', () => {
    const result = toPsdAdjustment({ type: 'sepia', params: {} });
    expect(result.adjustment).toBeNull();
    expect(result.warning).toContain('Sepia');
  });

  it('maps an unsupported PSD adjustment to null with a warning', () => {
    const result = fromPsdAdjustment({ type: 'vibrance', vibrance: 20 } as any);
    expect(result.data).toBeNull();
    expect(result.warning).toContain('vibrance');
  });
});
