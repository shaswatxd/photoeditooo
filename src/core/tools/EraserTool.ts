import { BrushTool } from './BrushTool';
import { Layer } from '../Layer';

export interface EraserOptions {
  size: number;
  opacity: number;
  hardness: number;
}

/**
 * The brush, taking paint away: same curves, dab spacing, soft edge and stroke
 * opacity. On a mask it paints white, which brings the layer back.
 */
export class EraserTool extends BrushTool {
  public override readonly name: string = 'eraser';

  constructor(options?: Partial<EraserOptions>) {
    super({
      size: options?.size ?? 20,
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 1.0,
      color: '#000000',
      pressureOpacity: false,
    });
  }

  protected override getTarget(layer: Layer): ReturnType<BrushTool['getTarget']> {
    const { ctx, target } = super.getTarget(layer);
    return { ctx, target, color: target === 'mask' ? '#ffffff' : '#000000' };
  }

  protected override paintOperation(_layer: Layer, target: 'layer' | 'mask'): GlobalCompositeOperation {
    return target === 'mask' ? 'source-over' : 'destination-out';
  }
}
