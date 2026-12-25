import React, { useEffect, useMemo, useRef } from 'react';
import { LOOK_PRESETS, applyLook, type LookId } from '../../core/filters/looks';
import { useEditorStore } from '../../store/useEditorStore';
import { createCanvas } from '../../utils/canvasHelper';
import { Adjustments } from '../../core/filters/Adjustments';
import { myLooks, type MyLook } from '../../store/myLooks';
import { useActionsStore } from '../../store/useActionsStore';
import { pickPhotoLayer } from './photoLayer';

const SIZE = 128;

/** The middle of a photo as a small square. */
function squareThumb(source: HTMLCanvasElement): ImageData | null {
  const side = Math.min(source.width, source.height);
  const ctx = createCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
  if (!ctx || side < 1) return null;
  ctx.imageSmoothingQuality = 'high';
  // A little above the middle, where a face usually is.
  ctx.drawImage(source, (source.width - side) / 2, (source.height - side) / 3, side, side, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE);
}

/** Every look on the user's own photo, their saved ones first. A tap opens it with its strength slider. */
export const LooksStrip: React.FC<{
  disabled: boolean;
  onChoose: (id: LookId) => void;
  onChooseMine: (look: MyLook) => void;
}> = ({ disabled, onChoose, onChooseMine }) => {
  const layers = useEditorStore((s) => s.layers);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const steps = useEditorStore((s) => s.historyEntries);
  // While a dialog previews on the photo, the pictures stay as they are.
  const previewing = useEditorStore((s) => s.modalOpen !== null);
  const photo = pickPhotoLayer(layers, activeLayerId);
  const actions = useActionsStore((s) => s.customActions);
  const looks = useMemo(
    () => [
      ...myLooks(actions).map((look) => ({
        id: look.id,
        name: look.name,
        draw: (base: ImageData) => {
          const copy = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
          Adjustments.applyProAdjustments(copy, look.adjustments);
          return copy;
        },
        choose: () => onChooseMine(look),
      })),
      ...LOOK_PRESETS.map(({ id, name }) => ({
        id: id as string,
        name,
        draw: (base: ImageData) => applyLook(base, id),
        choose: () => onChoose(id),
      })),
    ],
    [actions, onChoose, onChooseMine]
  );
  const drawn = useRef(looks);
  useEffect(() => {
    drawn.current = looks;
  });
  const canvases = useRef(new Map<string, HTMLCanvasElement>());

  useEffect(() => {
    if (!photo || previewing) return;
    const base = squareThumb(photo.canvas);
    if (!base) return;
    // One picture per frame, so opening the section never holds up a touch.
    let next = 0;
    let frame = requestAnimationFrame(function draw() {
      const look = drawn.current[next++];
      canvases.current.get(look.id)?.getContext('2d')?.putImageData(look.draw(base), 0, 0);
      if (next < drawn.current.length) frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, steps, previewing, actions]);

  if (!photo) return null;
  return (
    <div role="group" aria-label="Looks" className="flex gap-2 overflow-x-auto no-scrollbar px-3 pt-3 pb-1">
      {looks.map(({ id, name, choose }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          onClick={choose}
          className="w-18 shrink-0 cursor-pointer touch-manipulation text-center text-ui-sm text-pea-bright disabled:opacity-40"
        >
          <canvas
            ref={(el) => {
              if (el) canvases.current.set(id, el);
              else canvases.current.delete(id);
            }}
            width={SIZE}
            height={SIZE}
            className="mb-1.5 block size-18 rounded-md bg-pea-hover"
          />
          <span className="block truncate">{name}</span>
        </button>
      ))}
    </div>
  );
};
