import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';

export const ToolOptionsBar: React.FC = () => {
  const { activeTool, toolOptions, setToolOptions } = useEditorStore();

  return (
    <div className="h-8 bg-pea-darker border-b border-pea-border flex items-center px-3 text-xs text-pea-text space-x-4 select-none overflow-x-auto">
      <span className="font-semibold text-pea-bright uppercase tracking-wider text-[11px] pr-2 border-r border-pea-border">
        {activeTool.replace('-', ' ')}
      </span>

      {/* Brush & Eraser Controls */}
      {(activeTool === 'brush' || activeTool === 'clone-stamp') && (
        <div className="flex items-center space-x-3">
          <label className="flex items-center space-x-1.5">
            <span>Size:</span>
            <input
              type="range"
              min="1"
              max="150"
              value={toolOptions.brushSize}
              onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
              className="w-24 accent-pea-accent"
            />
            <span className="font-mono w-7 text-right">{toolOptions.brushSize}px</span>
          </label>

          <label className="flex items-center space-x-1.5">
            <span>Opacity:</span>
            <input
              type="range"
              min="0.05"
              max="1.0"
              step="0.05"
              value={toolOptions.brushOpacity}
              onChange={(e) => setToolOptions({ brushOpacity: Number(e.target.value) })}
              className="w-20 accent-pea-accent"
            />
            <span className="font-mono w-9 text-right">
              {Math.round(toolOptions.brushOpacity * 100)}%
            </span>
          </label>
        </div>
      )}

      {activeTool === 'eraser' && (
        <div className="flex items-center space-x-3">
          <label className="flex items-center space-x-1.5">
            <span>Size:</span>
            <input
              type="range"
              min="1"
              max="200"
              value={toolOptions.eraserSize}
              onChange={(e) => setToolOptions({ eraserSize: Number(e.target.value) })}
              className="w-24 accent-pea-accent"
            />
            <span className="font-mono w-7 text-right">{toolOptions.eraserSize}px</span>
          </label>
        </div>
      )}

      {/* Paint Bucket Controls */}
      {activeTool === 'paint-bucket' && (
        <div className="flex items-center space-x-2">
          <span>Tolerance:</span>
          <input
            type="number"
            min="0"
            max="255"
            value={toolOptions.tolerance}
            onChange={(e) => setToolOptions({ tolerance: Number(e.target.value) })}
            className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs"
          />
        </div>
      )}

      {/* Shape Controls */}
      {(activeTool.startsWith('shape-')) && (
        <div className="flex items-center space-x-3">
          <label className="flex items-center space-x-1.5">
            <span>Fill:</span>
            <input
              type="color"
              value={toolOptions.shapeFillColor}
              onChange={(e) => setToolOptions({ shapeFillColor: e.target.value })}
              className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
            />
          </label>

          <label className="flex items-center space-x-1.5">
            <span>Stroke:</span>
            <input
              type="color"
              value={toolOptions.shapeStrokeColor}
              onChange={(e) => setToolOptions({ shapeStrokeColor: e.target.value })}
              className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
            />
          </label>

          <label className="flex items-center space-x-1.5">
            <span>Width:</span>
            <input
              type="number"
              min="0"
              max="50"
              value={toolOptions.shapeStrokeWidth}
              onChange={(e) => setToolOptions({ shapeStrokeWidth: Number(e.target.value) })}
              className="w-12 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono"
            />
          </label>
        </div>
      )}

      {/* Text Controls */}
      {activeTool === 'text' && (
        <div className="flex items-center space-x-3">
          <label className="flex items-center space-x-1.5">
            <span>Font Size:</span>
            <input
              type="number"
              min="8"
              max="200"
              value={toolOptions.fontSize}
              onChange={(e) => setToolOptions({ fontSize: Number(e.target.value) })}
              className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono"
            />
            <span>px</span>
          </label>

          <label className="flex items-center space-x-1.5">
            <span>Color:</span>
            <input
              type="color"
              value={toolOptions.textColor}
              onChange={(e) => setToolOptions({ textColor: e.target.value })}
              className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
            />
          </label>
        </div>
      )}

      {/* Crop Controls */}
      {activeTool === 'crop' && (
        <div className="flex items-center space-x-3">
          <span>Aspect Ratio:</span>
          <select
            value={toolOptions.cropAspect}
            onChange={(e) => setToolOptions({ cropAspect: e.target.value as any })}
            className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs"
          >
            <option value="free">Freeform</option>
            <option value="1:1">1 : 1 (Square)</option>
            <option value="16:9">16 : 9</option>
            <option value="4:3">4 : 3</option>
          </select>

          <button
            onClick={() => {
              const state = useEditorStore.getState();
              const rect = state.cropRect || { x: 0, y: 0, width: state.document.width, height: state.document.height };
              state.executeCrop(rect);
            }}
            className="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xs text-xs flex items-center space-x-1"
          >
            <span>✓ Apply Crop</span>
          </button>

          <button
            onClick={() => {
              useEditorStore.getState().setActiveTool('move');
            }}
            className="px-2 py-0.5 bg-pea-hover hover:bg-pea-active text-pea-text rounded-xs text-xs"
          >
            <span>Cancel</span>
          </button>
        </div>
      )}
    </div>
  );
};
