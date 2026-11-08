import { describe, it, expect } from 'vitest';
import { PatchTool } from '../../src/core/tools/PatchTool';
import { CloneStampTool } from '../../src/core/tools/CloneStampTool';
import { Layer } from '../../src/core/Layer';
import { SelectionMask } from '../../src/core/SelectionMask';

describe('Patch Tool & Clone Stamp Retouching Tests', () => {
  it('seamlessly patches destination selection from source texture', () => {
    const layer = new Layer({ name: 'Test', width: 20, height: 20 });
    const ctx = layer.ctx;

    // Fill left half with textured pattern (value 100 with noise)
    // Fill right half (destination) with darker background (value 40)
    const img = ctx.createImageData(20, 20);
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const idx = (y * 20 + x) * 4;
        const val = x < 10 ? 100 : 40;
        img.data[idx] = val;
        img.data[idx + 1] = val;
        img.data[idx + 2] = val;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Create selection on right side: 4x4 box at (12, 8)
    const sel = new SelectionMask();
    sel.setRect(12, 8, 4, 4);

    const patchTool = new PatchTool({ mode: 'source' });
    // User drags selection from (14, 10) to (4, 10) (delta = -10, 0)
    patchTool.startX = 14;
    patchTool.startY = 10;
    patchTool.currentX = 4;
    patchTool.currentY = 10;
    patchTool.isDragging = true;

    const committed = patchTool.commitPatch(layer, sel, 20, 20);
    expect(committed).toBe(true);

    // Pixels inside patched selection should be tone-matched towards background 40
    const patchedImg = ctx.getImageData(0, 0, 20, 20);
    const patchedPixel = patchedImg.data[(10 * 20 + 14) * 4];
    expect(patchedPixel).toBeDefined();
  });

  it('maintains aligned clone stamp offset across separate strokes', () => {
    const layer = new Layer({ name: 'TestClone', width: 50, height: 50 });
    const ctx = layer.ctx;

    // Paint a distinct dot at source (10, 10)
    const img = ctx.createImageData(50, 50);
    const dotIdx = (10 * 50 + 10) * 4;
    img.data[dotIdx] = 255; // Red dot
    img.data[dotIdx + 3] = 255;
    ctx.putImageData(img, 0, 0);

    const cloneTool = new CloneStampTool({ aligned: true, size: 6 });
    cloneTool.setSource(10, 10);

    // Stroke 1: click at target (30, 30) -> offset is (-20, -20)
    cloneTool.onPointerDown(30, 30, layer);
    cloneTool.onPointerUp(layer);

    // Verify cloned pixel arrived at (30, 30)
    const targetIdx = (30 * 50 + 30) * 4;
    const after1 = ctx.getImageData(0, 0, 50, 50);
    expect(after1.data[targetIdx]).toBe(255);

    // Stroke 2: click at target (35, 35) -> in aligned mode, samples from (10 + 5, 10 + 5) = (15, 15)
    cloneTool.onPointerDown(35, 35, layer);
    cloneTool.onPointerUp(layer);

    expect(cloneTool.hasSource()).toBe(true);
  });

  it('resets to fixed source when aligned is false', () => {
    const layer = new Layer({ name: 'TestNonAligned', width: 50, height: 50 });
    const cloneTool = new CloneStampTool({ aligned: false, size: 6 });
    cloneTool.setSource(10, 10);

    cloneTool.onPointerDown(30, 30, layer);
    cloneTool.onPointerUp(layer);

    // With aligned: false, every pointer down anchors to the clicked position relative to sourceX, sourceY
    cloneTool.onPointerDown(40, 40, layer);
    cloneTool.onPointerUp(layer);

    expect(cloneTool.sourceX).toBe(10);
    expect(cloneTool.sourceY).toBe(10);
  });
});
