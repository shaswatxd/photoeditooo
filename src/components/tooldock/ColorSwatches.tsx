import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ArrowLeftRight } from 'lucide-react';
import { safeHexColor } from '../../utils/canvasHelper';

export const ColorSwatches: React.FC = () => {
  const {
    foregroundColor,
    backgroundColor,
    swapColors,
    resetColors,
    openColorPicker,
  } = useEditorStore();

  return (
    <div className="flex flex-col items-center mt-auto mb-2 pt-2 border-t border-pea-border/60">
      {/* Mini swap button */}
      <button
        type="button"
        onClick={swapColors}
        title="Switch colors (X)"
        className="text-pea-text hover:text-pea-bright mb-1 p-1.5 sm:p-0.5 self-end mr-0.5 cursor-pointer touch-manipulation"
      >
        <ArrowLeftRight size={10} className="transform rotate-45" />
      </button>

      {/* Overlapping swatches. Sized in absolute pixels: Tailwind has no 4.5 step. */}
      <div className="relative w-9 h-9 sm:w-7 sm:h-7 select-none">
        {/* Background Swatch */}
        <button
          type="button"
          onClick={() => openColorPicker('background')}
          style={{ backgroundColor: safeHexColor(backgroundColor, '#ffffff') }}
          title={`Background color ${backgroundColor}. Click to change it`}
          aria-label={`Background color ${backgroundColor}. Click to change it`}
          className="absolute right-0 bottom-0 w-[24px] h-[24px] sm:w-[18px] sm:h-[18px] rounded-xs border border-pea-border cursor-pointer shadow-2xs hover:border-pea-bright transition-colors touch-manipulation"
        />

        {/* Foreground Swatch */}
        <button
          type="button"
          onClick={() => openColorPicker('foreground')}
          style={{ backgroundColor: safeHexColor(foregroundColor, '#000000') }}
          title={`Foreground color ${foregroundColor}. Click to change it`}
          aria-label={`Foreground color ${foregroundColor}. Click to change it`}
          className="absolute left-0 top-0 w-[24px] h-[24px] sm:w-[18px] sm:h-[18px] rounded-xs border border-pea-bright/70 cursor-pointer shadow-md z-10 hover:border-white transition-colors touch-manipulation"
        />
      </div>

      {/* Mini Reset button (D) */}
      <button
        type="button"
        onClick={resetColors}
        title="Default colors (D)"
        className="w-6 h-6 sm:w-3 sm:h-3 flex items-center justify-center mt-1 border border-pea-border/80 text-ui-xs sm:text-ui-xs text-pea-text hover:text-white cursor-pointer touch-manipulation"
      >
        D
      </button>
    </div>
  );
};
