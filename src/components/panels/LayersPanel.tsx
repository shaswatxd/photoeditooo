import React, { useRef, useEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { BlendMode, LayerColorLabel } from '../../types/editor';
import { Layer } from '../../core/Layer';
import { sanitizeFilename } from '../../utils/canvasHelper';
import { cropCanvas, opaqueBounds, renderLayerAlone } from '../../core/io/exportRender';
import { downloadBytes } from '../../core/io/download';
import { notify } from '../common/ToastContainer';
import { useLongPress } from '../../hooks/useLongPress';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Contrast,
  FolderPlus,
  Folder,
  FolderOpen,
  Paintbrush,
  Move,
  Grid,
  CornerDownRight,
  CircleDot,
  Link2,
} from 'lucide-react';

const COLOR_LABEL_BORDER: Record<LayerColorLabel, string> = {
  none: '',
  red: 'border-l-4 border-l-red-500',
  orange: 'border-l-4 border-l-orange-500',
  yellow: 'border-l-4 border-l-yellow-400',
  green: 'border-l-4 border-l-emerald-500',
  blue: 'border-l-4 border-l-blue-500',
  violet: 'border-l-4 border-l-purple-500',
  gray: 'border-l-4 border-l-gray-500',
};

const BLEND_MODES: { label: string; value: BlendMode }[] = [
  { label: 'Normal', value: 'source-over' },
  { label: 'Dissolve', value: 'dissolve' },
  { label: 'Darken', value: 'darken' },
  { label: 'Multiply', value: 'multiply' },
  { label: 'Color burn', value: 'color-burn' },
  { label: 'Linear burn', value: 'linear-burn' },
  { label: 'Darker color', value: 'darker-color' },
  { label: 'Lighten', value: 'lighten' },
  { label: 'Screen', value: 'screen' },
  { label: 'Color dodge', value: 'color-dodge' },
  { label: 'Linear dodge (Add)', value: 'linear-dodge' },
  { label: 'Lighter color', value: 'lighter-color' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Soft light', value: 'soft-light' },
  { label: 'Hard light', value: 'hard-light' },
  { label: 'Vivid light', value: 'vivid-light' },
  { label: 'Linear light', value: 'linear-light' },
  { label: 'Pin light', value: 'pin-light' },
  { label: 'Hard mix', value: 'hard-mix' },
  { label: 'Difference', value: 'difference' },
  { label: 'Exclusion', value: 'exclusion' },
  { label: 'Subtract', value: 'subtract' },
  { label: 'Divide', value: 'divide' },
  { label: 'Hue', value: 'hue' },
  { label: 'Saturation', value: 'saturation' },
  { label: 'Color', value: 'color' },
  { label: 'Luminosity', value: 'luminosity' },
];

// Live mini-canvas thumbnail of the actual layer raster buffer
const LayerThumbnail: React.FC<{ layer: Layer }> = ({ layer }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (layer.type === 'text') return;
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
  }, [layer, layer.canvas, layer.contentVersion]);

  if (layer.type === 'text') {
    return (
      <div
        className={`w-7 h-5 flex items-center justify-center font-serif font-black text-xs bg-white text-pea-darkest border rounded-2xs pointer-events-none transition-all shadow-inner ${
          layer.editingTarget === 'layer' ? 'ring-1 ring-pea-bright border-pea-bright' : 'border-pea-border'
        }`}
        title="Type layer"
      >
        T
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={28}
      height={20}
      className={`border rounded-2xs bg-pea-darkest pointer-events-none transition-all ${
        layer.editingTarget === 'layer' ? 'border-pea-bright ring-1 ring-pea-bright' : 'border-pea-border'
      }`}
    />
  );
};

