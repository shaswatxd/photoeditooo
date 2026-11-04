import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { BlendMode } from '../../types/editor';
import { Layer } from '../../core/Layer';
import { sanitizeFilename } from '../../utils/canvasHelper';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  SquareDashed,
  Contrast,
  FolderPlus,
  Paintbrush,
  Move,
  Grid,
} from 'lucide-react';

const BLEND_MODES: { label: string; value: BlendMode }[] = [
  { label: 'Normal', value: 'source-over' },
  { label: 'Multiply', value: 'multiply' },
  { label: 'Screen', value: 'screen' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Darken', value: 'darken' },
  { label: 'Lighten', value: 'lighten' },
  { label: 'Color Dodge', value: 'color-dodge' },
  { label: 'Color Burn', value: 'color-burn' },
  { label: 'Hard Light', value: 'hard-light' },
  { label: 'Soft Light', value: 'soft-light' },
  { label: 'Difference', value: 'difference' },
  { label: 'Exclusion', value: 'exclusion' },
];

// Live mini-canvas thumbnail of the actual layer raster buffer
const LayerThumbnail: React.FC<{ layer: Layer }> = ({ layer }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Checkerboard background
    const patternSize = 4;
    for (let x = 0; x < canvas.width; x += patternSize) {
      for (let y = 0; y < canvas.height; y += patternSize) {
        ctx.fillStyle = (Math.floor(x / patternSize) + Math.floor(y / patternSize)) % 2 === 0 ? '#1f2127' : '#2b2d35';
        ctx.fillRect(x, y, patternSize, patternSize);
      }
    }

    // Draw miniature layer content
    try {
      ctx.drawImage(layer.canvas, 0, 0, canvas.width, canvas.height);
    } catch {
      // Ignore boundary errors
    }
  }, [layer, layer.canvas]);

  return (
    <canvas
      ref={canvasRef}
      width={28}
      height={20}
      className="border border-pea-border rounded-2xs mr-2 bg-pea-darkest pointer-events-none"
    />
  );
};

