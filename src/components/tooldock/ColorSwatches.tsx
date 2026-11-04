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
        title="Switch Colors (X)"
        className="text-pea-text hover:text-pea-bright mb-1 p-0.5 self-end mr-1 cursor-pointer"
      >
        <ArrowLeftRight size={10} className="transform rotate-45" />
      </button>

      {/* Overlapping swatches */}
      <div className="relative w-7 h-7 select-none">
        {/* Background Swatch */}
        <button
          type="button"
          onClick={() => openColorPicker('background')}
          style={{ backgroundColor: safeHexColor(backgroundColor, '#ffffff') }}
          title={`Background Color: ${backgroundColor} (Click to change)`}
          aria-label={`Background Color: ${backgroundColor} (Click to change)`}
          className="absolute right-0 bottom-0 w-4.5 h-4.5 rounded-xs border border-pea-border cursor-pointer shadow-xs hover:border-pea-bright transition-colors"
        />

        {/* Foreground Swatch */}
        <button
          type="button"
          onClick={() => openColorPicker('foreground')}
          style={{ backgroundColor: safeHexColor(foregroundColor, '#000000') }}
          title={`Foreground Color: ${foregroundColor} (Click to change)`}
          aria-label={`Foreground Color: ${foregroundColor} (Click to change)`}
          className="absolute left-0 top-0 w-4.5 h-4.5 rounded-xs border border-pea-bright/70 cursor-pointer shadow-md z-10 hover:border-white transition-colors"
        />
      </div>

      {/* Mini Reset button (D) */}
      <button
        type="button"
        onClick={resetColors}
        title="Default Colors (D)"
        className="w-3 h-3 flex items-center justify-center mt-1 border border-pea-border/80 text-[8px] text-pea-text hover:text-white cursor-pointer"
      >
        D
      </button>
    </div>
  );
};
