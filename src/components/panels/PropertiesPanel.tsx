import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';

export const PropertiesPanel: React.FC = () => {
  const { document: doc, layers, activeLayerId, zoom } = useEditorStore();
  const activeLayer = layers.find((l) => l.id === activeLayerId);

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-4 bg-pea-panel">
      {/* Document Properties */}
      <div>
        <span className="block text-[11px] font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
          Document Details
        </span>
        <div className="space-y-1.5 text-[11px]">
          <div className="flex justify-between">
            <span className="text-pea-text/70">Name:</span>
            <span className="font-medium text-pea-bright truncate max-w-[120px]">{doc.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/70">Dimensions:</span>
            <span className="font-mono">{doc.width} × {doc.height} px</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/70">Current Zoom:</span>
            <span className="font-mono text-pea-bright">{Math.round(zoom * 100)}%</span>
          </div>
        </div>
      </div>

      {/* Active Layer Properties */}
      <div>
        <span className="block text-[11px] font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
          Selected Layer
        </span>
        {activeLayer ? (
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-pea-text/70">Layer:</span>
              <span className="font-medium text-pea-bright truncate max-w-[120px]">{activeLayer.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-pea-text/70">Position (X, Y):</span>
              <span className="font-mono">{activeLayer.x}, {activeLayer.y}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-pea-text/70">Size:</span>
              <span className="font-mono">{activeLayer.width} × {activeLayer.height} px</span>
            </div>
            <div className="flex justify-between">
              <span className="text-pea-text/70">Status:</span>
              <span className={activeLayer.locked ? 'text-amber-400' : 'text-emerald-400'}>
                {activeLayer.locked ? 'Locked' : 'Unlocked'}
              </span>
            </div>
          </div>
        ) : (
          <span className="text-[11px] italic text-pea-text/50">No active layer</span>
        )}
      </div>
    </div>
  );
};
