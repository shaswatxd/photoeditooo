import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ShapeData } from '../../types/editor';
import { Sparkles } from 'lucide-react';

export const PropertiesPanel: React.FC = () => {
  const {
    document: doc,
    layers,
    activeLayerId,
    zoom,
    updateShapeLayer,
    commitShapeLayer,
    rasterizeLayer,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const shape = activeLayer?.type === 'shape' ? activeLayer.shapeData : undefined;

  const updateShape = (patch: Partial<ShapeData>) => {
    if (!activeLayer) return;
    updateShapeLayer(activeLayer.id, patch);
  };

  const commitShape = () => {
    if (!activeLayer) return;
    commitShapeLayer(activeLayer.id);
  };

  // A selected vector shape shows its editable properties first — that is what
  // the user came to the panel for.
  if (activeLayer && shape) {
    return (
      <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-3 bg-pea-panel overflow-y-auto">
        <div>
          <span className="flex items-center space-x-1.5 text-[11px] font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
            <Sparkles size={11} className="text-sky-400" />
            <span>Shape Properties</span>
          </span>

          <div className="flex justify-between text-[11px] mb-2">
            <span className="font-medium text-pea-bright truncate max-w-[130px]">{activeLayer.name}</span>
            <span className="font-mono text-pea-text/70">
              {activeLayer.width} × {activeLayer.height}
            </span>
          </div>

          <div className="space-y-2 text-[11px]">
            <label className="flex items-center justify-between">
              <span className="text-pea-text/70">
                Fill ({shape.kind === 'ellipse' ? 'ellipse' : 'rectangle'})
              </span>
              <input
                type="color"
                aria-label="Shape fill color"
                value={/^#[0-9a-fA-F]{6}$/.test(shape.fill) ? shape.fill : '#3b82f6'}
                onChange={(e) => updateShape({ fill: e.target.value })}
                onBlur={commitShape}
                className="w-8 h-6 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center justify-between">
              <span className="text-pea-text/70">Stroke</span>
              <input
                type="color"
                aria-label="Shape stroke color"
                value={/^#[0-9a-fA-F]{6}$/.test(shape.stroke) ? shape.stroke : '#1d4ed8'}
                onChange={(e) => updateShape({ stroke: e.target.value })}
                onBlur={commitShape}
                className="w-8 h-6 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center justify-between">
              <span className="text-pea-text/70">Stroke width</span>
              <input
                type="number"
                min={0}
                max={100}
                aria-label="Shape stroke width"
                value={shape.strokeWidth}
                onChange={(e) => updateShape({ strokeWidth: Math.max(0, Number(e.target.value)) })}
                onBlur={commitShape}
                className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-none"
              />
            </label>

            {shape.kind === 'rect' && (
              <label className="flex items-center justify-between">
                <span className="text-pea-text/70">Corner radius</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  aria-label="Shape corner radius"
                  value={shape.cornerRadius ?? 0}
                  onChange={(e) => updateShape({ cornerRadius: Math.max(0, Number(e.target.value)) })}
                  onBlur={commitShape}
                  className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-none"
                />
              </label>
            )}

            <div className="flex justify-between text-[10px] text-pea-text/60 pt-1">
              <span>Position</span>
              <span className="font-mono">
                {activeLayer.x}, {activeLayer.y}
              </span>
            </div>

            <p className="text-[10px] text-pea-text/50 leading-relaxed pt-1">
              Edits re-render from the vector definition, so edges stay sharp at any size.
            </p>

            <button
              type="button"
              onClick={() => rasterizeLayer(activeLayer.id)}
              className="w-full px-2 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-[11px] transition-colors cursor-pointer"
            >
              Rasterize shape
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-4 bg-pea-panel overflow-y-auto">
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
