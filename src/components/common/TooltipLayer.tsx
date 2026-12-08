import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const SHOW_DELAY_MS = 450;
/** Moving to the next item within this time switches the tip at once. */
const SWITCH_WINDOW_MS = 300;
const EDGE = 8;
const GAP = 6;

interface Tip {
  text: string;
  anchor: DOMRect;
}

/**
 * Shows every `title` tooltip in the app's own style instead of the browser's.
 *
 * On mouse hover the element's `title` moves to `data-tip`, so the browser's tooltip
 * does not also appear. If that title was the element's only accessible name (an
 * icon-only button, a bare input), it is copied to `aria-label` first, so screen
 * readers keep the name. Touch and pen input are left alone.
 */
export const TooltipLayer: React.FC = () => {
  const [tip, setTip] = useState<Tip | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<Element | null>(null);
  const lastHiddenAt = useRef(0);

  useEffect(() => {
    const clear = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    const hide = () => {
      clear();
      if (current.current) lastHiddenAt.current = performance.now();
      current.current = null;
      setTip(null);
      setPos(null);
    };

    const takeTitle = (el: Element): string => {
      const title = el.getAttribute('title');
      if (title) {
        const field = el as HTMLInputElement;
        const hasLabel =
          el.hasAttribute('aria-label') ||
          el.hasAttribute('aria-labelledby') ||
          (el.textContent ?? '').trim() !== '' ||
          (field.labels !== undefined && field.labels !== null && field.labels.length > 0);
        if (!hasLabel) el.setAttribute('aria-label', title);
        el.setAttribute('data-tip', title);
        el.removeAttribute('title');
        return title;
      }
      return el.getAttribute('data-tip') ?? '';
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest?.('[title], [data-tip]');
      if (!el || el === current.current) return;
      const text = takeTitle(el).trim();
      if (!text) return;
      clear();
      current.current = el;
      const recentlyShown = performance.now() - lastHiddenAt.current < SWITCH_WINDOW_MS;
      timer.current = setTimeout(() => {
        if (current.current !== el || !el.isConnected) return;
        setPos(null);
        setTip({ text, anchor: el.getBoundingClientRect() });
      }, recentlyShown ? 0 : SHOW_DELAY_MS);
    };

    const onOut = (e: PointerEvent) => {
      const el = current.current;
      if (!el) return;
      const to = e.relatedTarget as Node | null;
      if (to && el.contains(to)) return;
      hide();
    };

    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointerout', onOut, true);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', hide, true);
    document.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      clear();
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointerout', onOut, true);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', hide, true);
      document.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // Place it once its size is known: below the item, or above when there is no room.
  useLayoutEffect(() => {
    if (!tip || !boxRef.current) return;
    const { width, height } = boxRef.current.getBoundingClientRect();
    const a = tip.anchor;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let top = a.bottom + GAP;
    if (top + height > vh - EDGE) top = Math.max(EDGE, a.top - GAP - height);
    const left = Math.min(Math.max(EDGE, a.left + a.width / 2 - width / 2), vw - EDGE - width);
    setPos({ left, top });
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={boxRef}
      role="tooltip"
      className={`fixed z-[400] pointer-events-none max-w-[18rem] whitespace-pre-line rounded-xs border border-pea-active bg-pea-hover px-2.5 py-1.5 text-ui-sm text-pea-bright shadow-popover ${
        pos ? 'animate-tooltip-in' : 'invisible'
      }`}
      style={pos ?? { left: 0, top: 0 }}
    >
      {tip.text}
    </div>
  );
};
