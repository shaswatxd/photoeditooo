import React from 'react';

export interface MenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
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

  React.useEffect(() => {
    if (isOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const viewportW = window.innerWidth;
      if (rect.right > viewportW - 8) {
        const diff = rect.right - (viewportW - 8);
        dropdownRef.current.style.transform = `translateX(-${diff}px)`;
      } else if (rect.left < 8) {
        const diff = 8 - rect.left;
        dropdownRef.current.style.transform = `translateX(${diff}px)`;
      }
    }
  }, [isOpen]);

  return (
    <div className="relative inline-block text-xs select-none">
      <button
        type="button"
        onClick={onToggle}
        onMouseEnter={onMouseEnter}
        className={`px-1.5 sm:px-2.5 py-1 text-pea-text hover:bg-pea-hover hover:text-pea-bright transition-colors rounded-xs cursor-pointer ${
          isOpen ? 'bg-pea-active text-pea-bright font-medium' : ''
        }`}
      >
        {title}
      </button>

      {isOpen && (
        <div
          ref={dropdownRef}
          className={`absolute ${isRightAligned ? 'right-0' : 'left-0'} top-full mt-0.5 w-60 max-w-[calc(100vw-1rem)] max-h-[calc(100vh-2.5rem)] overflow-y-auto bg-pea-panel border border-pea-border shadow-2xl z-[100] py-1 text-pea-text rounded-xs`}
          style={{ minWidth: '14rem' }}
        >
          {items.map((item, idx) => {
            if (item.divider) {
              return <div key={idx} className="my-1 border-t border-pea-border/80" />;
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={item.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!item.disabled && item.onClick) {
                    item.onClick();
                    onClose();
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-xs ${
                  item.disabled
                    ? 'opacity-35 cursor-not-allowed text-pea-text/50'
                    : 'hover:bg-blue-600 hover:text-white text-pea-bright cursor-pointer active:bg-blue-700'
                }`}
              >
                <span className="whitespace-nowrap">{item.label}</span>
                {item.shortcut && (
                  <span className="text-[10px] opacity-60 ml-4 font-mono shrink-0 hidden sm:inline">{item.shortcut}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
