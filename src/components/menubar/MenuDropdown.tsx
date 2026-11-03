import React, { useRef, useEffect } from 'react';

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
}

export const MenuDropdown: React.FC<MenuDropdownProps> = ({
  title,
  items,
  isOpen,
  onToggle,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  return (
    <div className="relative inline-block text-xs select-none" ref={ref}>
      <button
        onClick={onToggle}
        className={`px-3 py-1 text-pea-text hover:bg-pea-hover hover:text-pea-bright transition-colors ${
          isOpen ? 'bg-pea-active text-pea-bright' : ''
        }`}
      >
        {title}
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-0.5 w-56 bg-pea-panel border border-pea-border shadow-2xl z-50 py-1 text-pea-text">
          {items.map((item, idx) => {
            if (item.divider) {
              return <div key={idx} className="my-1 border-t border-pea-border" />;
            }

            return (
              <button
                key={idx}
                disabled={item.disabled}
                onClick={() => {
                  if (!item.disabled && item.onClick) {
                    item.onClick();
                    onClose();
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-xs ${
                  item.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-pea-accent hover:text-white cursor-pointer'
                }`}
              >
                <span>{item.label}</span>
                {item.shortcut && (
                  <span className="text-[10px] opacity-60 ml-4 font-mono">{item.shortcut}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
