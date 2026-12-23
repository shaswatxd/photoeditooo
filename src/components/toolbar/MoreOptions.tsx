import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { EscapeToCancel } from '../common/EscapeToCancel';

const EDGE = 8;

/**
 * A "More" button that opens the less used options of a tool in a small panel, so the
 * options bar stays one row high and the photo does not jump when the tool changes.
 * The panel sits on the page body: the bar scrolls sideways on phones and would cut it off.
 */
export const MoreOptions: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!button.current || !panel.current) return;
      const b = button.current.getBoundingClientRect();
      const left = Math.min(b.left, window.innerWidth - panel.current.offsetWidth - EDGE);
      panel.current.style.left = `${Math.max(EDGE, left)}px`;
      panel.current.style.top = `${b.bottom + 6}px`;
    };
    const closeOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('pointerdown', closeOutside, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('pointerdown', closeOutside, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
        className={`shrink-0 px-2 py-0.5 rounded-xs border text-xs flex items-center space-x-1 cursor-pointer transition-colors ${
          open
            ? 'bg-pea-hover text-pea-bright border-pea-accent'
            : 'bg-pea-darkest text-pea-bright border-pea-border hover:bg-pea-hover'
        }`}
      >
        <span>More</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="group"
            aria-label={label}
            className="fixed z-140 max-w-[calc(100vw-16px)] bg-pea-panel border border-pea-border rounded-md shadow-modal p-3 text-xs text-pea-text flex flex-col items-stretch gap-3 max-md:gap-4 [&>*]:justify-between [&>*]:border-l-0 [&>*]:pl-0 [&>button]:self-start [&>button]:pl-2 max-md:[&_button]:min-h-9 max-md:[&_select]:min-h-9 animate-fade-in"
          >
            <EscapeToCancel onEscape={() => setOpen(false)} />
            {children}
          </div>,
          document.body
        )}
    </>
  );
};
