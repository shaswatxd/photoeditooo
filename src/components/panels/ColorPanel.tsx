import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { safeHexColor } from '../../utils/canvasHelper';

const DEFAULT_SWATCHES = [
  '#000000', '#ffffff', '#ef4444', '#f97316', '#f59e0b',
  '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7',
  '#ec4899', '#78716c', '#1e293b', '#334155', '#475569',
  '#dc2626', '#d97706', '#059669', '#2563eb', '#7c3aed',
];

export const ColorPanel: React.FC = () => {
  const { foregroundColor, setForegroundColor, openColorPicker } = useEditorStore();

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-4 bg-pea-panel">
      {/* Active Color Preview & Hex Input */}
      <div className="flex items-center space-x-3">
        <button
          type="button"
          onClick={() => openColorPicker('foreground')}
          style={{ backgroundColor: safeHexColor(foregroundColor, '#000000') }}
          title="Open Color Picker Dialog"
          className="w-10 h-10 rounded-xs border border-pea-border cursor-pointer shadow-xs hover:border-pea-bright transition-colors"
        />
        <div className="flex-1">
          <label className="block text-[10px] text-pea-text/70 uppercase font-semibold">Hex Code</label>
          <input
            type="text"
            value={foregroundColor}
            onChange={(e) => setForegroundColor(e.target.value)}
            className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
          />
        </div>
      </div>

      {/* Preset Swatches Palette */}
      <div>
        <span className="block text-[11px] font-medium text-pea-bright mb-2">Preset Swatches</span>
        <div className="grid grid-cols-5 gap-1.5">
          {DEFAULT_SWATCHES.map((color, idx) => (
            <button
              key={idx}
              onClick={() => setForegroundColor(color)}
              title={color}
              style={{ backgroundColor: color }}
              className={`h-6 rounded-2xs border border-black/30 hover:scale-105 transition-transform ${
                foregroundColor.toLowerCase() === color.toLowerCase()
                  ? 'ring-2 ring-pea-accent'
                  : ''
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
