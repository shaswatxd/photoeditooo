import { describe, it, expect } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';

describe('Advanced Transformation Tests', () => {
  it('updates numeric transform state including skew angles', () => {
    const store = useEditorStore.getState();
    store.updateTransform({
      x: 100,
      y: 120,
      scaleX: 1.5,
      scaleY: 1.5,
      rotation: Math.PI / 4,
      skewX: 0.2,
      skewY: 0.1,
    });

    const state = useEditorStore.getState().transformState;
    expect(state.x).toBe(100);
    expect(state.y).toBe(120);
    expect(state.scaleX).toBe(1.5);
    expect(state.rotation).toBeCloseTo(Math.PI / 4);
    expect(state.skewX).toBe(0.2);
    expect(state.skewY).toBe(0.1);
  });

  it('calculates affine skew and transforms layer cleanly', () => {
    const layer = new Layer({ name: 'TransformLayer', width: 40, height: 40 });
    const ctx = layer.ctx;
    ctx.fillRect(10, 10, 20, 20);

    const snapshot = layer.canvas;

    useEditorStore.setState({
      layers: [layer],
      activeLayerId: layer.id,
      transformState: {
        active: true,
        target: 'layer',
        layerId: layer.id,
        originalSnapshot: snapshot,
        x: 0,
        y: 0,
        width: 40,
        height: 40,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        skewX: 0.25, // ~14 deg horizontal skew
        skewY: 0,
      },
    });

    useEditorStore.getState().commitTransform();

    // Layer width and height expand to accommodate affine sheared corners
    expect(layer.width).toBeGreaterThanOrEqual(40);
    expect(layer.height).toBeGreaterThanOrEqual(40);
    expect(useEditorStore.getState().transformState.active).toBe(false);
  });
});
