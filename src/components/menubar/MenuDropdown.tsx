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
  /** Shown in place of the title, which then only names the button. */
  icon?: React.ReactNode;
  items: MenuItem[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter?: () => void;
  onNavigateMenu?: (delta: -1 | 1) => void;
}

export const MenuDropdown: React.FC<MenuDropdownProps> = ({
  title,
  icon,
  items,
  isOpen,
  onToggle,
  onClose,
  onMouseEnter,
  onNavigateMenu,
}) => {
  const isRightAligned = ['Select', 'Filter', 'View', 'Window', 'More', 'Menu'].includes(title);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const [hoveredSubmenuIdx, setHoveredSubmenuIdx] = useState<number | null>(null);

  const getEnabledMenuItems = (): HTMLButtonElement[] => {
    const menuEl = dropdownRef.current;
    if (!menuEl) return [];
    return Array.from(
      menuEl.querySelectorAll<HTMLButtonElement>(
        ':scope > div > button[role="menuitem"]:not([disabled]), :scope > div > button[role="menuitemcheckbox"]:not([disabled])'
      )
    );
  };

  React.useEffect(() => {
    if (!isOpen) {
      setHoveredSubmenuIdx(null);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const enabled = getEnabledMenuItems();
      if (enabled.length > 0 && dropdownRef.current && !dropdownRef.current.contains(document.activeElement)) {
        enabled[0].focus();
      }
    });
    return () => cancelAnimationFrame(raf);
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
        ref={triggerRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-label={icon ? title : undefined}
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
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onNavigateMenu?.(1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onNavigateMenu?.(-1);
          }
        }}
        className={`${icon ? 'min-w-11 flex items-center justify-center' : ''} px-2.5 py-1 max-md:min-h-11 max-md:text-ui-base text-pea-text hover:bg-pea-hover hover:text-pea-bright transition-colors rounded-xs cursor-pointer ${
          isOpen ? 'bg-pea-active text-pea-bright font-medium' : ''
        }`}
      >
        {icon ?? title}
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
              triggerRef.current?.focus();
              return;
            }
            const enabled = getEnabledMenuItems();
            const currentIdx = enabled.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (enabled.length > 0) {
                enabled[(currentIdx + 1) % enabled.length].focus();
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (enabled.length > 0) {
                enabled[(currentIdx - 1 + enabled.length) % enabled.length].focus();
              }
            } else if (e.key === 'Home') {
              e.preventDefault();
              enabled[0]?.focus();
            } else if (e.key === 'End') {
              e.preventDefault();
              enabled[enabled.length - 1]?.focus();
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              onNavigateMenu?.(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              if (hoveredSubmenuIdx !== null) {
                setHoveredSubmenuIdx(null);
              } else {
                onNavigateMenu?.(-1);
              }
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
                      ? 'bg-pea-accent text-pea-onAccent cursor-pointer'
                      : 'hover:bg-pea-accent hover:text-pea-onAccent text-pea-bright cursor-pointer active:bg-pea-accentHover'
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
                    } sm:top-0 sm:w-max sm:min-w-56 sm:max-w-[min(24rem,calc(100vw-1rem))] sm:pl-0 bg-pea-darker sm:bg-pea-panel border-l border-pea-border/50 sm:border-l-0 sm:border sm:border-pea-border sm:shadow-2xl z-110 animate-menu-drop py-1 text-pea-text rounded-xs max-h-[40dvh] overflow-y-auto overscroll-contain sm:max-h-[60vh]`}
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
                              : 'hover:bg-pea-accent hover:text-pea-onAccent text-pea-bright cursor-pointer'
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
