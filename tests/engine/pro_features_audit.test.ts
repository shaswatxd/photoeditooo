import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SelectionMask } from '../../src/core/SelectionMask';
import { MagicWandTool } from '../../src/core/tools/MagicWandTool';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Pro Features Engine Audit: Magic Wand, Free Transform & Color Picker', () => {
  beforeEach(() => {
    useEditorStore.setState({
      hasDocument: false,
      layers: [],
      activeLayerId: '',
      colorPickerOpen: false,
      transformState: {
        active: false,
        layerId: '',
        originalSnapshot: null,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      },
    });
  });

  describe('MagicWandTool', () => {
    it('selects contiguous region with matching color within tolerance', () => {
      const layer = new Layer({ name: 'WandTest', width: 20, height: 20 });
      const mask = new SelectionMask();
      const wand = new MagicWandTool({ tolerance: 20, contiguous: true });

      // Mock image data: 10x10 white square in top-left, rest black
      const buffer = new Uint8ClampedArray(20 * 20 * 4);
      for (let y = 0; y < 20; y++) {
        for (let x = 0; x < 20; x++) {
          const idx = (y * 20 + x) * 4;
          if (x < 10 && y < 10) {
            buffer[idx] = 255;
            buffer[idx + 1] = 255;
            buffer[idx + 2] = 255;
            buffer[idx + 3] = 255;
          } else {
            buffer[idx] = 0;
            buffer[idx + 1] = 0;
            buffer[idx + 2] = 0;
            buffer[idx + 3] = 255;
          }
        }
      }

      layer.ctx.getImageData = (() => ({
        data: buffer,
        width: 20,
        height: 20,
      })) as any;

      const selBox = wand.select(2, 2, layer, mask);
      expect(selBox).not.toBeNull();
      expect(selBox?.width).toBe(10);
      expect(selBox?.height).toBe(10);
      expect(mask.hasSelection()).toBe(true);
      expect(mask.type).toBe('mask');
      expect(mask.isPointInside(5, 5)).toBe(true);
      expect(mask.isPointInside(15, 15)).toBe(false);
    });

    it('selects non-contiguous matching colors across the layer', () => {
      const layer = new Layer({ name: 'NonContigTest', width: 20, height: 20 });
      const mask = new SelectionMask();
      const wand = new MagicWandTool({ tolerance: 10, contiguous: false });

      const buffer = new Uint8ClampedArray(20 * 20 * 4);
      // Place two separated red pixels: (2, 2) and (18, 18)
      const idx1 = (2 * 20 + 2) * 4;
      buffer[idx1] = 255;
      buffer[idx1 + 3] = 255;

      const idx2 = (18 * 20 + 18) * 4;
      buffer[idx2] = 255;
      buffer[idx2 + 3] = 255;

      layer.ctx.getImageData = (() => ({
        data: buffer,
        width: 20,
        height: 20,
      })) as any;

      const selBox = wand.select(2, 2, layer, mask);
      expect(selBox).not.toBeNull();
      expect(mask.hasSelection()).toBe(true);
      expect(mask.isPointInside(2, 2)).toBe(true);
      expect(mask.isPointInside(18, 18)).toBe(true);
      expect(mask.isPointInside(10, 10)).toBe(false);
    });

    it('safely returns null when clicked outside layer bounds', () => {
      const layer = new Layer({ name: 'OutOfBounds', width: 50, height: 50 });
      const mask = new SelectionMask();
      const wand = new MagicWandTool();

      expect(wand.select(-5, -5, layer, mask)).toBeNull();
      expect(wand.select(100, 100, layer, mask)).toBeNull();
    });
  });

  describe('Free Transform State Machine in useEditorStore', () => {
    it('initiates transform and captures layer dimensions & snapshot', () => {
      const store = useEditorStore.getState();
      store.initDocument({ name: 'TransformDoc', width: 400, height: 300 });

      expect(store.transformState.active).toBe(false);
      store.startTransform();

      const updated = useEditorStore.getState();
      expect(updated.transformState.active).toBe(true);
      expect(updated.transformState.width).toBe(400);
      expect(updated.transformState.height).toBe(300);
      expect(updated.transformState.scaleX).toBe(1);
      expect(updated.transformState.scaleY).toBe(1);
      expect(updated.transformState.originalSnapshot).not.toBeNull();
    });

    it('updates transform scale and translation', () => {
      const store = useEditorStore.getState();
      store.initDocument({ name: 'ScaleDoc', width: 100, height: 100 });
      store.startTransform();

      store.updateTransform({
        x: 25,
        y: 30,
        scaleX: 1.5,
        scaleY: 2.0,
        rotation: 0.5,
      });

      const updated = useEditorStore.getState();
      expect(updated.transformState.x).toBe(25);
      expect(updated.transformState.y).toBe(30);
      expect(updated.transformState.scaleX).toBe(1.5);
      expect(updated.transformState.scaleY).toBe(2.0);
      expect(updated.transformState.rotation).toBe(0.5);
    });

    it('commitTransform applies scale and updates layer dimensions with history', () => {
      const store = useEditorStore.getState();
      store.initDocument({ name: 'CommitDoc', width: 100, height: 100 });
      store.startTransform();

      store.updateTransform({
        x: 10,
        y: 10,
        scaleX: 2.0,
        scaleY: 1.5,
      });

      store.commitTransform();

      const after = useEditorStore.getState();
      expect(after.transformState.active).toBe(false);
      const layer = after.layers.find((l) => l.id === after.activeLayerId);
      expect(layer?.width).toBe(200);
      expect(layer?.height).toBe(150);
      expect(layer?.x).toBe(10);
      expect(layer?.y).toBe(10);
      expect(after.historyEntries.length).toBeGreaterThan(1);
    });

    it('cancelTransform resets active state without mutating original layer', () => {
      const store = useEditorStore.getState();
      store.initDocument({ name: 'CancelDoc', width: 100, height: 100 });
      store.startTransform();

      store.updateTransform({
        scaleX: 3.0,
        scaleY: 3.0,
      });

      store.cancelTransform();

      const after = useEditorStore.getState();
      expect(after.transformState.active).toBe(false);
      const layer = after.layers.find((l) => l.id === after.activeLayerId);
      expect(layer?.width).toBe(100);
      expect(layer?.height).toBe(100);
    });
  });

  describe('Selection Content Clearing (Delete / Backspace)', () => {
    it('clears pixels inside rectangular selection without affecting layer size', () => {
      const store = useEditorStore.getState();
      store.initDocument({ name: 'ClearDoc', width: 100, height: 100 });
      const currentStore = useEditorStore.getState();
      const layer = currentStore.layers[0];

      currentStore.selectionMask.setRect(10, 10, 40, 40);
      expect(currentStore.selectionMask.hasSelection()).toBe(true);

      currentStore.clearSelectionContent();

      expect(layer.width).toBe(100);
      expect(layer.height).toBe(100);
      const after = useEditorStore.getState();
      expect(after.historyEntries[after.historyEntries.length - 1].description).toBe('Clear Selection');
    });
  });

  describe('Color Picker Modal State', () => {
    it('opens and closes color picker modal target correctly', () => {
      const store = useEditorStore.getState();
      expect(store.colorPickerOpen).toBe(false);

      store.openColorPicker('background');
      expect(useEditorStore.getState().colorPickerOpen).toBe(true);
      expect(useEditorStore.getState().colorPickerTarget).toBe('background');

      store.closeColorPicker();
      expect(useEditorStore.getState().colorPickerOpen).toBe(false);
    });
  });
});
