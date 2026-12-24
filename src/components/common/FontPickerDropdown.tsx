import React, { useState, useEffect, useRef, useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check, Sparkles, X, Upload } from 'lucide-react';
import {
  addCustomFont,
  getCustomFonts,
  restoreCustomFonts,
  subscribeCustomFonts,
} from '../../utils/customFonts';
import { notify } from './ToastContainer';
import {
  FONT_FAMILIES,
  FONT_CATEGORIES,
  FontCategory,
  FontOption,
  loadGoogleFont,
  preloadPopularFonts,
} from '../../utils/fontLoader';

interface FontPickerDropdownProps {
  value: string;
  onChange: (fontValue: string) => void;
  compact?: boolean;
  className?: string;
}

export const FontPickerDropdown: React.FC<FontPickerDropdownProps> = ({
  value,
  onChange,
  compact = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FontCategory>('all');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 288,
  });

  const customFamilies = useSyncExternalStore(subscribeCustomFonts, getCustomFonts);
  const fonts = useMemo<FontOption[]>(
    () => [
      ...customFamilies.map((family) => ({
        label: family,
        value: `"${family}", sans-serif`,
        category: 'sans' as const,
        sampleText: 'Your uploaded font',
      })),
      ...FONT_FAMILIES,
    ],
    [customFamilies]
  );

  // Preload top fonts when dropdown mounts
  useEffect(() => {
    preloadPopularFonts();
    void restoreCustomFonts();
  }, []);

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const { family, saved } = await addCustomFont(file);
      onChange(`"${family}", sans-serif`);
      setIsOpen(false);
      notify(
        saved ? `Font added: ${family}` : `${family} added for this session only`,
        saved ? 'success' : 'warn'
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not add font', 'error');
    }
  };

  // When open, position fixed panel clamped to viewport and focus search input
  useEffect(() => {
    if (!isOpen) return;
    const updatePosition = () => {
      const trigger = dropdownRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const desiredW = compact ? (window.innerWidth >= 640 ? 320 : 288) : Math.max(280, rect.width);
      const width = Math.min(desiredW, Math.max(220, window.innerWidth - 16));
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top = spaceBelow >= 200 || spaceBelow >= rect.top ? rect.bottom + 4 : Math.max(8, rect.top - Math.min(380, rect.top - 12));
      setPanelPos({ top, left, width });
    };
    updatePosition();
    searchInputRef.current?.focus();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, compact]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        dropdownRef.current && !dropdownRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setIsOpen(false);
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Current selected font item
  const currentFont = useMemo(() => {
    const match = fonts.find((f) => f.value.toLowerCase() === value.toLowerCase());
    if (match) return match;
    // Fallback: look for partial match in font family
    const cleanCurrent = value.split(',')[0].replace(/['"]/g, '').toLowerCase().trim();
    return (
      fonts.find((f) => f.label.toLowerCase() === cleanCurrent) || {
        label: value.split(',')[0].replace(/['"]/g, '').trim() || 'Arial',
        value,
        category: 'sans' as const,
      }
    );
  }, [value, fonts]);

  // Filtered fonts based on search & category
  const filteredFonts = useMemo(() => {
    return fonts.filter((font) => {
      const matchesCategory = selectedCategory === 'all' || font.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        font.label.toLowerCase().includes(q) ||
        font.category.toLowerCase().includes(q) ||
        (font.sampleText && font.sampleText.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });
  }, [search, selectedCategory, fonts]);

  const handleSelect = (font: FontOption) => {
    loadGoogleFont(font.value);
    onChange(font.value);
    setIsOpen(false);
  };

  return (
    <div ref={dropdownRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center justify-between bg-pea-darkest border border-pea-border hover:border-pea-accent/60 rounded px-2 text-pea-bright text-xs transition-colors cursor-pointer select-none ${
          compact ? 'py-0.5 h-6 min-w-[130px] max-w-[160px]' : 'py-1.5 w-full'
        }`}
        title={`Selected font: ${currentFont.label}`}
      >
        <span
          className="truncate mr-1 text-left"
          style={{ fontFamily: currentFont.value }}
        >
          {currentFont.label}
        </span>
        <ChevronDown
          size={compact ? 12 : 14}
          className={`text-pea-muted transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Dropdown Floating Panel (portaled so ToolOptionsBar horizontal scroll never clips it) */}
      {isOpen &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed bg-pea-panel border border-pea-border rounded-lg shadow-2xl z-confirm overflow-hidden flex flex-col animate-in"
            style={{
              top: panelPos.top,
              left: panelPos.left,
              width: panelPos.width,
              maxHeight: Math.min(380, Math.max(200, window.innerHeight - panelPos.top - 12)),
            }}
          >
          {/* Search Header */}
          <div className="p-2 bg-pea-darker border-b border-pea-border space-y-2">
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-pea-muted pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 35+ web fonts..."
                className="w-full bg-pea-darkest border border-pea-border rounded pl-7 pr-7 py-1 text-pea-bright text-xs focus:outline-hidden focus:border-pea-accent"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 text-pea-muted hover:text-pea-bright"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 custom-scrollbar text-ui-xs">
              {FONT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2 py-0.5 rounded-full whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-pea-accent text-pea-onAccent font-medium shadow-2xs'
                      : 'bg-pea-darkest text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-center gap-1.5 px-2 py-1.5 border-b border-pea-border text-xs text-pea-accent hover:bg-pea-hover cursor-pointer focus-within:bg-pea-hover">
            <Upload size={12} />
            <span>Upload font (.ttf, .otf, .woff)</span>
            <input
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={handleUpload}
              className="sr-only"
            />
          </label>

          {/* Fonts List */}
          <div className="overflow-y-auto flex-1 p-1 space-y-0.5 custom-scrollbar">
            {filteredFonts.length === 0 ? (
              <div className="py-6 text-center text-xs text-pea-muted">
                No fonts matching &ldquo;{search}&rdquo;
              </div>
            ) : (
              filteredFonts.map((font) => {
                const isSelected =
                  font.value.toLowerCase() === value.toLowerCase() ||
                  font.label.toLowerCase() === currentFont.label.toLowerCase();

                return (
                  <button
                    key={font.value}
                    type="button"
                    onMouseEnter={() => loadGoogleFont(font.value)}
                    onClick={() => handleSelect(font)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left transition-colors cursor-pointer group ${
                      isSelected
                        ? 'bg-pea-accent/15 text-pea-accent border border-pea-accent/40'
                        : 'text-pea-text hover:bg-pea-hover hover:text-pea-bright border border-transparent'
                    }`}
                  >
                    <div className="min-w-0 flex-1 mr-2">
                      <div className="flex items-center space-x-1.5">
                        <span
                          className="text-xs font-medium text-pea-bright group-hover:text-white"
                          style={{ fontFamily: font.value }}
                        >
                          {font.label}
                        </span>
                        {font.popular && (
                          <span
                            title="Popular font"
                            className="inline-flex items-center text-ui-xs px-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-sans"
                          >
                            <Sparkles size={8} className="mr-0.5" />
                            Top
                          </span>
                        )}
                        <span className="text-ui-xs text-pea-muted capitalize font-sans ml-auto">
                          {font.category}
                        </span>
                      </div>
                      <div
                        className="text-ui-xs text-pea-muted truncate mt-0.5 opacity-80 group-hover:opacity-100"
                        style={{ fontFamily: font.value }}
                      >
                        {font.sampleText || 'The quick brown fox jumps over the lazy dog'}
                      </div>
                    </div>

                    {isSelected && (
                      <Check size={14} className="text-pea-accent shrink-0 ml-1" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};
