import React, { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { SubmenuFlyout } from '../common/SubmenuFlyout';

export interface MenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
  checked?: boolean;
  submenu?: MenuItem[];
  onClick?: () => void;
}

interface MenuDropdownProps {
  title: string;
  items: MenuItem[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter?: () => void;
}

export const MenuDropdown: React.FC<MenuDropdownProps> = ({
  title,
  items,
  isOpen,
  onToggle,
  onClose,
  onMouseEnter,
}) => {
  const isRightAligned = ['Select', 'Filter', 'View', 'Window', 'More'].includes(title);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const [hoveredSubmenuIdx, setHoveredSubmenuIdx] = useState<number | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setHoveredSubmenuIdx(null);
    }
  }, [isOpen]);

  // Keep the dropdown inside the viewport. Shift it with left/right offsets,
  // not a transform: a transform would break the fixed-position submenus.
  React.useLayoutEffect(() => {
    const el = dropdownRef.current;
    if (!isOpen || !el) return;
    el.style.left = el.style.right = '';
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    let dx = 0;
    if (rect.right > viewportW - 8) dx = viewportW - 8 - rect.right;
    else if (rect.left < 8) dx = 8 - rect.left;
    if (!dx) return;
    if (isRightAligned) el.style.right = `${-dx}px`;
    else el.style.left = `${dx}px`;
  }, [isOpen, isRightAligned]);

  return (
    <div className="relative inline-block text-xs select-none">
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={onToggle}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onMouseEnter?.();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown' && !isOpen) {
            e.preventDefault();
            onToggle();
          }
        }}
        className={`px-2 sm:px-2.5 py-1.5 sm:py-1 text-pea-text hover:bg-pea-hover hover:text-pea-bright transition-colors rounded-xs cursor-pointer ${
          isOpen ? 'bg-pea-active text-pea-bright font-medium' : ''
        }`}
      >
        {title}
      </button>

      {isOpen && (
        <div
          ref={dropdownRef}
          role="menu"
          aria-label={title}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          className={`absolute ${isRightAligned ? 'right-0' : 'left-0'} top-full mt-0.5 w-60 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain animate-menu-drop bg-pea-panel border border-pea-border shadow-popover z-dropdown py-1 text-pea-text rounded-xs`}
          style={{ minWidth: '14rem' }}
        >
          {items.map((item, idx) => {
            if (item.divider) {
              return <div key={idx} className="my-1 border-t border-pea-border/80" />;
            }

            const hasSub = !!item.submenu && item.submenu.length > 0;
            const isSubOpen = hoveredSubmenuIdx === idx;

            return (
              <div
                key={idx}
                className="relative"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse' && hasSub) setHoveredSubmenuIdx(idx);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && hasSub) setHoveredSubmenuIdx(null);
                }}
              >
                <button
                  type="button"
                  role={typeof item.checked === 'boolean' ? 'menuitemcheckbox' : 'menuitem'}
                  aria-checked={typeof item.checked === 'boolean' ? item.checked : undefined}
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!item.disabled) {
                      if (hasSub) {
                        const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
                        setHoveredSubmenuIdx((prev) => (prev === idx && isTouch ? null : idx));
                      } else if (item.onClick) {
                        item.onClick();
                        onClose();
                      }
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 sm:py-1.5 text-left text-ui-base sm:text-xs ${
                    item.disabled
                      ? 'opacity-35 cursor-not-allowed text-pea-text/50'
                      : isSubOpen
                      ? 'bg-blue-600 text-white cursor-pointer'
                      : 'hover:bg-blue-600 hover:text-white text-pea-bright cursor-pointer active:bg-blue-700'
                  }`}
                >
                  <span className="whitespace-nowrap inline-flex items-center gap-1.5">
                    {typeof item.checked === 'boolean' && (
                      <Check size={12} className={item.checked ? 'opacity-100 shrink-0' : 'opacity-0 shrink-0'} aria-hidden="true" />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <div className="flex items-center space-x-1">
                    {item.shortcut && (
                      <span className="text-ui-xs opacity-60 ml-4 font-mono shrink-0 hidden sm:inline">
                        {item.shortcut}
                      </span>
                    )}
                    {hasSub && <ChevronRight size={12} className="opacity-70 ml-1.5" />}
                  </div>
                </button>

                {/* Nested Submenu Flyout */}
                {hasSub && isSubOpen && (
                  <SubmenuFlyout preferLeft={isRightAligned}>
                  {(openLeft) => (
                  <div
                    className={`static w-full pl-2 sm:absolute ${
                      openLeft ? 'sm:right-full sm:left-auto sm:mr-0.5' : 'sm:left-full sm:right-auto sm:ml-0.5'
                    } sm:top-0 sm:w-max sm:min-w-56 sm:max-w-[min(24rem,calc(100vw-1rem))] sm:pl-0 bg-pea-darker sm:bg-pea-panel border-l border-pea-border/50 sm:border-l-0 sm:border sm:border-pea-border sm:shadow-2xl z-[110] animate-menu-drop py-1 text-pea-text rounded-xs max-h-[40dvh] overflow-y-auto overscroll-contain sm:max-h-[60vh]`}
                    style={{ minWidth: '13rem' }}
                  >
                    {item.submenu!.map((sub, sIdx) => {
                      if (sub.divider) {
                        return <div key={sIdx} className="my-1 border-t border-pea-border/80" />;
                      }
                      return (
                        <button
                          key={sIdx}
                          type="button"
                          disabled={sub.disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!sub.disabled && sub.onClick) {
                              sub.onClick();
                              onClose();
                            }
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 sm:py-1.5 text-left text-ui-base sm:text-xs ${
                            sub.disabled
                              ? 'opacity-35 cursor-not-allowed text-pea-text/50'
                              : 'hover:bg-blue-600 hover:text-white text-pea-bright cursor-pointer'
                          }`}
                        >
                          <span className="whitespace-nowrap">{sub.label}</span>
                          {sub.shortcut && (
                            <span className="text-ui-xs opacity-60 ml-3 font-mono shrink-0 hidden sm:inline">
                              {sub.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  )}
                  </SubmenuFlyout>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
