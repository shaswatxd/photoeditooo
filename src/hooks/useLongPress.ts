import { useCallback, useRef } from 'react';

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 12;

export interface LongPressHandlers {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
  onPointerCancel: (e: React.PointerEvent) => void;
  onClickCapture: (e: React.MouseEvent) => void;
}

/**
 * Touch equivalent of a right-click: press and hold.
 *
 * Android and iOS never fire `contextmenu` for a long press on a plain <button>,
 * so every "right-click for options" affordance in the editor needs this to be
 * reachable at all on a phone. Mouse input is ignored, so desktop keeps using
 * the native context-menu path untouched.
 */
export function useLongPress(onLongPress: (x: number, y: number) => void): LongPressHandlers {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  // Set while a long press is being delivered, so the click that the browser
  // fires on pointer-up does not also trigger the element's normal action.
  const firedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    originRef.current = null;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      clearTimer();
      firedRef.current = false;
      originRef.current = { x: e.clientX, y: e.clientY };
      const { clientX, clientY } = e;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        firedRef.current = true;
        // A short buzz confirms the gesture on Android; iOS ignores it.
        if (typeof navigator !== 'undefined') navigator.vibrate?.(12);
        onLongPress(clientX, clientY);
      }, LONG_PRESS_MS);
    },
    [clearTimer, onLongPress]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const origin = originRef.current;
      if (!origin) return;
      // A scroll or drag is not a long press.
      if (
        Math.abs(e.clientX - origin.x) > MOVE_TOLERANCE_PX ||
        Math.abs(e.clientY - origin.y) > MOVE_TOLERANCE_PX
      ) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const cancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (!firedRef.current) return;
    firedRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onClickCapture,
  };
}
