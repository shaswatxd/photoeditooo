/**
 * Recognises quick multi-finger taps on the canvas:
 * two fingers = undo, three fingers = redo (the convention used by touch-first
 * painting apps).
 *
 * A tap only counts when every finger lands close together in time, barely
 * moves and lifts quickly, so pinch-zoom, two-finger pan and a stroke that a
 * second finger interrupts are never mistaken for one.
 */

export type TouchTapAction = 'undo' | 'redo';

export interface TouchTapOptions {
  /** Max time between the first and the last finger landing. */
  landWindowMs: number;
  /** Max time from the first finger landing to the last finger lifting. */
  maxDurationMs: number;
  /** Max distance any finger may travel, in CSS pixels. */
  moveTolerancePx: number;
}

const DEFAULTS: TouchTapOptions = {
  landWindowMs: 200,
  maxDurationMs: 350,
  moveTolerancePx: 12,
};

interface Contact {
  x: number;
  y: number;
}

export class TouchTapGesture {
  private readonly options: TouchTapOptions;
  private readonly origins = new Map<number, Contact>();
  private readonly active = new Set<number>();
  private firstDownAt = 0;
  private maxFingers = 0;
  private invalid = false;

  constructor(options: Partial<TouchTapOptions> = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  public down(pointerId: number, x: number, y: number, time: number): void {
    if (this.active.size === 0) {
      this.resetSequence();
      this.firstDownAt = time;
    } else if (time - this.firstDownAt > this.options.landWindowMs) {
      // A finger that joins late is a gesture on top of a stroke, not a tap.
      this.invalid = true;
    }
    this.active.add(pointerId);
    this.origins.set(pointerId, { x, y });
    this.maxFingers = Math.max(this.maxFingers, this.active.size);
  }

  public move(pointerId: number, x: number, y: number): void {
    const origin = this.origins.get(pointerId);
    if (!origin || this.invalid) return;
    if (Math.hypot(x - origin.x, y - origin.y) > this.options.moveTolerancePx) {
      this.invalid = true;
    }
  }

  /** Returns the action to run once the last finger of a valid tap lifts. */
  public up(pointerId: number, time: number): TouchTapAction | null {
    if (!this.active.delete(pointerId)) return null;
    if (this.active.size > 0) return null;

    const valid = !this.invalid && time - this.firstDownAt <= this.options.maxDurationMs;
    const fingers = this.maxFingers;
    this.resetSequence();
    if (!valid) return null;
    if (fingers === 2) return 'undo';
    if (fingers === 3) return 'redo';
    return null;
  }

  /** Abandons the current sequence (pointer cancel, tool switch, blur). */
  public cancel(): void {
    this.active.clear();
    this.resetSequence();
  }

  private resetSequence(): void {
    this.origins.clear();
    this.firstDownAt = 0;
    this.maxFingers = 0;
    this.invalid = false;
  }
}

export interface PinchViewportInput {
  startDist: number;
  currentDist: number;
  startZoom: number;
  startPan: { x: number; y: number };
  startCenterLocal: { x: number; y: number };
  currentCenterLocal: { x: number; y: number };
  minZoom?: number;
  maxZoom?: number;
}

/**
 * Computes pinch-to-zoom and two-finger pan anchored at the pinch midpoint so
 * the document coordinate between the user's fingers stays fixed under them.
 */
export function computePinchViewport({
  startDist,
  currentDist,
  startZoom,
  startPan,
  startCenterLocal,
  currentCenterLocal,
  minZoom = 0.05,
  maxZoom = 15,
}: PinchViewportInput): { zoom: number; pan: { x: number; y: number } } {
  const safeStartDist = Math.max(1, startDist);
  const rawZoom = startZoom * (currentDist / safeStartDist);
  const zoom = Math.max(minZoom, Math.min(maxZoom, rawZoom));
  const safeStartZoom = Math.max(1e-6, startZoom);
  const docCenterX = (startCenterLocal.x - startPan.x) / safeStartZoom;
  const docCenterY = (startCenterLocal.y - startPan.y) / safeStartZoom;
  return {
    zoom,
    pan: {
      x: currentCenterLocal.x - docCenterX * zoom,
      y: currentCenterLocal.y - docCenterY * zoom,
    },
  };
}
