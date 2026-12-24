import React, { useState } from 'react';
import { Crop } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { clampDimensions } from '../../utils/canvasHelper';
import type { CanvasAnchor } from '../../core/canvasReframe';
import { Button, Modal } from '../ui';

const ANCHOR_STEPS = [0, 0.5, 1] as const;
const ROW_NAMES = ['top', 'middle', 'bottom'];
const COLUMN_NAMES = ['left', 'centre', 'right'];

function anchorName(anchor: CanvasAnchor): string {
  const row = ROW_NAMES[ANCHOR_STEPS.indexOf(anchor.y)];
  const column = COLUMN_NAMES[ANCHOR_STEPS.indexOf(anchor.x)];
  return row === 'middle' && column === 'centre' ? 'centre' : `${row} ${column}`;
}

export const CanvasSizeModal: React.FC = () => {
  const openModal = useEditorStore((s) => s.openModal);
  const doc = useEditorStore((s) => s.document);
  const resizeCanvas = useEditorStore((s) => s.resizeCanvas);
  // The dialog mounts each time it opens, so this starts from the current size.
  const [width, setWidth] = useState(String(doc.width));
  const [height, setHeight] = useState(String(doc.height));
  const [anchor, setAnchor] = useState<CanvasAnchor>({ x: 0.5, y: 0.5 });

  const close = () => openModal(null);
  const target = clampDimensions(Number(width) || doc.width, Number(height) || doc.height);
  const unchanged = target.width === doc.width && target.height === doc.height;

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!unchanged) resizeCanvas(target.width, target.height, anchor);
    close();
  };

  return (
    <Modal
      open
      onClose={close}
      titleId="canvas-size-title"
      maxWidthClass="max-w-sm"
      title={
        <span className="inline-flex items-center gap-2">
          <Crop size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Canvas size</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="canvas-size-form">
            Apply
          </Button>
        </>
      }
    >
      <form id="canvas-size-form" onSubmit={apply} className="space-y-4 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          Adds empty space around the picture or cuts its edges. Nothing is stretched.
        </p>

        <div className="rounded-md bg-pea-darkest border border-pea-border px-3 py-2 flex items-center justify-between font-mono text-ui-xs">
          <span>
            {doc.width} × {doc.height} px
          </span>
          <span className="text-pea-muted" aria-hidden="true">
            →
          </span>
          <span className="text-pea-bright font-semibold">
            {target.width} × {target.height} px
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="canvas-size-width" className="block text-ui-xs text-pea-bright">
              Width (px)
            </label>
            <input
              id="canvas-size-width"
              type="number"
              min={1}
              inputMode="numeric"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-hidden focus:border-pea-accent"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="canvas-size-height" className="block text-ui-xs text-pea-bright">
              Height (px)
            </label>
            <input
              id="canvas-size-height"
              type="number"
              min={1}
              inputMode="numeric"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-hidden focus:border-pea-accent"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div id="canvas-size-anchor-label" className="text-ui-xs text-pea-bright">
            Keep the picture at
          </div>
          <div className="flex items-center gap-3">
            <div className="grid grid-cols-3 gap-1 w-fit" role="radiogroup" aria-labelledby="canvas-size-anchor-label">
              {ANCHOR_STEPS.map((y) =>
                ANCHOR_STEPS.map((x) => {
                  const cell: CanvasAnchor = { x, y };
                  const selected = anchor.x === x && anchor.y === y;
                  return (
                    <button
                      key={`${x}-${y}`}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={anchorName(cell)}
                      title={anchorName(cell)}
                      onClick={() => setAnchor(cell)}
                      className={`w-6 h-6 rounded-xs border cursor-pointer flex items-center justify-center ${
                        selected ? 'bg-pea-accent border-pea-accent' : 'bg-pea-darkest border-pea-border hover:border-pea-accent'
                      }`}
                    >
                      <span className={`block w-1.5 h-1.5 rounded-full ${selected ? 'bg-pea-darkest' : 'bg-pea-muted'}`} aria-hidden="true" />
                    </button>
                  );
                })
              )}
            </div>
            <span className="text-ui-xs text-pea-muted capitalize">{anchorName(anchor)}</span>
          </div>
        </div>
      </form>
    </Modal>
  );
};
