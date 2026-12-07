import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const EDGE = 8;
const GAP = 2;

/**
 * Wraps a submenu flyout (the first element its render function returns).
 *
 * From the sm breakpoint up, the flyout is placed with `position: fixed`
 * next to the item that opened it, so a parent menu can scroll without
 * clipping it. It opens on the preferred side, takes the other side when
 * that one lacks room, and stays inside the viewport when neither fits or
 * it would run off the bottom. Below sm, submenus are inline: nothing moves.
 *
 * No ancestor of a flyout may carry a transform, filter or backdrop-filter,
 * or `fixed` would be relative to that ancestor instead of the viewport.
 */
export const SubmenuFlyout: React.FC<{
  preferLeft: boolean;
  children: (openLeft: boolean) => React.ReactNode;
}> = ({ preferLeft, children }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [openLeft, setOpenLeft] = useState(preferLeft);
  // Bumped on scroll and resize, so the flyout follows its item.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener('scroll', bump, true);
    window.addEventListener('resize', bump);
    return () => {
      window.removeEventListener('scroll', bump, true);
      window.removeEventListener('resize', bump);
    };
  }, []);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const el = wrap?.firstElementChild as HTMLElement | null;
    const anchor = wrap?.parentElement;
    if (!el || !anchor) return;

    const s = el.style;
    if (!window.matchMedia('(min-width: 640px)').matches) {
      s.position = s.left = s.top = s.right = s.bottom = s.margin = '';
      return;
    }

    s.position = 'fixed';
    s.right = s.bottom = 'auto';
    s.margin = '0';

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const a = anchor.getBoundingClientRect();
    const { width, height } = el.getBoundingClientRect();

    const fitsRight = a.right + GAP + width <= vw - EDGE;
    const fitsLeft = a.left - GAP - width >= EDGE;
    // Preferred side if it fits, else the other side if it fits, else the roomier side.
    const roomierLeft = a.left >= vw - a.right;
    const goLeft = preferLeft
      ? fitsLeft || (!fitsRight && roomierLeft)
      : !fitsRight && (fitsLeft || roomierLeft);
    const x = goLeft ? a.left - GAP - width : a.right + GAP;

    s.left = `${Math.max(EDGE, Math.min(x, vw - EDGE - width))}px`;
    s.top = `${Math.max(EDGE, Math.min(a.top, vh - EDGE - height))}px`;
    if (goLeft !== openLeft) setOpenLeft(goLeft);
  }, [openLeft, preferLeft, tick]);

  return <div ref={wrapRef}>{children(openLeft)}</div>;
};