export const LayersPanel: React.FC = () => {
  const {
    layers,
    activeLayerId,
    selectLayer,
    setLayerVisibility,
    setLayerOpacity,
    commitLayerOpacity,
    setLayerFillOpacity,
    commitLayerFillOpacity,
    setLayerBlendMode,
    setLayerLocked,
    setLayerLockTransparent,
    setLayerLockPixels,
    setLayerLockPosition,
    addLayer,
    deleteLayer,
    reorderLayers,
    openModal,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const activeIndex = layers.findIndex((l) => l.id === activeLayerId);

  // Reversed for Photoshop display order (top layer at top of UI list)
  const displayLayers = [...layers].reverse();

  const moveLayerUp = () => {
    if (activeIndex < layers.length - 1) {
      reorderLayers(activeIndex, activeIndex + 1);
    }
  };

  const moveLayerDown = () => {
    if (activeIndex > 0) {
      reorderLayers(activeIndex, activeIndex - 1);
    }
  };

  const handleDragStart = (e: React.DragEvent, layerId: string) => {
    e.dataTransfer.setData('text/plain', layerId);
  };

  const handleDrop = (e: React.DragEvent, targetLayerId: string) => {
    e.preventDefault();
    const sourceLayerId = e.dataTransfer.getData('text/plain');
    if (!sourceLayerId || sourceLayerId === targetLayerId) return;

    const sourceIndex = layers.findIndex((l) => l.id === sourceLayerId);
    const targetIndex = layers.findIndex((l) => l.id === targetLayerId);

    if (sourceIndex !== -1 && targetIndex !== -1) {
      reorderLayers(sourceIndex, targetIndex);
    }
  };

  const handleLayerContextMenu = (e: React.MouseEvent, layer: Layer) => {
    e.preventDefault();
    e.stopPropagation();

    selectLayer(layer.id);
    const store = useEditorStore.getState();

    store.openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: `Layer: ${layer.name}`,
      items: [
        {
          label: 'Duplicate Layer',
          shortcut: 'Ctrl+J',
          onClick: () => store.duplicateLayer(layer.id),
        },
        {
          label: 'Delete Layer',
          shortcut: 'Del',
          disabled: store.layers.length <= 1,
          onClick: () => store.deleteLayer(layer.id),
        },
        { divider: true },
        {
          label: 'Merge Down',
          shortcut: 'Ctrl+E',
          disabled: store.layers.findIndex((l) => l.id === layer.id) <= 0,
          onClick: () => store.mergeDown(layer.id),
        },
        {
          label: 'Layer Styles (Drop Shadow, Stroke)...',
          onClick: () => store.openModal('layer-styles'),
        },
        {
          label: layer.locked ? 'Unlock Layer' : 'Lock Layer',
          onClick: () => store.setLayerLocked(layer.id, !layer.locked),
        },
        {
          label: layer.visible ? 'Hide Layer' : 'Show Layer',
          onClick: () => store.setLayerVisibility(layer.id, !layer.visible),
        },
        { divider: true },
        {
          label: 'Invert Colors',
          shortcut: 'Ctrl+I',
          disabled: layer.locked,
          onClick: () => {
            if (layer.locked) return;
            const imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
            for (let i = 0; i < imgData.data.length; i += 4) {
              imgData.data[i] = 255 - imgData.data[i];
              imgData.data[i + 1] = 255 - imgData.data[i + 1];
              imgData.data[i + 2] = 255 - imgData.data[i + 2];
            }
            layer.ctx.putImageData(imgData, 0, 0);
            useEditorStore.setState({ layers: [...store.layers] });
            store.pushHistory('Invert Layer');
          },
        },
        {
          label: 'Desaturate (Grayscale)',
          disabled: layer.locked,
          onClick: () => {
            if (layer.locked) return;
            const imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
            for (let i = 0; i < imgData.data.length; i += 4) {
              const gray = 0.299 * imgData.data[i] + 0.587 * imgData.data[i + 1] + 0.114 * imgData.data[i + 2];
              imgData.data[i] = gray;
              imgData.data[i + 1] = gray;
              imgData.data[i + 2] = gray;
            }
            layer.ctx.putImageData(imgData, 0, 0);
            useEditorStore.setState({ layers: [...store.layers] });
            store.pushHistory('Desaturate Layer');
          },
        },
        {
          label: 'Clear Content',
          disabled: layer.locked,
          onClick: () => {
            if (!layer.locked) {
              layer.clear();
              useEditorStore.setState({ layers: [...store.layers] });
              store.pushHistory('Clear Layer');
            }
          },
        },
        { divider: true },
        {
          label: 'Quick Export as PNG',
          onClick: () => {
            const dataUrl = layer.canvas.toDataURL('image/png');
            const link = document.createElement('a');
            const safeName = sanitizeFilename(layer.name.replace(/\s+/g, '_'), 'layer');
            link.download = `${safeName}.png`;
            link.href = dataUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          },
        },
      ],
    });
  };

  return (
    <div className="flex flex-col h-full text-xs text-pea-text select-none">
      {/* Top Layer Controls: Blend mode, Opacity, Lock & Fill */}
      <div className="p-2 border-b border-pea-border bg-pea-darker/50 space-y-1.5">
        <div className="flex items-center space-x-2">
          <select
            value={activeLayer?.blendMode || 'source-over'}
            disabled={!activeLayer}
            onChange={(e) => activeLayer && setLayerBlendMode(activeLayer.id, e.target.value as BlendMode)}
            className="flex-1 bg-pea-darkest border border-pea-border text-pea-bright px-2 py-0.5 text-xs focus:outline-none focus:border-pea-accent"
          >
            {BLEND_MODES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>

          <div className="flex items-center space-x-1 w-28 justify-end">
            <span className="text-[11px] text-pea-text">Opacity:</span>
            <input
              type="number"
              min="0"
              max="100"
              disabled={!activeLayer}
              value={activeLayer ? Math.round(activeLayer.opacity * 100) : 100}
              onChange={(e) => activeLayer && setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
              onBlur={() => activeLayer && commitLayerOpacity(activeLayer.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-11 bg-pea-darkest border border-pea-border text-pea-bright px-1 py-0.5 text-right font-mono text-xs"
            />
            <span className="text-[10px]">%</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-0.5">
          <div className="flex items-center space-x-1">
            <span className="text-[11px] text-pea-text/70 mr-0.5">Lock:</span>
            {/* Lock Transparent Pixels */}
            <button
              onClick={() => activeLayer && setLayerLockTransparent(activeLayer.id, !activeLayer.lockTransparent)}
              disabled={!activeLayer}
              title="Lock transparent pixels"
              className={`p-0.5 rounded-2xs cursor-pointer ${
                activeLayer?.lockTransparent ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              <Grid size={11} />
            </button>
            {/* Lock Image Pixels */}
            <button
              onClick={() => activeLayer && setLayerLockPixels(activeLayer.id, !activeLayer.lockPixels)}
              disabled={!activeLayer}
              title="Lock image pixels (brush/drawing)"
              className={`p-0.5 rounded-2xs cursor-pointer ${
                activeLayer?.lockPixels ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              <Paintbrush size={11} />
            </button>
            {/* Lock Position */}
            <button
              onClick={() => activeLayer && setLayerLockPosition(activeLayer.id, !activeLayer.lockPosition)}
              disabled={!activeLayer}
              title="Lock position (movement)"
              className={`p-0.5 rounded-2xs cursor-pointer ${
                activeLayer?.lockPosition ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              <Move size={11} />
            </button>
            {/* Lock All */}
            <button
              onClick={() => activeLayer && setLayerLocked(activeLayer.id, !activeLayer.locked)}
              disabled={!activeLayer}
              title={activeLayer?.locked ? 'Unlock Layer' : 'Lock All'}
              className={`p-0.5 rounded-2xs cursor-pointer ${
                activeLayer?.locked ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              {activeLayer?.locked ? <Lock size={11} /> : <Unlock size={11} />}
            </button>
          </div>

          <div className="flex items-center space-x-1 w-28 justify-end">
            <span className="text-[11px] text-pea-text">Fill:</span>
            <input
              type="number"
              min="0"
              max="100"
              disabled={!activeLayer}
              value={activeLayer ? Math.round((activeLayer.fillOpacity ?? 1.0) * 100) : 100}
              onChange={(e) => activeLayer && setLayerFillOpacity(activeLayer.id, Number(e.target.value) / 100)}
              onBlur={() => activeLayer && commitLayerFillOpacity(activeLayer.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-11 bg-pea-darkest border border-pea-border text-pea-bright px-1 py-0.5 text-right font-mono text-xs"
            />
            <span className="text-[10px]">%</span>
          </div>
        </div>
      </div>

      {/* Layer List Items with drag-and-drop reordering & live thumbnails */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/50 bg-pea-panel">
        {displayLayers.length === 0 && (
          <div className="p-4 text-center text-pea-text/50 text-[11px] space-y-1">
            <div>No open document</div>
            <div className="text-[10px]">Create a new project or open a file</div>
          </div>
        )}
        {displayLayers.map((layer) => {
          const isSelected = layer.id === activeLayerId;

          return (
            <div
              key={layer.id}
              draggable
              onDragStart={(e) => handleDragStart(e, layer.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(e, layer.id)}
              onClick={() => selectLayer(layer.id)}
              onDoubleClick={() => openModal('layer-styles')}
              onContextMenu={(e) => handleLayerContextMenu(e, layer)}
              className={`flex items-center px-2 py-1.5 cursor-pointer transition-colors ${
                isSelected ? 'bg-pea-hover text-pea-bright font-medium border-l-2 border-l-pea-accent' : 'hover:bg-pea-darker/60 text-pea-text'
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
                className="p-1 text-pea-text hover:text-pea-bright mr-1"
                title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
              >
                {layer.locked ? <Lock size={12} className="text-amber-400" /> : <Unlock size={12} className="opacity-20 hover:opacity-100" />}
              </button>

              {/* Live Thumbnail Preview */}
              <LayerThumbnail layer={layer} />

              {/* Title & Stats */}
              <span className="flex-1 truncate text-xs">{layer.name}</span>
              {(layer.styles?.dropShadow?.enabled || layer.styles?.stroke?.enabled) && (
                <span className="text-[10px] font-bold text-pea-accent px-1 bg-pea-darkest rounded border border-pea-accent/40 mr-1" title="Active Layer Styles">
                  fx
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Action Buttons with Layer Up/Down Reorder */}
      <div className="h-8 bg-pea-darker border-t border-pea-border flex items-center justify-between px-2">
        {/* Layer order adjustments */}
        <div className="flex items-center space-x-0.5">
          <button
            onClick={moveLayerUp}
            disabled={activeIndex >= layers.length - 1}
            title="Move Layer Up"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-25"
          >
            <ChevronUp size={14} />
          </button>
          <button
            onClick={moveLayerDown}
            disabled={activeIndex <= 0}
            title="Move Layer Down"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-25"
          >
            <ChevronDown size={14} />
          </button>
        </div>

        {/* Photopea / Photoshop Layer Actions */}
        <div className="flex items-center space-x-1">
          <button
            onClick={() => openModal('layer-styles')}
            disabled={!activeLayer}
            title="Layer Styles / Blending Options (fx)"
            className="px-1.5 py-0.5 text-pea-text hover:text-pea-accent hover:bg-pea-hover rounded-xs font-mono font-bold text-xs disabled:opacity-25"
          >
            fx
          </button>

          <button
            onClick={() => {
              if (activeLayer) {
                const store = useEditorStore.getState();
                store.pushHistory(`Add Layer Mask (${activeLayer.name})`);
              }
            }}
            disabled={!activeLayer}
            title="Add Raster Mask"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <SquareDashed size={13} />
          </button>

          <button
            onClick={(e) => {
              const store = useEditorStore.getState();
              store.openContextMenu({
                x: e.clientX,
                y: e.clientY - 120,
                title: 'New Adjustment Layer',
                items: [
                  {
                    label: 'Brightness / Contrast & Levels...',
                    onClick: () => store.openModal('adjustments'),
                  },
                  {
                    label: 'Invert Colors',
                    onClick: () => {
                      if (activeLayer && !activeLayer.locked) {
                        const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
                        for (let i = 0; i < imgData.data.length; i += 4) {
                          imgData.data[i] = 255 - imgData.data[i];
                          imgData.data[i + 1] = 255 - imgData.data[i + 1];
                          imgData.data[i + 2] = 255 - imgData.data[i + 2];
                        }
                        activeLayer.ctx.putImageData(imgData, 0, 0);
                        useEditorStore.setState({ layers: [...store.layers] });
                        store.pushHistory('Invert Colors');
                      }
                    },
                  },
                  {
                    label: 'Black & White',
                    onClick: () => {
                      if (activeLayer && !activeLayer.locked) {
                        const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
                        for (let i = 0; i < imgData.data.length; i += 4) {
                          const gray = 0.299 * imgData.data[i] + 0.587 * imgData.data[i + 1] + 0.114 * imgData.data[i + 2];
                          imgData.data[i] = gray;
                          imgData.data[i + 1] = gray;
                          imgData.data[i + 2] = gray;
                        }
                        activeLayer.ctx.putImageData(imgData, 0, 0);
                        useEditorStore.setState({ layers: [...store.layers] });
                        store.pushHistory('Black & White');
                      }
                    },
                  },
                ],
              });
            }}
            disabled={!activeLayer}
            title="New Adjustment Layer"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <Contrast size={13} />
          </button>

          <button
            onClick={() => {
              const newLayer = addLayer(`📁 Folder ${layers.length}`);
              selectLayer(newLayer.id);
            }}
            title="New Folder / Group"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs"
          >
            <FolderPlus size={13} />
          </button>

          <button
            onClick={() => addLayer()}
            title="Create New Layer"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs"
          >
            <Plus size={14} />
          </button>

          <button
            onClick={() => activeLayer && deleteLayer(activeLayer.id)}
            disabled={layers.length <= 1}
            title="Delete Layer"
            className="p-1 text-pea-text hover:text-red-400 hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
