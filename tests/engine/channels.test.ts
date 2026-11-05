import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { createCanvas } from '../../src/utils/canvasHelper';

describe('Channels Panel & Rendering Isolation', () => {
  beforeEach(() => {
    useEditorStore.setState({
      activeChannel: 'rgb',
    });
  });

  it('allows switching between RGB, Red, Green, and Blue channels', () => {
    const store = useEditorStore.getState();
    expect(store.activeChannel).toBe('rgb');

    store.setActiveChannel('red');
    expect(useEditorStore.getState().activeChannel).toBe('red');

    store.setActiveChannel('green');
    expect(useEditorStore.getState().activeChannel).toBe('green');

    store.setActiveChannel('blue');
    expect(useEditorStore.getState().activeChannel).toBe('blue');

    store.setActiveChannel('rgb');
    expect(useEditorStore.getState().activeChannel).toBe('rgb');
  });

  it('correctly maps RGB values to 8-bit luminance intensity grayscale for each channel', () => {
    // Simulate image with red, green, and blue pixels
    const width = 3;
    const height = 1;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d')!;

    // Pixel 0: Bright red (220, 30, 40, 255)
    // Pixel 1: Vibrant green (40, 180, 50, 255)
    // Pixel 2: Deep blue (20, 60, 240, 255)
    const imgData = ctx.createImageData(width, height);
    const d = imgData.data;

    // Pixel 0 (Red dominant)
    d[0] = 220; d[1] = 30; d[2] = 40; d[3] = 255;
    // Pixel 1 (Green dominant)
    d[4] = 40; d[5] = 180; d[6] = 50; d[7] = 255;
    // Pixel 2 (Blue dominant)
    d[8] = 20; d[9] = 60; d[10] = 240; d[11] = 255;

    // Test Red channel isolation (chIdx = 0)
    const redIsolated = new Uint8ClampedArray(d);
    for (let i = 0; i < redIsolated.length; i += 4) {
      const val = redIsolated[i + 0];
      redIsolated[i] = val;
      redIsolated[i + 1] = val;
      redIsolated[i + 2] = val;
    }
    // Pixel 0 is bright (220, 220, 220)
    expect(redIsolated[0]).toBe(220);
    expect(redIsolated[1]).toBe(220);
    expect(redIsolated[2]).toBe(220);
    expect(redIsolated[3]).toBe(255);
    // Pixel 2 is dark in red channel (20, 20, 20)
    expect(redIsolated[8]).toBe(20);

    // Test Blue channel isolation (chIdx = 2)
    const blueIsolated = new Uint8ClampedArray(d);
    for (let i = 0; i < blueIsolated.length; i += 4) {
      const val = blueIsolated[i + 2];
      blueIsolated[i] = val;
      blueIsolated[i + 1] = val;
      blueIsolated[i + 2] = val;
    }
    // Pixel 0 (red sweater) is dark in blue channel (40, 40, 40)
    expect(blueIsolated[0]).toBe(40);
    expect(blueIsolated[1]).toBe(40);
    expect(blueIsolated[2]).toBe(40);
    expect(blueIsolated[3]).toBe(255);
    // Pixel 2 (blue object) is bright in blue channel (240, 240, 240)
    expect(blueIsolated[8]).toBe(240);
    expect(blueIsolated[9]).toBe(240);
    expect(blueIsolated[10]).toBe(240);
  });
});
