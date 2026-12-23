import React, { useState } from 'react';
import { Shapes } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { Layer } from '../../core/Layer';
import {
  buildStickerSvg,
  StickerCategory,
  VECTOR_STICKERS,
  VectorSticker,
} from '../../core/stickers';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

const CATEGORIES: Array<{ id: StickerCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'badges', label: 'Badges' },
  { id: 'callouts', label: 'Callouts' },
  { id: 'icons', label: 'Icons' },
];

export const StickersModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [category, setCategory] = useState<StickerCategory | 'all'>('all');
  const [selected, setSelected] = useState<VectorSticker>(VECTOR_STICKERS[0]);
  const [fill, setFill] = useState(VECTOR_STICKERS[0].defaultFill);
  const [stroke, setStroke] = useState(VECTOR_STICKERS[0].defaultStroke || '#ffffff');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [size, setSize] = useState(() => Math.min(320, Math.max(120, Math.round(Math.min(doc.width, doc.height) * 0.25))));

  const filtered =
    category === 'all'
      ? VECTOR_STICKERS
      : VECTOR_STICKERS.filter((s) => s.category === category);

  const handleSelectSticker = (s: VectorSticker) => {
    setSelected(s);
    setFill(s.defaultFill);
    setStroke(s.defaultStroke || '#ffffff');
  };

  const handleInsert = () => {
    const svgText = buildStickerSvg(selected, fill, stroke, strokeWidth, size);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const layer = new Layer({ name: selected.name, width: size, height: size });
      layer.x = Math.round((doc.width - size) / 2);
      layer.y = Math.round((doc.height - size) / 2);
      layer.ctx.drawImage(img, 0, 0, size, size);

      const nextLayers = [...layers, layer];
      useEditorStore.setState({
        layers: nextLayers,
        activeLayerId: layer.id,
        selectedLayerIds: [layer.id],
        activeTool: 'move',
      });
      pushHistory(`Insert ${selected.name}`);
      notify(`Inserted ${selected.name} — drag to position`, 'success');
      openModal(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Could not render sticker', 'error');
    };
    img.src = url;
  };

  return (
    <Modal
      open={modalOpen === 'stickers'}
      onClose={() => openModal(null)}
      titleId="stickers-modal-title"
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Shapes size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Stickers, Arrows & Badges</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleInsert}>
            Insert on canvas
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {/* Category pills */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                category === c.id
                  ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                  : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Sticker grid */}
        <div className="grid grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
          {filtered.map((s) => {
            const isSel = selected.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectSticker(s)}
                className={`flex flex-col items-center gap-1.5 p-2.5 rounded-md border cursor-pointer ${
                  isSel
                    ? 'bg-pea-accent/15 border-pea-accent text-pea-bright'
                    : 'bg-pea-darkest border-pea-border text-pea-text hover:bg-pea-hover hover:text-pea-bright'
                }`}
              >
                <svg viewBox="0 0 100 100" className="w-10 h-10" aria-hidden="true">
                  {s.paths.map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      fill={idx === 0 ? (isSel ? fill : s.defaultFill) : (isSel ? stroke : s.defaultStroke || '#ffffff')}
                      stroke={idx === 0 && (isSel ? strokeWidth : 3) > 0 ? (isSel ? stroke : s.defaultStroke || '#ffffff') : 'none'}
                      strokeWidth={idx === 0 ? (isSel ? strokeWidth : 3) : 0}
                      strokeLinejoin="round"
                    />
                  ))}
                </svg>
                <span className="text-ui-xs truncate max-w-full">{s.name}</span>
              </button>
            );
          })}
        </div>

        {/* Customization controls */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-pea-border/70">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1.5">
              <span className="text-pea-bright">Fill</span>
              <input
                type="color"
                value={fill}
                onChange={(e) => setFill(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer bg-transparent"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-pea-bright">Outline</span>
              <input
                type="color"
                value={stroke}
                onChange={(e) => setStroke(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer bg-transparent"
              />
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Outline width</span>
              <span className="font-mono text-pea-accent">{strokeWidth}px</span>
            </div>
            <input aria-label="Outline width"
              type="range"
              min={0}
              max={10}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Size</span>
              <span className="font-mono text-pea-accent">{size} × {size} px</span>
            </div>
            <input aria-label="Size"
              type="range"
              min={48}
              max={800}
              step={8}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
