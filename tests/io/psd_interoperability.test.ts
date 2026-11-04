import { describe, it, expect } from 'vitest';
import {
  PsdHandler,
  canvasToPsdBlendMode,
  psdToCanvasBlendMode,
} from '../../src/core/io/PsdHandler';
import { writePsd, Psd } from 'ag-psd';
import { Layer } from '../../src/core/Layer';
import { BlendMode } from '../../src/types/editor';

describe('Phase 5: PSD Import/Export Interoperability', () => {
  it('correctly maps Canvas 2D blend modes to Photoshop/ag-psd strings and back', () => {
    const testCases: [BlendMode, string][] = [
      ['source-over', 'normal'],
      ['color-dodge', 'color dodge'],
      ['color-burn', 'color burn'],
      ['hard-light', 'hard light'],
      ['soft-light', 'soft light'],
      ['multiply', 'multiply'],
      ['screen', 'screen'],
      ['overlay', 'overlay'],
      ['darken', 'darken'],
      ['lighten', 'lighten'],
      ['difference', 'difference'],
      ['exclusion', 'exclusion'],
    ];

    for (const [canvasMode, psdMode] of testCases) {
      expect(canvasToPsdBlendMode(canvasMode)).toBe(psdMode);
      expect(psdToCanvasBlendMode(psdMode)).toBe(canvasMode);
    }

    // Pass through mode maps to source-over
    expect(psdToCanvasBlendMode('pass through')).toBe('source-over');
    expect(psdToCanvasBlendMode(undefined)).toBe('source-over');
    expect(psdToCanvasBlendMode('unrecognized-mode')).toBe('source-over');
  });

  it('rejects invalid or truncated PSD buffers with descriptive errors', async () => {
    // Truncated buffer
    const smallBuffer = new ArrayBuffer(10);
    await expect(PsdHandler.parsePsd(smallBuffer)).rejects.toThrow('buffer is truncated');

    // Wrong signature (not '8BPS')
    const badSigBuffer = new Uint8Array(30);
    badSigBuffer[0] = 65; // 'A'
    badSigBuffer[1] = 66; // 'B'
    badSigBuffer[2] = 67; // 'C'
    badSigBuffer[3] = 68; // 'D'
    await expect(PsdHandler.parsePsd(badSigBuffer.buffer)).rejects.toThrow(
      'Invalid PSD file signature "ABCD"'
    );
  });

  it('exports PSD with layer blend modes and successfully re-imports with full fidelity', async () => {
    const l1 = new Layer({
      name: 'Base Layer',
      width: 100,
      height: 100,
      blendMode: 'source-over',
      opacity: 1.0,
      visible: true,
    });

    const l2 = new Layer({
      name: 'Multiply Shadow',
      width: 100,
      height: 100,
      blendMode: 'multiply',
      opacity: 0.75,
      visible: true,
    });

    const l3 = new Layer({
      name: 'Color Dodge Glow',
      width: 100,
      height: 100,
      blendMode: 'color-dodge',
      opacity: 0.5,
      visible: false,
    });

    // Write PSD in-memory
    const psdData: Psd = {
      width: 100,
      height: 100,
      children: [
        {
          name: l1.name,
          left: 0,
          top: 0,
          right: 100,
          bottom: 100,
          opacity: l1.opacity,
          hidden: !l1.visible,
          blendMode: canvasToPsdBlendMode(l1.blendMode),
        },
        {
          name: l2.name,
          left: 0,
          top: 0,
          right: 100,
          bottom: 100,
          opacity: l2.opacity,
          hidden: !l2.visible,
          blendMode: canvasToPsdBlendMode(l2.blendMode),
        },
        {
          name: l3.name,
          left: 0,
          top: 0,
          right: 100,
          bottom: 100,
          opacity: l3.opacity,
          hidden: !l3.visible,
          blendMode: canvasToPsdBlendMode(l3.blendMode),
        },
      ],
    };

    const psdBuffer = writePsd(psdData);
    const parsed = await PsdHandler.parsePsd(psdBuffer);

    expect(parsed.width).toBe(100);
    expect(parsed.height).toBe(100);
    expect(parsed.layers.length).toBe(3);

    // Layer 1
    expect(parsed.layers[0].name).toBe('Base Layer');
    expect(parsed.layers[0].blendMode).toBe('source-over');
    expect(parsed.layers[0].opacity).toBe(1.0);
    expect(parsed.layers[0].visible).toBe(true);

    // Layer 2
    expect(parsed.layers[1].name).toBe('Multiply Shadow');
    expect(parsed.layers[1].blendMode).toBe('multiply');
    expect(parsed.layers[1].opacity).toBeCloseTo(0.75, 1);
    expect(parsed.layers[1].visible).toBe(true);

    // Layer 3
    expect(parsed.layers[2].name).toBe('Color Dodge Glow');
    expect(parsed.layers[2].blendMode).toBe('color-dodge');
    expect(parsed.layers[2].opacity).toBeCloseTo(0.5, 1);
    expect(parsed.layers[2].visible).toBe(false);
  });

  it('recursively flattens PSD group hierarchies into nested layer names', async () => {
    const psdWithGroups: Psd = {
      width: 200,
      height: 200,
      children: [
        {
          name: 'Hero Art Folder',
          children: [
            {
              name: 'Character',
              left: 10,
              top: 10,
              right: 100,
              bottom: 100,
              blendMode: 'normal',
            },
            {
              name: 'SubGroup',
              children: [
                {
                  name: 'Weapon FX',
                  left: 20,
                  top: 20,
                  right: 80,
                  bottom: 80,
                  blendMode: 'screen',
                },
              ],
            },
          ],
        },
      ],
    };

    const buffer = writePsd(psdWithGroups);
    const parsed = await PsdHandler.parsePsd(buffer);

    expect(parsed.layers.length).toBe(2);
    expect(parsed.layers[0].name).toBe('Hero Art Folder / Character');
    expect(parsed.layers[0].blendMode).toBe('source-over');
    expect(parsed.layers[1].name).toBe('Hero Art Folder / SubGroup / Weapon FX');
    expect(parsed.layers[1].blendMode).toBe('screen');
  });
});
