import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ArrowLeftRight } from 'lucide-react';
import { safeHexColor } from '../../utils/canvasHelper';

export const ColorSwatches: React.FC = () => {
  const { foregroundColor, backgroundColor, setForegroundColor, setBackgroundColor, swapColors, resetColors } = useEditorStore();

  return (
    <div className="flex flex-col items-center mt-auto mb-2 pt-2 border-t border-pea-border/60">
      {/* Mini swap button */}
      <button
        onClick={swapColors}
        title="Switch Colors (X)"
        className="text-pea-text hover:text-pea-bright mb-1 p-0.5 self-end mr-1"
      >
        <ArrowLeftRight size={10} className="transform rotate-45" />
      </button>

      {/* Overlapping swatches */}
      <div className="relative w-8 h-8 select-none">
        {/* Background Swatch */}
        <input
          type="color"
          value={safeHexColor(backgroundColor, '#ffffff')}
          onChange={(e) => setBackgroundColor(e.target.value)}
          title="Background Color"
          className="absolute right-0 bottom-0 w-5 h-5 rounded-xs border border-pea-border cursor-pointer p-0 bg-transparent shadow-xs"
        />

        {/* Foreground Swatch */}
        <input
          type="color"
          value={safeHexColor(foregroundColor, '#000000')}
          onChange={(e) => setForegroundColor(e.target.value)}
          title="Foreground Color"
          className="absolute left-0 top-0 w-5 h-5 rounded-xs border border-pea-bright/60 cursor-pointer p-0 bg-transparent shadow-md z-10"
        />
      </div>

      {/* Mini Reset button (D) */}
      <button
        onClick={resetColors}
        title="Default Colors (D)"
        className="w-3 h-3 flex items-center justify-center mt-1 border border-pea-border/80 text-[8px] text-pea-text hover:text-white"
      >
        D
      </button>
    </div>
  );
};
