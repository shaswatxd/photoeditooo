import React, { useState } from 'react';
import before from '../../assets/start/neon-before.webp';
import after from '../../assets/start/neon-after.webp';

const picture = 'absolute inset-0 h-full w-full object-cover';
const tag = 'absolute bottom-3 bg-pea-darkest/80 px-2.5 py-1 text-ui-sm text-pea-bright pointer-events-none';

interface BeforeAfterProps {
  layerCount: number;
  opening: boolean;
  disabled: boolean;
  onOpen: () => void;
}

/** The sample project next to its untouched photo. Dragging across the picture moves the line. */
export const BeforeAfter: React.FC<BeforeAfterProps> = ({ layerCount, opening, disabled, onOpen }) => {
  const [split, setSplit] = useState(66);
  return (
    <figure className="m-0 flex flex-col gap-2.5 max-md:-mx-4">
      <div className="relative aspect-3/2 w-full overflow-hidden bg-pea-darker has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pea-bright">
        <img src={before} alt="" draggable={false} decoding="async" className={picture} />
        <img
          src={after}
          alt=""
          draggable={false}
          decoding="async"
          className={picture}
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        />
        {split > 14 && <span className={`${tag} left-3`}>After</span>}
        {split < 82 && <span className={`${tag} right-3`}>Before</span>}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-pea-bright pointer-events-none"
          style={{ left: `${split}%` }}
        >
          <span className="absolute top-1/2 left-1/2 h-9 w-9 -translate-1/2 rounded-full bg-pea-bright" />
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          aria-label="Compare the photo before and after editing"
          className="absolute inset-0 m-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </div>
      <figcaption className="max-md:px-4 flex items-center justify-between gap-4 text-ui-base text-pea-muted">
        <span>Edited here with {layerCount} layers. Drag to compare.</span>
        <button
          type="button"
          onClick={onOpen}
          disabled={disabled}
          aria-busy={opening}
          className="min-h-11 sm:min-h-8 shrink-0 font-semibold text-pea-bright underline underline-offset-4 cursor-pointer disabled:cursor-wait"
        >
          {opening ? 'Opening sample…' : 'Open this sample'}
        </button>
      </figcaption>
    </figure>
  );
};
