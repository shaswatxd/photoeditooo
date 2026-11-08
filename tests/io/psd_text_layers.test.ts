import { describe, it, expect } from 'vitest';
import { writePsd, readPsd } from 'ag-psd';
import { textDataFromPsd } from '../../src/core/io/psdText';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import { Layer } from '../../src/core/Layer';

const textLayer = (overrides: Record<string, unknown> = {}) =>
  ({
    text: {
      text: 'Hello\rWorld\r',
      style: {
        fontSize: 48,
        font: { name: 'ArialMT' },
        fillColor: { r: 12, g: 34, b: 56 },
      },
      ...overrides,
    },
  }) as any;

describe('PSD text → editable text layer', () => {
  it('keeps content, size, family and colour', () => {
    const { data, warning } = textDataFromPsd(textLayer().text);

    expect(warning).toBeNull();
    expect(data).toMatchObject({
      text: 'Hello\nWorld',
      fontSize: 48,
      fontFamily: 'Arial',
      color: '#0c2238',
    });
  });

  it('reads float RGB, tracking, leading, weight and alignment', () => {
    const { data } = textDataFromPsd({
      text: 'Title',
      style: {
        fontSize: 40,
        font: { name: 'HelveticaNeue-Bold' },
        fillColor: { fr: 1, fg: 0, fb: 0 },
        tracking: 50,
        autoLeading: false,
        leading: 52,
      },
      paragraphStyle: { justification: 'center' },
    } as any);

    expect(data).toMatchObject({
      text: 'Title',
      fontFamily: 'Helvetica Neue Bold',
      color: '#ff0000',
      bold: true,
      align: 'center',
      // 50/1000 em at 40 px = 2 px
      letterSpacing: 2,
      lineHeight: 52,
    });
  });

  it('converts a CMYK fill instead of dropping to white', () => {
    const { data } = textDataFromPsd({
      text: 'Ink',
      style: { fontSize: 20, fillColor: { c: 0, m: 100, y: 100, k: 0 } },
    } as any);

    expect(data?.color).toBe('#ff0000');
  });

  it('reports what it had to flatten', () => {
    const { data, warning } = textDataFromPsd({
      text: 'Mixed',
      style: { fontSize: 24 },
      styleRuns: [{ length: 2, style: {} }, { length: 3, style: {} }],
      warp: { style: 'arc', value: 40 },
    } as any);

    expect(data).not.toBeNull();
    expect(warning).toContain('mixed character styles');
    expect(warning).toContain('warped text');
  });

  it('refuses an empty text layer', () => {
    const result = textDataFromPsd({ text: '   ' } as any);
    expect(result.data).toBeNull();
    expect(result.warning).toContain('no text content');
  });

  it('imports a written PSD as an editable text layer, not pixels', async () => {
    const psd = {
      width: 64,
      height: 64,
      children: [
        {
          name: 'Headline',
          text: {
            text: 'Hi\r',
            transform: [1, 0, 0, 1, 8, 20],
            style: {
              fontSize: 24,
              font: { name: 'ArialMT' },
              fillColor: { r: 255, g: 255, b: 255 },
            },
          },
          left: 0,
          top: 0,
          right: 64,
          bottom: 64,
        },
      ],
    } as any;

    const buffer = writePsd(psd);
    const readBack = readPsd(buffer, { skipThumbnail: true });
    // Guard: if ag-psd cannot round-trip text, the rest of this test is moot.
    expect(readBack.children?.[0]?.text?.text).toBeTruthy();

    const imported = await PsdHandler.parsePsd(buffer);
    const layer = imported.layers.find((l) => l.name === 'Headline') as Layer;

    expect(layer).toBeDefined();
    expect(layer.type).toBe('text');
    expect(layer.textData?.text).toBe('Hi');
    expect(layer.textData?.fontSize).toBe(24);
    // Still rasterised for display, but the editable description survives.
    expect(layer.canvas.width).toBeGreaterThan(0);
    expect(imported.warnings.some((w) => w.includes('editable text'))).toBe(true);
    expect(imported.warnings.some((w) => w.includes('rasterized'))).toBe(false);
  });
});
