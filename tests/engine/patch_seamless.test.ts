import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SelectionMask } from '../../src/core/SelectionMask';
import { PatchTool } from '../../src/core/tools/PatchTool';

describe('patch tool blends seamlessly', () => {
  it('matches both edges when the light changes across the patch', () => {
    const W = 80, H = 40;
    const layer = new Layer({ name: 'L', width: W, height: H });
    const img = layer.ctx.createImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        // Left half: flat 100. Right half: light rising from 60 to 200.
        const v = x < 40 ? 100 : 60 + ((x - 40) / 39) * 140;
        img.data.set([v, v, v, 255], (y * W + x) * 4);
      }
    layer.ctx.putImageData(img, 0, 0);

    const sel = new SelectionMask();
    sel.setRect(50, 12, 20, 16); // destination, in the lit half
    const tool = new PatchTool({ mode: 'source' });
    tool.startX = 60;
    tool.startY = 20;
    tool.currentX = 20; // source taken from the flat half
    tool.currentY = 20;
    tool.isDragging = true;
    expect(tool.commitPatch(layer, sel, W, H)).toBe(true);

    const out = layer.ctx.getImageData(0, 0, W, H).data;
    const at = (x: number, y: number) => out[(y * W + x) * 4];
    // Step across the left and right edges of the patch, mid-height.
    const leftJump = Math.abs(at(50, 20) - at(49, 20));
    const rightJump = Math.abs(at(69, 20) - at(70, 20));
    expect(leftJump).toBeLessThan(8);
    expect(rightJump).toBeLessThan(8);
  });
});
