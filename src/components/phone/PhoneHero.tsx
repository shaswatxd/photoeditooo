import React from 'react';
import { ImagePlus, Plus } from 'lucide-react';
import removeBackground from '../../assets/start/remove-background.webp';
import removeObject from '../../assets/start/remove-object.webp';
import looks from '../../assets/start/looks.webp';
import lightColor from '../../assets/start/light-color.webp';
import blurBackground from '../../assets/start/blur-background.webp';
import addText from '../../assets/start/add-text.webp';
import type { StartAction } from './phoneStart';

const TILES: { action: StartAction; label: string; picture: string }[] = [
  { action: 'Remove background', label: 'Remove background', picture: removeBackground },
  { action: 'Remove object', label: 'Remove object', picture: removeObject },
  { action: 'Looks', label: 'Try looks', picture: looks },
  { action: 'Light & color', label: 'Light & color', picture: lightColor },
  { action: 'Blur background', label: 'Blur background', picture: blurBackground },
  { action: 'Text', label: 'Add text', picture: addText },
];

/** An invisible file field over its label, so a tap opens the phone's own photo picker. */
const PickPhoto: React.FC<{ label: string; onPick: (file: File) => void }> = ({ label, onPick }) => (
  <input
    type="file"
    aria-label={label}
    onChange={(e) => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = '';
      if (file) onPick(file);
    }}
    className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
  />
);

const focusRing = 'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pea-bright';

/** Jobs people come with, as pictures: choose one, then a photo, and the editor opens on that tool. */
export const StartTiles: React.FC<{ onPick: (file: File, action: StartAction) => void }> = ({ onPick }) => (
  <section className="flex flex-col gap-3" aria-labelledby="start-tiles-heading">
    <h2 id="start-tiles-heading" className="m-0 text-[22px] leading-7 font-semibold text-pea-bright">
      What do you want to do?
    </h2>
    <ul className="m-0 grid list-none grid-cols-3 gap-x-2.5 gap-y-4 p-0">
      {TILES.map(({ action, label, picture }) => (
        <li key={action} className={`relative min-w-0 rounded-lg ${focusRing}`}>
          <img
            src={picture}
            alt=""
            width={360}
            height={360}
            decoding="async"
            draggable={false}
            className="block aspect-square h-auto w-full rounded-lg object-cover"
          />
          <span aria-hidden="true" className="mt-2 block text-ui-sm font-semibold text-pea-bright">
            {label}
          </span>
          <PickPhoto label={`${label}: choose a photo`} onPick={(file) => onPick(file, action)} />
        </li>
      ))}
    </ul>
  </section>
);

/** The main action, always within reach of the thumb. */
export const StartBar: React.FC<{ onPick: (file: File) => void; onNew: () => void }> = ({ onPick, onNew }) => (
  <div className="flex shrink-0 gap-2.5 border-t border-pea-border bg-pea-darkest px-4 py-3">
    <div
      className={`relative flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full bg-pea-accent text-ui-lg font-semibold text-pea-onAccent ${focusRing}`}
    >
      <ImagePlus size={20} aria-hidden="true" />
      <span aria-hidden="true">Open a photo</span>
      <PickPhoto label="Open a photo" onPick={onPick} />
    </div>
    <button
      type="button"
      onClick={onNew}
      className="flex min-h-13 items-center gap-1.5 rounded-full border border-pea-active px-5 text-ui-lg font-semibold text-pea-bright cursor-pointer touch-manipulation active:bg-pea-hover"
    >
      <Plus size={20} aria-hidden="true" />
      New
    </button>
  </div>
);
