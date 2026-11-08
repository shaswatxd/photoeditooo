import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';

describe('Advanced Color Grading & Adjustments Engine', () => {
  function makeTestImageData(r = 128, g = 128, b = 128, a = 255): ImageData {
    const data = new Uint8ClampedArray(16); // 2x2
    for (let i = 0; i < 16; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
    return { width: 2, height: 2, data } as unknown as ImageData;
  }

  it('adjusts whites, blacks, clarity, and gamma in applyProAdjustments', () => {
    // 1. Whites test on highlight pixel
    const imgWhite = makeTestImageData(200, 200, 200);
    Adjustments.applyProAdjustments(imgWhite, { whites: 50 });
    expect(imgWhite.data[0]).toBeGreaterThan(200);

    // 2. Blacks test on shadow pixel
    const imgBlack = makeTestImageData(50, 50, 50);
    Adjustments.applyProAdjustments(imgBlack, { blacks: -50 });
    expect(imgBlack.data[0]).toBeLessThan(50);

    // 3. Gamma test
    const imgGamma = makeTestImageData(128, 128, 128);
    Adjustments.applyProAdjustments(imgGamma, { gamma: 2.0 });
    // Gamma 2.0 brightens (pow(128/255, 0.5) * 255 > 128)
    expect(imgGamma.data[0]).toBeGreaterThan(128);

    // 4. Clarity test on midtones
    const imgClarity = makeTestImageData(140, 140, 140);
    Adjustments.applyProAdjustments(imgClarity, { clarity: 60 });
    expect(imgClarity.data[0]).toBeGreaterThan(140);
  });

  it('applies Color Balance across tones with luminosity preservation', () => {
    const img = makeTestImageData(128, 128, 128);
    Adjustments.applyColorBalance(
      img,
      { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
      { cyanRed: 40, magentaGreen: -20, yellowBlue: -30 }, // More red, less green, more yellow
      { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
      true
    );

    // Red increased
    expect(img.data[0]).toBeGreaterThan(128);
    // Blue decreased (yellow increased)
    expect(img.data[2]).toBeLessThan(128);
  });

  it('recombines channels with Channel Mixer and handles monochrome', () => {
    // Custom RGB mix: Swap red and blue
    const img = makeTestImageData(200, 100, 50);
    Adjustments.applyChannelMixer(img, {
      red: { r: 0, g: 0, b: 100 },
      green: { r: 0, g: 100, b: 0 },
      blue: { r: 100, g: 0, b: 0 },
    });
    expect(img.data[0]).toBe(50);  // New red is old blue
    expect(img.data[1]).toBe(100); // New green is old green
    expect(img.data[2]).toBe(200); // New blue is old red

    // Monochrome mode
    const imgMono = makeTestImageData(200, 100, 50);
    Adjustments.applyChannelMixer(imgMono, {
      monochrome: true,
      mono: { r: 50, g: 50, b: 0, constant: 0 },
    });
    expect(imgMono.data[0]).toBe(150); // (200*0.5 + 100*0.5)
    expect(imgMono.data[1]).toBe(150);
    expect(imgMono.data[2]).toBe(150);
  });

  it('applies Selective Color adjustments based on color ranges', () => {
    // Saturated Red pixel: R=240, G=20, B=20
    const img = makeTestImageData(240, 20, 20);
    Adjustments.applySelectiveColor(
      img,
      {
        reds: { cyan: 50, magenta: 0, yellow: 0, black: 0 }, // Increase cyan (reduce red)
      },
      false
    );
    expect(img.data[0]).toBeLessThan(240);
  });

  it('maps pixel luminance using Gradient Map', () => {
    // Dark pixel (L ~ 0) and Bright pixel (L ~ 255)
    const img = makeTestImageData(0, 0, 0);
    Adjustments.applyGradientMap(img, [
      { offset: 0, color: '#ff0000' }, // Dark maps to pure red
      { offset: 1, color: '#00ff00' }, // Light maps to pure green
    ]);
    expect(img.data[0]).toBe(255);
    expect(img.data[1]).toBe(0);
    expect(img.data[2]).toBe(0);

    const imgBright = makeTestImageData(255, 255, 255);
    Adjustments.applyGradientMap(imgBright, [
      { offset: 0, color: '#ff0000' },
      { offset: 1, color: '#00ff00' },
    ]);
    expect(imgBright.data[0]).toBe(0);
    expect(imgBright.data[1]).toBe(255);
    expect(imgBright.data[2]).toBe(0);
  });

  it('parses .cube 3D LUT files and interpolates trilinearly', () => {
    const cubeText = `
# Sample 2x2x2 identity cube LUT
TITLE "TestIdentity"
LUT_3D_SIZE 2
0.0 0.0 0.0
1.0 0.0 0.0
0.0 1.0 0.0
1.0 1.0 0.0
0.0 0.0 1.0
1.0 0.0 1.0
0.0 1.0 1.0
1.0 1.0 1.0
`;
    const lut = Adjustments.parseCubeLUT(cubeText);
    expect(lut).not.toBeNull();
    expect(lut?.size).toBe(2);
    expect(lut?.title).toBe('TestIdentity');

    const img = makeTestImageData(128, 128, 128);
    Adjustments.apply3DLUT(img, lut!);
    // Identity 3D LUT should keep midtones around 128
    expect(img.data[0]).toBeCloseTo(128, -1);
    expect(img.data[1]).toBeCloseTo(128, -1);
    expect(img.data[2]).toBeCloseTo(128, -1);
  });
});
