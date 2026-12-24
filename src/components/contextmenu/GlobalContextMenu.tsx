import React, { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SubmenuFlyout } from '../common/SubmenuFlyout';
import { Check, ChevronRight, X } from 'lucide-react';

export const GlobalContextMenu: React.FC = () => {
  const { contextMenu, closeContextMenu, toolOptions, setToolOptions } = useEditorStore();
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeSubmenu, setActiveSubmenu] = useState<number | null>(null);
  const submenuTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleSubmenuEnter = (idx: number) => {
    if (submenuTimerRef.current) {
      clearTimeout(submenuTimerRef.current);
      submenuTimerRef.current = null;
    }
    setActiveSubmenu(idx);
  };

  const handleSubmenuLeave = () => {
    if (submenuTimerRef.current) {
      clearTimeout(submenuTimerRef.current);
    }
    submenuTimerRef.current = setTimeout(() => {
      setActiveSubmenu(null);
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (submenuTimerRef.current) clearTimeout(submenuTimerRef.current);
    };
  }, []);

  // Layout effect: place the menu before the first paint, using its real size.
  useLayoutEffect(() => {
    if (!contextMenu) return;

    setActiveSubmenu(null);

    // Clamp coordinates so menu stays inside viewport
    const rect = menuRef.current?.getBoundingClientRect();
    const menuWidth = rect?.width || (contextMenu.isBrushPicker ? 260 : 224);
    const menuHeight = rect?.height || Math.min(400, (contextMenu.items.length || 5) * 32);

    const winW = window.innerWidth;
    const winH = window.innerHeight;

    let targetX = contextMenu.x;
    let targetY = contextMenu.y;

    if (targetX + menuWidth > winW - 8) {
      targetX = Math.max(8, winW - menuWidth - 8);
    }
    if (targetY + menuHeight > winH - 8) {
      targetY = Math.max(8, winH - menuHeight - 8);
    }

    setPos({ x: targetX, y: targetY });
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeContextMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeContextMenu();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  const openSubmenuLeft = typeof window !== 'undefined' && pos.x + 220 + 192 > window.innerWidth - 8;

  return (
    <div
      ref={menuRef}
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      className="fixed z-300 bg-pea-panel border border-pea-border shadow-2xl rounded-xs select-none animate-menu-drop text-xs max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain"
    >
      {/* 1. Quick Brush Dynamics Picker */}
      {contextMenu.isBrushPicker ? (
        <div className="w-[min(20rem,88vw)] p-3 space-y-3 text-pea-text">
          <div className="flex items-center justify-between pb-1.5 border-b border-pea-border font-medium text-pea-bright text-ui-sm">
            <span>Quick brush settings</span>
            <span className="font-mono text-pea-accent">{toolOptions.brushSize}px</span>
          </div>

          {/* Size slider */}
          <div>
            <div className="flex justify-between text-ui-xs mb-1">
              <span>Size</span>
              <span className="font-mono text-pea-bright">{toolOptions.brushSize} px</span>
            </div>
            <input
              type="range"
              min="1"
              max="150"
              value={toolOptions.brushSize}
              onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

          {/* Hardness slider */}
          <div>
            <div className="flex justify-between text-ui-xs mb-1">
              <span>Hardness</span>
              <span className="font-mono text-pea-bright">{Math.round(toolOptions.brushHardness * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={toolOptions.brushHardness}
              onChange={(e) => setToolOptions({ brushHardness: Number(e.target.value) })}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

          {/* Opacity slider */}
          <div>
            <div className="flex justify-between text-ui-xs mb-1">
              <span>Opacity</span>
              <span className="font-mono text-pea-bright">{Math.round(toolOptions.brushOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.05"
              max="1.0"
              step="0.05"
              value={toolOptions.brushOpacity}
              onChange={(e) => setToolOptions({ brushOpacity: Number(e.target.value) })}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

          {/* Preset Buttons */}
          <div className="pt-1.5 border-t border-pea-border flex justify-between gap-1">
            <button
              onClick={() => {
                setToolOptions({ brushHardness: 0.2 });
                closeContextMenu();
              }}
              className="flex-1 py-2 sm:py-1 px-1 bg-pea-darkest hover:bg-pea-accent hover:text-pea-onAccent rounded-xs text-ui-xs sm:text-ui-xs text-center cursor-pointer transition-colors touch-manipulation"
            >
              Soft
            </button>
            <button
              onClick={() => {
                setToolOptions({ brushHardness: 1.0 });
                closeContextMenu();
              }}
              className="flex-1 py-2 sm:py-1 px-1 bg-pea-darkest hover:bg-pea-accent hover:text-pea-onAccent rounded-xs text-ui-xs sm:text-ui-xs text-center cursor-pointer transition-colors touch-manipulation"
            >
              Hard
            </button>
            <button
              onClick={() => {
                setToolOptions({ brushSize: 5 });
                closeContextMenu();
              }}
              className="flex-1 py-2 sm:py-1 px-1 bg-pea-darkest hover:bg-pea-accent hover:text-pea-onAccent rounded-xs text-ui-xs sm:text-ui-xs text-center cursor-pointer transition-colors touch-manipulation"
            >
              5px
            </button>
            <button
              onClick={() => {
                setToolOptions({ brushSize: 25 });
                closeContextMenu();
              }}
              className="flex-1 py-2 sm:py-1 px-1 bg-pea-darkest hover:bg-pea-accent hover:text-pea-onAccent rounded-xs text-ui-xs sm:text-ui-xs text-center cursor-pointer transition-colors touch-manipulation"
            >
              25px
            </button>
            <button
              onClick={() => {
                setToolOptions({ brushSize: 60 });
                closeContextMenu();
              }}
              className="flex-1 py-2 sm:py-1 px-1 bg-pea-darkest hover:bg-pea-accent hover:text-pea-onAccent rounded-xs text-ui-xs sm:text-ui-xs text-center cursor-pointer transition-colors touch-manipulation"
            >
              60px
            </button>
          </div>
        </div>
      ) : (
        /* 2. Standard Context Menu */
        <div role="menu" aria-label={contextMenu.title ?? 'Context menu'} className="w-56 py-1 min-w-52">
          {contextMenu.title && (
            <div className="px-3 py-1.5 font-semibold text-ui-sm text-pea-muted border-b border-pea-border/50 mb-0.5">
              {contextMenu.title}
            </div>
          )}

          {contextMenu.items.map((item, idx) => {
            if (item.divider) {
              return <div key={idx} className="my-1 border-t border-pea-border/70" />;
            }

            if (item.header) {
              return (
                <div
                  key={idx}
                  className="px-3 py-1 font-semibold text-ui-sm text-pea-accent bg-pea-darker/60"
                >
                  {item.label}
                </div>
              );
            }

            const hasSubmenu = !!(item.submenu && item.submenu.length > 0);
            const isSubmenuOpen = activeSubmenu === idx;

            return (
              <div
                key={idx}
                className="relative"
                onMouseEnter={() => hasSubmenu && handleSubmenuEnter(idx)}
                onMouseLeave={() => hasSubmenu && handleSubmenuLeave()}
              >
                <button
                  type="button"
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasSubmenu) {
                      handleSubmenuEnter(idx);
                    } else if (!item.disabled && item.onClick) {
                      item.onClick();
                      closeContextMenu();
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 sm:py-1.5 text-left text-ui-base sm:text-xs ${
                    item.disabled
                      ? 'opacity-35 cursor-not-allowed text-pea-text/50'
                      : isSubmenuOpen
                      ? 'bg-pea-accent text-pea-onAccent'
                      : 'hover:bg-pea-accent hover:text-pea-onAccent text-pea-bright cursor-pointer active:bg-pea-accentHover'
                  }`}
                >
                  <span className="truncate inline-flex items-center gap-2">
                    {item.colorDot && (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: item.colorDot }}
                        aria-hidden="true"
                      />
                    )}
                    {typeof item.checked === 'boolean' && (
                      item.checked
                        ? <Check size={12} className="shrink-0 text-pea-accent" aria-hidden="true" />
                        : <X size={12} className="shrink-0 opacity-45" aria-hidden="true" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {hasSubmenu ? (
                    <ChevronRight size={13} className="ml-3 shrink-0 opacity-80" />
                  ) : item.shortcut ? (
                    <span className="text-ui-xs opacity-60 ml-4 font-mono shrink-0">{item.shortcut}</span>
                  ) : null}
                </button>

                {/* Flyout Submenu */}
                {hasSubmenu && isSubmenuOpen && (
                  <SubmenuFlyout preferLeft={openSubmenuLeft}>
                  {(openLeft) => (
                  <div
                    onMouseEnter={() => handleSubmenuEnter(idx)}
                    onMouseLeave={() => handleSubmenuLeave()}
                    className={`static w-full pl-2 sm:absolute ${
                      openLeft
                        ? 'sm:right-full sm:left-auto sm:-mr-1'
                        : 'sm:left-full sm:right-auto sm:-ml-1'
                    } sm:top-0 sm:bottom-auto sm:w-48 sm:pl-0 bg-pea-darker sm:bg-pea-panel border-l border-pea-border/60 sm:border sm:border-pea-border shadow-2xl rounded-xs py-1 z-310 animate-menu-drop max-h-[min(380px,calc(100dvh-2rem))] overflow-y-auto overscroll-contain`}
                  >
                    {/* Hover Bridge to ensure zero mouse drop between item and submenu */}
                    <div
                      className={`hidden sm:block absolute inset-y-0 w-3 pointer-events-auto ${
                        openLeft ? '-right-2' : '-left-2'
                      }`}
                    />
                    {item.submenu!.map((subItem, sIdx) => {
                      if (subItem.divider) {
                        return <div key={sIdx} className="my-1 border-t border-pea-border/70" />;
                      }
                      return (
                        <button
                          key={sIdx}
                          type="button"
                          disabled={subItem.disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!subItem.disabled && subItem.onClick) {
                              subItem.onClick();
                              closeContextMenu();
                            }
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 sm:py-1.5 text-left text-ui-base sm:text-xs ${
                            subItem.disabled
                              ? 'opacity-35 cursor-not-allowed text-pea-text/50'
                              : 'hover:bg-pea-accent hover:text-pea-onAccent text-pea-bright cursor-pointer active:bg-pea-accentHover'
                          }`}
                        >
                          <span className="truncate inline-flex items-center gap-2">
                            {subItem.colorDot && (
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                                style={{ backgroundColor: subItem.colorDot }}
                                aria-hidden="true"
                              />
                            )}
                            {typeof subItem.checked === 'boolean' && (
                              subItem.checked
                                ? <Check size={12} className="shrink-0 text-pea-accent" aria-hidden="true" />
                                : <X size={12} className="shrink-0 opacity-45" aria-hidden="true" />
                            )}
                            <span className="truncate">{subItem.label}</span>
                          </span>
                          {subItem.shortcut && (
                            <span className="text-ui-xs opacity-60 ml-3 font-mono shrink-0">
                              {subItem.shortcut}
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
