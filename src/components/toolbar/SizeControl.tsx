import React, { useState } from 'react';
import { MAX_BRUSH_SIZE, sizeToSlider, sliderToSize, stepBrushSize } from '../../utils/brushSize';
import { selectOnFocus } from '../../utils/selectOnFocus';

interface SizeControlProps {
  value: number;
  min?: number;
  onChange: (size: number) => void;
}

/** Brush size: a slider that is fine for small sizes, and a field for an exact number. */
export const SizeControl: React.FC<SizeControlProps> = ({ value, min = 1, onChange }) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="flex items-center space-x-1.5 shrink-0">
      <span title="[ makes the brush smaller, ] makes it bigger">Size</span>
      <input
        type="range"
        min="0"
        max="100"
        step="0.5"
        value={sizeToSlider(value, min)}
        aria-label="Size"
        aria-valuetext={`${value} px`}
        onChange={(e) => onChange(sliderToSize(Number(e.target.value), min))}
        onKeyDown={(e) => {
          // One slider step is less than a pixel for small brushes; step in real sizes.
          const up = e.key === 'ArrowRight' || e.key === 'ArrowUp';
          if (!up && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          onChange(stepBrushSize(value, up, min));
        }}
        className="w-20 accent-pea-accent cursor-pointer"
      />
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={MAX_BRUSH_SIZE}
        aria-label="Size in pixels"
        value={draft ?? String(value)}
        {...selectOnFocus}
        onChange={(e) => {
          const size = Number(e.target.value);
          setDraft(e.target.value);
          if (e.target.value !== '' && size >= min && size <= MAX_BRUSH_SIZE) onChange(Math.round(size));
        }}
        onBlur={() => {
          if (draft) onChange(Math.round(Math.max(min, Math.min(MAX_BRUSH_SIZE, Number(draft) || min))));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
      />
      <span>px</span>
    </div>
  );
};
