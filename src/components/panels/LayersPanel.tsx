import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { BlendMode } from '../../types/editor';
import { Eye, EyeOff, Lock, Unlock, Plus, Copy, Trash2, ArrowDownToLine } from 'lucide-react';

const BLEND_MODES: { label: string; value: BlendMode }[] = [
  { label: 'Normal', value: 'source-over' },
  { label: 'Multiply', value: 'multiply' },
  { label: 'Screen', value: 'screen' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Darken', value: 'darken' },
  { label: 'Lighten', value: 'lighten' },
  { label: 'Color Dodge', value: 'color-dodge' },
  { label: 'Color Burn', value: 'color-burn' },
  { label: 'Difference', value: 'difference' },
  { label: 'Exclusion', value: 'exclusion' },
];

export const LayersPanel: React.FC = () => {
  const {
    layers,
    activeLayerId,
    selectLayer,
    setLayerVisibility,
    setLayerOpacity,
    setLayerBlendMode,
    setLayerLocked,
    addLayer,
    duplicateLayer,
    deleteLayer,
    mergeDown,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  // Reversed for Photoshop display order (top layer at top of list)
  const displayLayers = [...layers].reverse();

  return (
    <div className="flex flex-col h-full text-xs text-pea-text select-none">
      {/* Top Layer Controls: Blend mode & Opacity */}
      <div className="p-2 border-b border-pea-border bg-pea-darker/50 space-y-2">
        <div className="flex items-center space-x-2">
          <select
            value={activeLayer?.blendMode || 'source-over'}
            disabled={!activeLayer}
            onChange={(e) => activeLayer && setLayerBlendMode(activeLayer.id, e.target.value as BlendMode)}
            className="flex-1 bg-pea-darkest border border-pea-border text-pea-bright px-2 py-1 text-xs focus:outline-none focus:border-pea-accent"
          >
            {BLEND_MODES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>

          <div className="flex items-center space-x-1.5 w-28">
            <span className="text-[11px]">Opacity:</span>
            <input
              type="number"
              min="0"
              max="100"
              disabled={!activeLayer}
              value={activeLayer ? Math.round(activeLayer.opacity * 100) : 100}
              onChange={(e) => activeLayer && setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
              className="w-11 bg-pea-darkest border border-pea-border text-pea-bright px-1 py-0.5 text-right font-mono text-xs"
            />
            <span className="text-[10px]">%</span>
          </div>
        </div>
      </div>

      {/* Layer List Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/50 bg-pea-panel">
        {displayLayers.map((layer) => {
          const isSelected = layer.id === activeLayerId;

          return (
            <div
              key={layer.id}
              onClick={() => selectLayer(layer.id)}
              className={`flex items-center px-2 py-1.5 cursor-pointer transition-colors ${
                isSelected ? 'bg-pea-hover text-pea-bright font-medium' : 'hover:bg-pea-darker/60 text-pea-text'
              }`}
            >
              {/* Visibility Eye */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setLayerVisibility(layer.id, !layer.visible);
                }}
                className="p-1 text-pea-text hover:text-pea-bright mr-1"
                title={layer.visible ? 'Hide Layer' : 'Show Layer'}
              >
                {layer.visible ? <Eye size={14} /> : <EyeOff size={14} className="opacity-40" />}
              </button>

              {/* Lock Toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setLayerLocked(layer.id, !layer.locked);
                }}
                className="p-1 text-pea-text hover:text-pea-bright mr-2"
                title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
              >
                {layer.locked ? <Lock size={12} className="text-amber-400" /> : <Unlock size={12} className="opacity-20 hover:opacity-100" />}
              </button>

              {/* Thumbnail representation */}
              <div className="w-8 h-6 bg-pea-darkest border border-pea-border/70 rounded-2xs mr-2 overflow-hidden flex items-center justify-center">
                <div className="text-[9px] font-mono text-pea-text/50">
                  {layer.name.slice(0, 2).toUpperCase()}
                </div>
              </div>

              {/* Title & Stats */}
              <span className="flex-1 truncate text-xs">{layer.name}</span>
            </div>
          );
        })}
      </div>

      {/* Footer Action Buttons */}
      <div className="h-8 bg-pea-darker border-t border-pea-border flex items-center justify-end px-2 space-x-1">
        <button
          onClick={() => activeLayer && mergeDown(activeLayer.id)}
          disabled={!activeLayer || layers.findIndex((l) => l.id === activeLayerId) <= 0}
          title="Merge Down (Ctrl+E)"
          className="p-1.5 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowDownToLine size={14} />
        </button>

        <button
          onClick={() => activeLayer && duplicateLayer(activeLayer.id)}
          disabled={!activeLayer}
          title="Duplicate Layer (Ctrl+J)"
          className="p-1.5 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30"
        >
          <Copy size={14} />
        </button>

        <button
          onClick={() => addLayer()}
          title="Create New Layer"
          className="p-1.5 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs"
        >
          <Plus size={15} />
        </button>

        <button
          onClick={() => activeLayer && deleteLayer(activeLayer.id)}
          disabled={layers.length <= 1}
          title="Delete Layer"
          className="p-1.5 text-pea-text hover:text-red-400 hover:bg-pea-hover rounded-xs disabled:opacity-30"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};
