import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { clampDimensions, sanitizeFilename, safeHexColor } from '../../src/utils/canvasHelper';

describe('QA Full System Audit - Store & UI Operations', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({
      name: 'Audit-Canvas',
      width: 400,
      height: 300,
      fillWhite: true,
    });
  });

  describe('Canvas Safety & Sanitization Helpers', () => {
    it('clamps negative, zero, and extreme dimensions safely', () => {
      expect(clampDimensions(-10, 0)).toEqual({ width: 1, height: 1 });
      expect(clampDimensions(1920, 1080)).toEqual({ width: 1920, height: 1080 });
      // Clamping extreme dimensions that exceed maximum area
      const clamped = clampDimensions(100000, 100000);
      expect(clamped.width * clamped.height).toBeLessThanOrEqual(67108864);
      expect(clamped.width).toBeLessThanOrEqual(16384);
      expect(clamped.height).toBeLessThanOrEqual(16384);
    });

    it('sanitizes malicious filenames against path traversal and illegal chars', () => {
      expect(sanitizeFilename('../../../evil.png')).toBe('evil.png');
      expect(sanitizeFilename('my*test:doc?.psd')).toBe('my_test_doc_.psd');
      expect(sanitizeFilename('   ')).toBe('export');
      expect(sanitizeFilename('NormalProject')).toBe('NormalProject');
    });

    it('normalizes hex colors and rejects unsafe strings', () => {
      expect(safeHexColor('#fff')).toBe('#ffffff');
      expect(safeHexColor('#123456')).toBe('#123456');
      expect(safeHexColor('invalid', '#000000')).toBe('#000000');
      expect(safeHexColor('', '#3b82f6')).toBe('#3b82f6');
      expect(safeHexColor(undefined, '#ffffff')).toBe('#ffffff');
    });
  });

  describe('Modal Lifecycle & State Transitions', () => {
    it('opens and closes standard dialog modals', () => {
      const store = useEditorStore.getState();
      expect(store.modalOpen).toBeNull();

      store.openModal('new-doc');
      expect(useEditorStore.getState().modalOpen).toBe('new-doc');

      store.openModal('canvas-size');
      expect(useEditorStore.getState().modalOpen).toBe('canvas-size');

      store.openModal('adjustments');
      expect(useEditorStore.getState().modalOpen).toBe('adjustments');

      store.openModal(null);
      expect(useEditorStore.getState().modalOpen).toBeNull();
    });

    it('opens and closes the 2D color picker modal with target selection', () => {
      const store = useEditorStore.getState();
      expect(store.colorPickerOpen).toBe(false);

      store.openColorPicker('background');
      expect(useEditorStore.getState().colorPickerOpen).toBe(true);
      expect(useEditorStore.getState().colorPickerTarget).toBe('background');

      store.closeColorPicker();
      expect(useEditorStore.getState().colorPickerOpen).toBe(false);

      store.openColorPicker('foreground');
      expect(useEditorStore.getState().colorPickerOpen).toBe(true);
      expect(useEditorStore.getState().colorPickerTarget).toBe('foreground');

      store.closeColorPicker();
      expect(useEditorStore.getState().colorPickerOpen).toBe(false);
    });

    it('opens, closes, and populates the global context menu', () => {
      const store = useEditorStore.getState();
      expect(store.contextMenu).toBeNull();

      store.openContextMenu({
        x: 100,
        y: 200,
        title: 'Test Context',
        items: [{ label: 'Action 1', onClick: () => {} }],
      });

      const openState = useEditorStore.getState().contextMenu;
      expect(openState).not.toBeNull();
      expect(openState?.x).toBe(100);
      expect(openState?.y).toBe(200);
      expect(openState?.title).toBe('Test Context');
      expect(openState?.items.length).toBe(1);

      store.closeContextMenu();
      expect(useEditorStore.getState().contextMenu).toBeNull();
    });
  });

  describe('Selection Fill & Clear Operations', () => {
    it('fills entire active layer when no selection is active', () => {
      const store = useEditorStore.getState();
      const activeLayer = store.layers.find((l) => l.id === store.activeLayerId)!;

      let fillStyleSet = '';
      let fillRectArgs: number[] = [];

      Object.defineProperty(activeLayer.ctx, 'fillStyle', {
        set: (val: string) => { fillStyleSet = val; },
        get: () => fillStyleSet,
        configurable: true,
      });

      activeLayer.ctx.fillRect = (x, y, w, h) => {
        fillRectArgs = [x, y, w, h];
      };

      store.selectionMask.clear();
      store.fillSelectionContent('#0000ff');

      expect(fillStyleSet).toBe('#0000ff');
      expect(fillRectArgs).toEqual([0, 0, activeLayer.width, activeLayer.height]);
    });

    it('fills only inside rectangular marquee selection when active', () => {
      const store = useEditorStore.getState();
      const activeLayer = store.layers.find((l) => l.id === store.activeLayerId)!;

      let fillStyleSet = '';
      let fillRectArgs: number[] = [];

      Object.defineProperty(activeLayer.ctx, 'fillStyle', {
        set: (val: string) => { fillStyleSet = val; },
        get: () => fillStyleSet,
        configurable: true,
      });

      activeLayer.ctx.fillRect = (x, y, w, h) => {
        fillRectArgs = [x, y, w, h];
      };

      store.selectionMask.setRect(10, 10, 50, 50);
      expect(store.selectionMask.hasSelection()).toBe(true);

      store.fillSelectionContent('#ff0000');

      expect(fillStyleSet).toBe('#ff0000');
      expect(fillRectArgs).toEqual([0, 0, activeLayer.width, activeLayer.height]);
    });

    it('clears pixels inside raster mask selection with clearSelectionContent', () => {
      const store = useEditorStore.getState();
      const activeLayer = store.layers.find((l) => l.id === store.activeLayerId)!;

      // Provide mock pixel buffer for layer
      const buffer = new Uint8ClampedArray(activeLayer.width * activeLayer.height * 4);
      // Fill all with green [0, 255, 0, 255]
      for (let i = 0; i < buffer.length; i += 4) {
        buffer[i + 1] = 255;
        buffer[i + 3] = 255;
      }

      activeLayer.ctx.getImageData = () => ({
        width: activeLayer.width,
        height: activeLayer.height,
        data: buffer,
      } as any);

      let putImageCalled = false;
      activeLayer.ctx.putImageData = () => {
        putImageCalled = true;
      };

      // Set mask selection of 10x10 at (5, 5) with direct maskData buffer
      const maskData = new Uint8Array(10 * 10).fill(1);
      store.selectionMask.setMask({ x: 5, y: 5, width: 10, height: 10 }, maskData, null as any);

      store.clearSelectionContent();

      expect(putImageCalled).toBe(true);
      // Pixel inside mask (5, 5) should have alpha = 0
      const insideIdx = (5 * activeLayer.width + 5) * 4;
      expect(buffer[insideIdx + 3]).toBe(0);

      // Pixel outside mask (100, 100) should still have alpha = 255
      const outsideIdx = (100 * activeLayer.width + 100) * 4;
      expect(buffer[outsideIdx + 3]).toBe(255);
    });
  });

  describe('Layers Panel Multi-State Controls', () => {
    it('handles blend modes and opacity correctly', () => {
      const store = useEditorStore.getState();
      const layerId = store.activeLayerId;

      store.setLayerBlendMode(layerId, 'multiply');
      expect(useEditorStore.getState().layers.find((l) => l.id === layerId)?.blendMode).toBe('multiply');

      store.setLayerOpacity(layerId, 0.45);
      expect(useEditorStore.getState().layers.find((l) => l.id === layerId)?.opacity).toBe(0.45);

      store.setLayerLocked(layerId, true);
      expect(useEditorStore.getState().layers.find((l) => l.id === layerId)?.locked).toBe(true);

      store.setLayerVisibility(layerId, false);
      expect(useEditorStore.getState().layers.find((l) => l.id === layerId)?.visible).toBe(false);
    });
  });
});
