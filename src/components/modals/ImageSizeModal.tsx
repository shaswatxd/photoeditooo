import React, { useState } from 'react';
import { Link2, Scaling, Unlink } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { clampDimensions } from '../../utils/canvasHelper';
import { Button, Modal } from '../ui';
import { linkedSide, requestedImageSize, type SizeUnit } from './imageSizeMath';

type Quality = 'bilinear' | 'nearest';

const FIELD_CLASS =
  'w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-hidden focus:border-pea-accent';

export const ImageSizeModal: React.FC = () => {
  const openModal = useEditorStore((s) => s.openModal);
  const doc = useEditorStore((s) => s.document);
  const resampleDocument = useEditorStore((s) => s.resampleDocument);
  // The dialog mounts each time it opens, so this starts from the current size.
  const [unit, setUnit] = useState<SizeUnit>('px');
  const [width, setWidth] = useState(String(doc.width));
  const [height, setHeight] = useState(String(doc.height));
  const [linked, setLinked] = useState(true);
  const [quality, setQuality] = useState<Quality>('bilinear');

  const requested = requestedImageSize(unit, width, height, doc);
  const target = clampDimensions(requested.width, requested.height);
  const unchanged = target.width === doc.width && target.height === doc.height;
  const close = () => openModal(null);

  const changeWidth = (value: string) => {
    setWidth(value);
    if (!linked) return;
    const other = linkedSide(unit, value, doc, 'width');
    if (other !== null) setHeight(other);
  };

  const changeHeight = (value: string) => {
    setHeight(value);
    if (!linked) return;
    const other = linkedSide(unit, value, doc, 'height');
    if (other !== null) setWidth(other);
  };

  const switchUnit = (next: SizeUnit) => {
    if (next === unit) return;
    // Carry the size over, so switching units keeps what was typed.
    if (next === '%') {
      setWidth(String(Math.round((target.width / doc.width) * 1000) / 10));
      setHeight(String(Math.round((target.height / doc.height) * 1000) / 10));
    } else {
      setWidth(String(target.width));
      setHeight(String(target.height));
    }
    setUnit(next);
  };

  const toggleLinked = () => {
    const next = !linked;
    setLinked(next);
    // Linking again brings the height back in proportion to the width.
    if (next) {
      const other = linkedSide(unit, width, doc, 'width');
      if (other !== null) setHeight(other);
    }
  };

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!unchanged) resampleDocument(target.width, target.height, quality);
    close();
  };

  const unitButton = (value: SizeUnit, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={unit === value}
      onClick={() => switchUnit(value)}
      className={`px-3 py-0.5 text-ui-xs cursor-pointer ${
        unit === value ? 'bg-pea-accent text-pea-onAccent font-medium' : 'bg-pea-darkest text-pea-text hover:text-pea-bright'
      }`}
    >
      {label}
    </button>
  );

  return (
    <Modal
      open
      onClose={close}
      titleId="image-size-title"
      maxWidthClass="max-w-sm"
      title={
        <span className="inline-flex items-center gap-2">
          <Scaling size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Image size</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="image-size-form">
            Resize
          </Button>
        </>
      }
    >
      <form id="image-size-form" onSubmit={apply} className="space-y-4 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          Scales the whole picture, every layer included. To add or cut space instead, use Canvas size.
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

        <div className="flex items-center justify-between">
          <span id="image-size-unit-label" className="text-ui-xs text-pea-bright">
            Units
          </span>
          <div
            role="radiogroup"
            aria-labelledby="image-size-unit-label"
            className="flex rounded-sm border border-pea-border overflow-hidden"
          >
            {unitButton('px', 'Pixels')}
            {unitButton('%', 'Percent')}
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1 grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="image-size-width" className="block text-ui-xs text-pea-bright">
                Width ({unit})
              </label>
              <input
                id="image-size-width"
                type="number"
                min={1}
                step={unit === '%' ? 'any' : 1}
                inputMode="decimal"
                value={width}
                onChange={(e) => changeWidth(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="image-size-height" className="block text-ui-xs text-pea-bright">
                Height ({unit})
              </label>
              <input
                id="image-size-height"
                type="number"
                min={1}
                step={unit === '%' ? 'any' : 1}
                inputMode="decimal"
                value={height}
                onChange={(e) => changeHeight(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>
          </div>
          <button
            type="button"
            aria-pressed={linked}
            aria-label="Keep proportions"
            title={linked ? 'Proportions kept. Click to set width and height apart' : 'Click to keep proportions'}
            onClick={toggleLinked}
            className={`p-1.5 rounded-sm border cursor-pointer transition-colors ${
              linked
                ? 'bg-pea-accent/20 text-pea-accent border-pea-accent/40'
                : 'bg-pea-darkest text-pea-muted border-pea-border hover:text-pea-bright'
            }`}
          >
            {linked ? <Link2 size={15} aria-hidden="true" /> : <Unlink size={15} aria-hidden="true" />}
          </button>
        </div>

        <div className="space-y-1">
          <label htmlFor="image-size-quality" className="block text-ui-xs text-pea-bright">
            Resample quality
          </label>
          <select
            id="image-size-quality"
            value={quality}
            onChange={(e) => setQuality(e.target.value as Quality)}
            className={`${FIELD_CLASS} font-sans cursor-pointer`}
          >
            <option value="bilinear">Smooth (photos)</option>
            <option value="nearest">Hard edges (pixel art)</option>
          </select>
        </div>
      </form>
    </Modal>
  );
};
