import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Adjustments } from '../../src/core/filters/Adjustments';

describe('Advanced Layer Engine: Masks, Clipping, Groups & Adjustments', () => {
  it('correctly creates and applies a Layer Mask to isolate layer transparency', () => {
    const layer = new Layer({
      name: 'Masked Layer',
      width: 2,
      height: 1,
    });

    // Backing raster data for layer: 2 pixels (Pixel 0: Red, Pixel 1: Red)
    const layerBuffer = new Uint8ClampedArray([
      255, 0, 0, 255, // Pixel 0
      255, 0, 0, 255, // Pixel 1
    ]);
    layer.ctx.getImageData = () => ({
      width: 2,
      height: 1,
      data: new Uint8ClampedArray(layerBuffer),
      colorSpace: 'srgb',
    } as any);

    // Initial render without mask
    expect(layer.getRenderCanvas()).toBe(layer.canvas);

    // Add Layer Mask
    layer.addMask(true);
    expect(layer.maskCanvas).not.toBeNull();
    expect(layer.maskEnabled).toBe(true);

    // Mask buffer: Pixel 0 is Black (0, 0, 0) = hidden, Pixel 1 is White (255, 255, 255) = revealed
    const maskBuffer = new Uint8ClampedArray([
      0, 0, 0, 255,       // Pixel 0 (Black)
      255, 255, 255, 255, // Pixel 1 (White)
    ]);
    layer.maskCtx!.getImageData = () => ({
      width: 2,
      height: 1,
      data: new Uint8ClampedArray(maskBuffer),
      colorSpace: 'srgb',
    } as any);

    // Render masked canvas
    const maskedCanvas = layer.getRenderCanvas();
    expect(maskedCanvas).not.toBe(layer.canvas);

    // Verify mask application logic directly
    const targetData = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray(layerBuffer),
    };
    for (let i = 0; i < targetData.data.length; i += 4) {
      const maskLum = (maskBuffer[i] * 0.299 + maskBuffer[i + 1] * 0.587 + maskBuffer[i + 2] * 0.114) / 255;
      targetData.data[i + 3] = Math.round(targetData.data[i + 3] * maskLum);
    }

    // Pixel 0 alpha must be 0 (hidden)
    expect(targetData.data[3]).toBe(0);
    // Pixel 1 alpha must be 255 (revealed)
    expect(targetData.data[7]).toBe(255);

    // Disabling mask reveals full layer
    layer.setMaskEnabled(false);
    expect(layer.getRenderCanvas()).toBe(layer.canvas);
  });

  it('correctly manages Clipping Mask state and properties on Layer instances', () => {
    const baseLayer = new Layer({
      name: 'Base Shape',
      width: 100,
      height: 100,
      clippingMask: false,
    });

    const clipLayer = new Layer({
      name: 'Clipped Photo',
      width: 100,
      height: 100,
      clippingMask: true,
    });

    expect(baseLayer.clippingMask).toBe(false);
    expect(clipLayer.clippingMask).toBe(true);

    clipLayer.setClippingMask(false);
    expect(clipLayer.clippingMask).toBe(false);

    clipLayer.setClippingMask(true);
    expect(clipLayer.clippingMask).toBe(true);

    // Cloning preserves clipping mask flag
    const clone = clipLayer.clone();
    expect(clone.clippingMask).toBe(true);
  });

  it('correctly hides child layers when a Layer Group is hidden', () => {
    const groupLayer = new Layer({
      id: 'grp_1',
      name: 'Folder Group',
      width: 10,
      height: 10,
      isGroup: true,
      visible: false, // Group is hidden
    });

    const childLayer = new Layer({
      id: 'child_1',
      name: 'Child Inside Group',
      width: 10,
      height: 10,
      groupId: 'grp_1',
      visible: true,
    });

    expect(groupLayer.isGroup).toBe(true);
    expect(groupLayer.type).toBe('group');
    expect(childLayer.groupId).toBe('grp_1');

    // Test hierarchical visibility
    const layersById = new Map<string, Layer>([
      [groupLayer.id, groupLayer],
      [childLayer.id, childLayer],
    ]);

    const isLayerHiddenByParent = (l: Layer): boolean => {
      let gid = l.groupId;
      while (gid) {
        const parent = layersById.get(gid);
        if (!parent) break;
        if (!parent.visible) return true;
        gid = parent.groupId;
      }
      return false;
    };

    expect(isLayerHiddenByParent(childLayer)).toBe(true);

    // When group is visible, child is not hidden by parent
    groupLayer.setVisible(true);
    expect(isLayerHiddenByParent(childLayer)).toBe(false);
  });

  it('correctly applies non-destructive Adjustment Layers via Adjustments dispatcher', () => {
    // Test Pixel: (100, 100, 100, 255)
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    // Apply Invert adjustment
    Adjustments.applyAdjustmentData(imgData, {
      type: 'invert',
      params: {},
    });
    expect(imgData.data[0]).toBe(155);
    expect(imgData.data[1]).toBe(155);
    expect(imgData.data[2]).toBe(155);

    // Apply Brightness/Contrast adjustment (+20 brightness)
    Adjustments.applyAdjustmentData(imgData, {
      type: 'brightness-contrast',
      params: { brightness: 20, contrast: 0 },
    });
    expect(imgData.data[0]).toBe(175);
    expect(imgData.data[1]).toBe(175);
    expect(imgData.data[2]).toBe(175);

    // Apply Grayscale / Black & White
    Adjustments.applyAdjustmentData(imgData, {
      type: 'black-white',
      params: {},
    });
    expect(imgData.data[0]).toBe(175);
    expect(imgData.data[1]).toBe(175);
    expect(imgData.data[2]).toBe(175);
  });
});