// Live mini-canvas thumbnail of the Layer Mask buffer
const LayerMaskThumbnail: React.FC<{ layer: Layer }> = ({ layer }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layer.maskCanvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    try {
      ctx.drawImage(layer.maskCanvas, 0, 0, canvas.width, canvas.height);
    } catch {
      // Ignore boundary errors
    }
  }, [layer, layer.maskCanvas, layer.contentVersion]);

  return (
    <canvas
      ref={canvasRef}
      width={28}
      height={20}
      className={`border rounded-2xs bg-black pointer-events-none transition-all ${
        layer.editingTarget === 'mask' ? 'border-white ring-1 ring-white' : 'border-pea-border opacity-80'
      }`}
    />
  );
};

export const LayersPanel: React.FC = () => {
  const {
    layers,
    activeLayerId,
    selectedLayerIds,
    selectLayer,
    setLayerVisibility,
    toggleSelectedLayersVisibility,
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
    deleteSelectedLayers,
    mergeSelectedLayers,
    reorderLayers,
    openModal,
    addLayerMask,
    setLayerEditingTarget,
    createLayerGroup,
    toggleGroupExpanded,
    addAdjustmentLayer,
    openTextEditor,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const activeIndex = layers.findIndex((l) => l.id === activeLayerId);
  const replaceSmartInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const handleReplaceSmartFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetIdRef.current;
    e.target.value = '';
    replaceTargetIdRef.current = null;
    if (!file || !targetId) return;

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode that image file.'));
        el.src = url;
      });
      const state = useEditorStore.getState();
      const target = state.layers.find((l) => l.id === targetId);
      if (target && target.replaceSmartObjectContents(img)) {
        useEditorStore.setState({ layers: [...state.layers], isDirty: true });
        state.pushHistory(`Replace Smart Object contents (${target.name})`);
        notify(`Replaced contents of "${target.name}"`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to replace Smart Object image.', 'error');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Reversed for top-down layer stack display (top layer at top of UI list)
  const displayLayers = [...layers].reverse();

  // Rows of deleted layers stay a moment to fade out instead of vanishing.
  // Not when the whole list changes (another document, a merge of many).
  const docId = useEditorStore((state) => state.document.id);
  const [ghosts, setGhosts] = useState<{ layer: Layer; index: number }[]>([]);
  const lastRowsRef = useRef<{ docId: string; rows: Layer[] }>({ docId, rows: displayLayers });
  const ghostTimersRef = useRef<number[]>([]);
  useEffect(() => {
    const last = lastRowsRef.current;
    const rows = [...layers].reverse();
    lastRowsRef.current = { docId, rows };
    if (last.docId !== docId) return;
    const ids = new Set(rows.map((l) => l.id));
    const gone = last.rows.map((layer, index) => ({ layer, index })).filter((r) => !ids.has(r.layer.id));
    if (gone.length === 0 || gone.length > 6) return;
    setGhosts((g) => [...g, ...gone]);
    ghostTimersRef.current.push(
      window.setTimeout(() => setGhosts((g) => g.filter((x) => !gone.includes(x))), 200)
    );
  }, [layers, docId]);
  useEffect(() => () => ghostTimersRef.current.forEach((t) => window.clearTimeout(t)), []);

  const rowsWithGhosts: { layer: Layer; ghost: boolean }[] = [];
  displayLayers.forEach((layer, i) => {
    for (const g of ghosts) if (g.index === i) rowsWithGhosts.push({ layer: g.layer, ghost: true });
    rowsWithGhosts.push({ layer, ghost: false });
  });
  for (const g of ghosts) if (g.index >= displayLayers.length) rowsWithGhosts.push({ layer: g.layer, ghost: true });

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

  const pressedLayerRef = useRef<Layer | null>(null);
  // Touch long-press opens the menu when holding an already-selected layer
  // (single or multi), or toggles an unselected layer into the selection.
  const longPress = useLongPress((x, y) => {
    const layer = pressedLayerRef.current;
    if (!layer) return;
    const currentSelected = useEditorStore.getState().selectedLayerIds;
    if (
      (currentSelected.length === 1 && currentSelected[0] === layer.id) ||
      (currentSelected.length > 1 && currentSelected.includes(layer.id))
    ) {
      openLayerMenuAt(x, y, layer);
    } else {
      selectLayer(layer.id, 'toggle');
    }
  });

  // Opened by desktop right-click.
  const openLayerMenuAt = (x: number, y: number, layer: Layer) => {
    const currentState = useEditorStore.getState();
    const isMultiHit =
      currentState.selectedLayerIds.length > 1 && currentState.selectedLayerIds.includes(layer.id);
    if (!isMultiHit) {
      selectLayer(layer.id, 'single');
    }
    const store = useEditorStore.getState();
    const selectedCount = store.selectedLayerIds.length;

    if (selectedCount > 1) {
      const selectedSet = new Set(store.selectedLayerIds);
      const selectedLayers = store.layers.filter((l) => selectedSet.has(l.id));
      const allVisible = selectedLayers.every((l) => l.visible);
      store.openContextMenu({
        x,
        y,
        title: `${selectedCount} Selected Layers`,
        items: [
          {
            label: `Duplicate ${selectedCount} Layers`,
            onClick: () => store.duplicateSelectedLayers(),
          },
          {
            label: `Delete ${selectedCount} Layers`,
            shortcut: 'Del',
            disabled: store.layers.length <= 1,
            onClick: () => store.deleteSelectedLayers(),
          },
          { divider: true },
          {
            label: allVisible ? `Hide ${selectedCount} Layers` : `Show ${selectedCount} Layers`,
            onClick: () => store.toggleSelectedLayersVisibility(!allVisible),
          },
          {
            label: `Merge Selected (${selectedCount})`,
            shortcut: 'Ctrl+E',
            onClick: () => store.mergeSelectedLayers(),
          },
          {
            label: `Group ${selectedCount} Layers`,
            shortcut: 'Ctrl+G',
            onClick: () => store.groupSelectedLayers(),
          },
          { divider: true },
          {
            label: 'Select active layer only',
            onClick: () => store.selectLayer(layer.id, 'single'),
          },
        ],
      });
      return;
    }

    store.openContextMenu({
      x,
      y,
      title: `Layer: ${layer.name}`,
      items: [
        {
          label: 'Duplicate layer',
          shortcut: 'Ctrl+J',
          onClick: () => store.duplicateLayer(layer.id),
        },
        {
          label: 'Delete layer',
          shortcut: 'Del',
          disabled: store.layers.length <= 1,
          onClick: () => store.deleteLayer(layer.id),
        },
        ...(layer.type === 'text'
          ? [
              { divider: true },
              {
                label: 'Edit text…',
                onClick: () => store.openTextEditor(layer.id),
              },
              {
                label: 'Convert text to pixels',
                onClick: () => store.rasterizeLayer(layer.id),
              },
            ]
          : []),
        ...(layer.type === 'smart-object'
          ? [
              { divider: true },
              {
                label: 'Replace contents…',
                onClick: () => {
                  replaceTargetIdRef.current = layer.id;
                  replaceSmartInputRef.current?.click();
                },
              },
              {
                label: 'Reset to original size',
                onClick: () => store.resetSmartObjectSize(layer.id),
              },
              {
                label: 'Rasterize Smart Object',
                onClick: () => store.rasterizeLayer(layer.id),
              },
            ]
          : layer.type !== 'group' && layer.type !== 'adjustment'
            ? [
                { divider: true },
                {
                  label: 'Convert to Smart Object',
                  onClick: () => store.convertToSmartObject(layer.id),
                },
              ]
            : []),
        { divider: true },
        {
          label: 'Merge down',
          shortcut: 'Ctrl+E',
          disabled: store.layers.findIndex((l) => l.id === layer.id) <= 0,
          onClick: () => store.mergeDown(layer.id),
        },
        {
          label: 'Shadow and outline…',
          onClick: () => store.openModal('layer-styles'),
        },
        ...(layer.filters.length > 0
          ? [
              {
                label: `Smart Filters (${layer.filters.length})`,
                submenu: [
                  ...layer.filters.flatMap((filter) => [
                    {
                      label: `Edit ${filter.name ?? filter.filter}…`,
                      onClick: () => store.editSmartFilter(layer.id, filter.id),
                    },
                    {
                    label: `${filter.name ?? filter.filter}`,
                    checked: filter.enabled,
                    onClick: () =>
                      store.setSmartFilterEnabled(layer.id, filter.id, !filter.enabled),
                    },
                  ]),
                  { divider: true },
                  {
                    label: 'Remove all smart filters',
                    onClick: () => store.removeSmartFilters(layer.id),
                  },
                ],
              },
            ]
          : []),
        { divider: true },
        {
          label: layer.maskCanvas ? 'Delete layer mask' : 'Add layer mask',
          onClick: () => {
            if (layer.maskCanvas) {
              store.removeLayerMask(layer.id);
            } else {
              store.addLayerMask(layer.id, true);
            }
          },
        },
        ...(layer.maskCanvas
          ? [
              {
                label: layer.maskEnabled ? 'Disable layer mask' : 'Enable layer mask',
                onClick: () => store.toggleLayerMaskEnabled(layer.id),
              },
              {
                label: 'Invert layer mask',
                onClick: () => {
                  layer.invertMask();
                  useEditorStore.setState({ layers: [...store.layers] });
                  store.pushHistory('Invert mask');
                },
              },
            ]
          : []),
        {
          label: layer.clippingMask ? 'Release clipping mask' : 'Create clipping mask',
          shortcut: 'Ctrl+Alt+G',
          onClick: () => store.toggleClippingMask(layer.id),
        },
        {
          label: 'Group layers',
          shortcut: 'Ctrl+G',
          onClick: () => store.groupSelectedLayers(),
        },
        { divider: true },
        {
          label: 'Color label',
          submenu: [
            { label: 'None', onClick: () => store.setLayerColorLabel(layer.id, 'none') },
            { label: 'Red', colorDot: '#ef4444', onClick: () => store.setLayerColorLabel(layer.id, 'red') },
            { label: 'Orange', colorDot: '#f97316', onClick: () => store.setLayerColorLabel(layer.id, 'orange') },
            { label: 'Yellow', colorDot: '#eab308', onClick: () => store.setLayerColorLabel(layer.id, 'yellow') },
            { label: 'Green', colorDot: '#22c55e', onClick: () => store.setLayerColorLabel(layer.id, 'green') },
            { label: 'Blue', colorDot: '#3b82f6', onClick: () => store.setLayerColorLabel(layer.id, 'blue') },
            { label: 'Violet', colorDot: '#a855f7', onClick: () => store.setLayerColorLabel(layer.id, 'violet') },
            { label: 'Gray', colorDot: '#9ca3af', onClick: () => store.setLayerColorLabel(layer.id, 'gray') },
          ],
        },
        { divider: true },
        {
          label: layer.locked ? 'Unlock layer' : 'Lock layer',
          onClick: () => store.setLayerLocked(layer.id, !layer.locked),
        },
        {
          label: layer.visible ? 'Hide layer' : 'Show layer',
          onClick: () => store.setLayerVisibility(layer.id, !layer.visible),
        },
        { divider: true },
        {
          label: 'Invert colors',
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
            store.pushHistory('Invert layer');
          },
        },
        {
          label: 'Black and white',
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
            store.pushHistory('Desaturate layer');
          },
        },
        {
          label: 'Clear content',
          disabled: layer.locked,
          onClick: () => {
            if (!layer.locked) {
              layer.clear();
              useEditorStore.setState({ layers: [...store.layers] });
              store.pushHistory('Clear layer');
            }
          },
        },
        { divider: true },
        {
          label: 'Quick export as PNG',
          onClick: () => {
            // The layer as the canvas shows it (mask, filters, styles, a group's
            // children), trimmed to the pixels it actually covers.
            const { document: doc, layers: all } = useEditorStore.getState();
            const full = renderLayerAlone(layer, all, doc.width, doc.height);
            const bounds = opaqueBounds(full);
            const out = bounds ? cropCanvas(full, bounds) : full;
            const safeName = sanitizeFilename(layer.name.replace(/\s+/g, '_'), 'layer');
            out.toBlob((blob) => {
              if (!blob) {
                notify('The layer could not be saved as PNG', 'error');
                return;
              }
              void blob.arrayBuffer().then((buffer) => {
                downloadBytes(new Uint8Array(buffer), `${safeName}.png`, 'image/png');
              });
            }, 'image/png');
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
            className="flex-1 bg-pea-darkest border border-pea-border text-pea-bright px-2 py-0.5 text-xs focus:outline-hidden focus:border-pea-accent"
          >
            {BLEND_MODES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>

          <div className="flex items-center space-x-1 w-28 justify-end">
            <span className="text-ui-xs text-pea-text" title="How see-through the whole layer is, styles included">Opacity</span>
            <input
              type="number"
              min="0"
              max="100"
              aria-label="Layer opacity in percent"
              disabled={!activeLayer}
              value={activeLayer ? Math.round(activeLayer.opacity * 100) : 100}
              onChange={(e) => activeLayer && setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
              onBlur={() => activeLayer && commitLayerOpacity(activeLayer.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-12 min-w-0 bg-pea-darkest border border-pea-border text-pea-bright px-1 py-0.5 text-right font-mono text-xs tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-ui-xs">%</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-0.5">
          <div className="flex items-center space-x-1">
            <span className="text-ui-xs text-pea-text/70 mr-0.5">Lock</span>
            {/* Lock Transparent Pixels */}
            <button
              onClick={() => activeLayer && setLayerLockTransparent(activeLayer.id, !activeLayer.lockTransparent)}
              disabled={!activeLayer}
              title="Lock transparent pixels"
              className={`p-1.5 sm:p-0.5 rounded-2xs cursor-pointer touch-manipulation ${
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
              className={`p-1.5 sm:p-0.5 rounded-2xs cursor-pointer touch-manipulation ${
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
              className={`p-1.5 sm:p-0.5 rounded-2xs cursor-pointer touch-manipulation ${
                activeLayer?.lockPosition ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              <Move size={11} />
            </button>
            {/* Lock All */}
            <button
              onClick={() => activeLayer && setLayerLocked(activeLayer.id, !activeLayer.locked)}
              disabled={!activeLayer}
              title={activeLayer?.locked ? 'Unlock layer' : 'Lock all'}
              className={`p-1.5 sm:p-0.5 rounded-2xs cursor-pointer touch-manipulation ${
                activeLayer?.locked ? 'text-amber-400 bg-amber-400/20' : 'text-pea-text/60 hover:text-pea-bright'
              }`}
            >
              {activeLayer?.locked ? <Lock size={11} /> : <Unlock size={11} />}
            </button>
          </div>

          <div className="flex items-center space-x-1 w-28 justify-end">
            <span className="text-ui-xs text-pea-text" title="How see-through the layer's pixels are. Shadow and outline-solid styles stay as they are">Fill</span>
            <input
              type="number"
              min="0"
              max="100"
              aria-label="Layer fill in percent"
              disabled={!activeLayer}
              value={activeLayer ? Math.round((activeLayer.fillOpacity ?? 1.0) * 100) : 100}
              onChange={(e) => activeLayer && setLayerFillOpacity(activeLayer.id, Number(e.target.value) / 100)}
              onBlur={() => activeLayer && commitLayerFillOpacity(activeLayer.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-12 min-w-0 bg-pea-darkest border border-pea-border text-pea-bright px-1 py-0.5 text-right font-mono text-xs tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-ui-xs">%</span>
          </div>
        </div>
      </div>

      {/* Multi-selection bar when 2+ layers are selected */}
      {selectedLayerIds.length > 1 && (
        <div className="px-2 py-1 bg-pea-accent/15 border-b border-pea-accent/30 flex items-center justify-between text-ui-xs">
          <span className="text-pea-bright font-medium">{selectedLayerIds.length} layers selected</span>
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() => toggleSelectedLayersVisibility()}
              className="px-1.5 py-0.5 rounded bg-pea-darker hover:bg-pea-hover text-pea-text hover:text-pea-bright border border-pea-border cursor-pointer"
              title="Toggle visibility of selected layers"
            >
              Show/Hide
            </button>
            <button
              type="button"
              onClick={() => mergeSelectedLayers()}
              className="px-1.5 py-0.5 rounded bg-pea-darker hover:bg-pea-hover text-pea-text hover:text-pea-bright border border-pea-border cursor-pointer"
              title="Merge selected layers"
            >
              Merge
            </button>
          </div>
        </div>
      )}

      {/* Layer List Items with drag-and-drop reordering & live thumbnails */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/50 bg-pea-panel">
        {displayLayers.length === 0 && (
          <div className="p-4 text-center text-pea-text/50 text-ui-xs space-y-1">
            <div>No open document</div>
            <div className="text-ui-xs">Create a new project or open a file</div>
          </div>
        )}
        {rowsWithGhosts.map(({ layer, ghost }) => {
          if (ghost) {
            return (
              <div
                key={`gone-${layer.id}`}
                aria-hidden="true"
                className="animate-row-out flex items-center gap-2 px-2 py-2 sm:py-1.5 pointer-events-none overflow-hidden text-pea-text"
              >
                {layer.type !== 'group' && <LayerThumbnail layer={layer} />}
                <span className="truncate text-xs">{layer.name}</span>
              </div>
            );
          }
          const isActive = layer.id === activeLayerId;
          const isSelected = selectedLayerIds.includes(layer.id);
          const colorBorder = COLOR_LABEL_BORDER[layer.colorLabel || 'none'];
          const isChild = Boolean(layer.groupId);

          return (
            <div
              key={layer.id}
              draggable
              onDragStart={(e) => handleDragStart(e, layer.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(e, layer.id)}
              onClick={(e) => {
                if (e.shiftKey) {
                  selectLayer(layer.id, 'range');
                } else if (e.ctrlKey || e.metaKey) {
                  selectLayer(layer.id, 'toggle');
                } else {
                  selectLayer(layer.id, 'single');
                }
              }}
              onDoubleClick={() => {
                if (layer.type === 'text') {
                  openTextEditor(layer.id);
                } else {
                  openModal('layer-styles');
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openLayerMenuAt(e.clientX, e.clientY, layer);
              }}
              onPointerDown={(e) => {
                pressedLayerRef.current = layer;
                longPress.onPointerDown(e);
              }}
              onPointerMove={longPress.onPointerMove}
              onPointerUp={longPress.onPointerUp}
              onPointerLeave={longPress.onPointerLeave}
              onPointerCancel={longPress.onPointerCancel}
              onClickCapture={longPress.onClickCapture}
              aria-selected={isSelected}
              className={`animate-row-in flex items-center px-2 py-2 sm:py-1.5 cursor-pointer transition-colors duration-150 touch-manipulation ${
                isActive
                  ? 'bg-pea-accent/35 text-white font-medium'
                  : isSelected
                  ? 'bg-pea-accent/20 text-pea-bright'
                  : 'hover:bg-pea-hover/70 text-pea-text'
              } ${colorBorder} ${isChild ? 'pl-6' : ''} ${layer.clippingMask ? 'pl-7' : ''}`}
            >
              {/* Clipping mask arrow indicator */}
              {layer.clippingMask && (
                <CornerDownRight size={12} className="text-pea-accent mr-1 -ml-1 opacity-80" />
              )}

              {/* Group expand / collapse toggle */}
              {layer.isGroup && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleGroupExpanded(layer.id);
                  }}
                  className="p-1.5 sm:p-0.5 text-pea-text hover:text-white mr-1 touch-manipulation"
                >
                  {layer.expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              )}

              {/* Visibility Eye */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setLayerVisibility(layer.id, !layer.visible);
                }}
                className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright mr-1 touch-manipulation"
                title={layer.visible ? 'Hide layer' : 'Show layer'}
                aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                aria-pressed={layer.visible}
              >
                {layer.visible ? <Eye size={14} /> : <EyeOff size={14} className="opacity-40" />}
              </button>

              {/* Lock Toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setLayerLocked(layer.id, !layer.locked);
                }}
                className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright mr-1 touch-manipulation"
                title={layer.locked ? 'Unlock layer' : 'Lock layer so it cannot be changed'}
                aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
                aria-pressed={layer.locked}
              >
                {layer.locked ? (
                  <Lock size={12} className="text-amber-400" />
                ) : (
                  <Unlock size={12} className="opacity-20 hover:opacity-100" />
                )}
              </button>

              {/* Group icon or Live Thumbnail Preview */}
              {layer.isGroup ? (
                <div className="flex items-center justify-center w-7 h-5 mr-2 bg-pea-darkest rounded border border-pea-border text-amber-400">
                  {layer.expanded ? <FolderOpen size={13} /> : <Folder size={13} />}
                </div>
              ) : (
                <div className="flex items-center space-x-1 mr-2">
                  {/* Layer raster thumbnail */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      selectLayer(layer.id);
                      setLayerEditingTarget(layer.id, 'layer');
                    }}
                    title="Edit the layer"
                    className="cursor-pointer"
                  >
                    <LayerThumbnail layer={layer} />
                  </div>

                  {/* Dual Thumbnail: Layer Mask Thumbnail */}
                  {layer.maskCanvas && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        selectLayer(layer.id);
                        setLayerEditingTarget(layer.id, 'mask');
                      }}
                      title="Edit the mask. Black hides, white shows"
                      className="cursor-pointer flex items-center"
                    >
                      <Link2 size={10} className="text-pea-text/50 mr-0.5" />
                      <LayerMaskThumbnail layer={layer} />
                    </div>
                  )}
                </div>
              )}

              {/* Title & Stats */}
              <span className="flex-1 min-w-0 truncate text-xs" title={layer.type === 'adjustment' ? 'Adjustment layer' : layer.type === 'smart-object' ? 'Smart Object (lossless transforms)' : undefined}>
                {layer.name}
              </span>
              {layer.type === 'smart-object' && (
                <span
                  className="text-ui-xs font-bold text-sky-300 px-1 bg-pea-darkest rounded border border-sky-500/40 mr-1"
                  title="Smart Object — transforms stay crisp from original source pixels"
                >
                  SO
                </span>
              )}
              {(layer.styles?.dropShadow?.enabled ||
                layer.styles?.innerShadow?.enabled ||
                layer.styles?.outerGlow?.enabled ||
                layer.styles?.innerGlow?.enabled ||
                layer.styles?.satin?.enabled ||
                layer.styles?.bevelEmboss?.enabled ||
                layer.styles?.stroke?.enabled ||
                layer.styles?.colorOverlay?.enabled ||
                layer.styles?.gradientOverlay?.enabled) && (
                <span
                  className="text-ui-xs font-bold text-pea-accent px-1 bg-pea-darkest rounded border border-pea-accent/40 mr-1"
                  title="Active layer styles"
                >
                  fx
                </span>
              )}
              {layer.filters.length > 0 && (
                <span
                  className="text-ui-xs font-bold text-emerald-300 px-1 bg-pea-darkest rounded border border-emerald-500/40 mr-1"
                  title={`Smart filters: ${layer.filters
                    .map((filter) => `${filter.enabled ? '' : 'off '}${filter.name ?? filter.filter}`)
                    .join(', ')}`}
                >
                  sf {layer.filters.length}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Hidden file input for Smart Object Replace Contents */}
      <input
        ref={replaceSmartInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleReplaceSmartFile}
      />
      {/* Footer Action Buttons with Layer Up/Down Reorder */}
      <div className="h-8 bg-pea-darker border-t border-pea-border flex items-center justify-between px-2">
        {/* Layer order adjustments */}
        <div className="flex items-center space-x-0.5">
          <button
            onClick={moveLayerUp}
            disabled={activeIndex >= layers.length - 1}
            title="Move layer up"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-25"
          >
            <ChevronUp size={14} />
          </button>
          <button
            onClick={moveLayerDown}
            disabled={activeIndex <= 0}
            title="Move layer down"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-25"
          >
            <ChevronDown size={14} />
          </button>
        </div>

        {/* Layer Actions */}
        <div className="flex items-center space-x-1">
          <button
            onClick={() => openModal('layer-styles')}
            disabled={!activeLayer}
            title="Layer style: shadow, outline and more"
            className="px-1.5 py-0.5 text-pea-text hover:text-pea-accent hover:bg-pea-hover rounded-xs font-mono font-bold text-xs disabled:opacity-25"
          >
            fx
          </button>

          {/* Add Layer Mask button */}
          <button
            onClick={() => activeLayer && addLayerMask(activeLayer.id)}
            disabled={!activeLayer || Boolean(activeLayer.maskCanvas) || activeLayer.isGroup}
            title="Add layer mask"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <CircleDot size={13} />
          </button>

          {/* New Adjustment Layer */}
          <button
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const store = useEditorStore.getState();
              store.openContextMenu({
                x: rect.left,
                y: Math.max(10, rect.top - 240),
                title: 'New adjustment layer',
                items: [
                  {
                    label: 'Brightness / contrast',
                    onClick: () => addAdjustmentLayer('brightness-contrast', { brightness: 15, contrast: 15 }),
                  },
                  {
                    label: 'Levels',
                    onClick: () =>
                      addAdjustmentLayer('levels', {
                        inBlack: 0,
                        inGamma: 1.0,
                        inWhite: 255,
                        outBlack: 0,
                        outWhite: 255,
                      }),
                  },
                  {
                    label: 'Curves',
                    onClick: () => addAdjustmentLayer('curves', {}),
                  },
                  {
                    label: 'Hue / saturation',
                    onClick: () => addAdjustmentLayer('hue-saturation', { hue: 0, saturation: 20 }),
                  },
                  {
                    label: 'Invert',
                    onClick: () => addAdjustmentLayer('invert'),
                  },
                  {
                    label: 'Black & white',
                    onClick: () => addAdjustmentLayer('black-white'),
                  },
                  {
                    label: 'Sepia',
                    onClick: () => addAdjustmentLayer('sepia', { amount: 1.0 }),
                  },
                  {
                    label: 'Threshold',
                    onClick: () => addAdjustmentLayer('threshold', { threshold: 128 }),
                  },
                  {
                    label: 'Posterize',
                    onClick: () => addAdjustmentLayer('posterize', { levels: 4 }),
                  },
                ],
              });
            }}
            disabled={!activeLayer}
            title="New adjustment layer"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <Contrast size={13} />
          </button>

          {/* New Folder / Group */}
          <button
            onClick={() => createLayerGroup()}
            title="New group (Ctrl+G)"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs"
          >
            <FolderPlus size={13} />
          </button>

          <button
            onClick={() => addLayer()}
            title="Create new layer"
            className="p-1.5 sm:p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs"
          >
            <Plus size={14} />
          </button>

          <button
            onClick={() => {
              if (selectedLayerIds.length > 1) {
                deleteSelectedLayers();
              } else if (activeLayer) {
                deleteLayer(activeLayer.id);
              }
            }}
            disabled={layers.length <= 1}
            title={selectedLayerIds.length > 1 ? `Delete ${selectedLayerIds.length} selected layers` : 'Delete layer'}
            className="p-1.5 sm:p-1 text-pea-text hover:text-red-400 hover:bg-pea-hover rounded-xs disabled:opacity-30"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
