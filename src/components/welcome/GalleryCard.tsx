import React from 'react';

interface GalleryCardProps {
  name: string;
  /** One short line under the name. */
  detail: string;
  /** Shown at the end of that line, such as the shape or the number of layers. */
  extra?: string;
  thumbUrl?: string;
  /** Fill the frame with the picture, instead of showing all of it. */
  cover?: boolean;
  /** Keep the top of a tall picture when it fills the frame. */
  coverTop?: boolean;
  opening: boolean;
  disabled: boolean;
  onOpen: () => void;
}

/** A sample or a template on the start screen: its picture in a frame, with its name below. */
export const GalleryCard: React.FC<GalleryCardProps> = ({
  name,
  detail,
  extra,
  thumbUrl,
  cover = false,
  coverTop = false,
  opening,
  disabled,
  onOpen,
}) => (
  <button
    type="button"
    onClick={onOpen}
    disabled={disabled}
    aria-busy={opening}
    className="group/card flex w-full min-w-0 flex-col gap-2 text-left cursor-pointer touch-manipulation disabled:cursor-wait"
  >
    <span
      className={`relative flex ${cover ? 'aspect-3/2' : 'aspect-4/3'} w-full items-center justify-center overflow-hidden border border-pea-border bg-pea-darkest group-hover/card:border-pea-bright group-focus-visible/card:border-pea-bright`}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt=""
          decoding="async"
          draggable={false}
          className={`animate-thumb-in ${
            cover
              ? `absolute inset-0 h-full w-full object-cover ${coverTop ? 'object-top' : 'object-center'}`
              : 'max-h-[88%] max-w-[88%]'
          }`}
        />
      ) : (
        <span aria-hidden="true" className="skeleton-shimmer" />
      )}
      {opening && (
        <span className="absolute inset-x-0 bottom-0 bg-pea-darkest/90 px-2.5 py-1.5 text-ui-sm text-pea-bright">
          Opening…
        </span>
      )}
    </span>
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-ui-md font-semibold text-pea-bright">{name}</span>
      <span className="flex justify-between gap-2 text-ui-sm text-pea-muted tabular-nums">
        <span className="line-clamp-2">
          {detail}
        </span>
        {extra && <span className="shrink-0">{extra}</span>}
      </span>
    </span>
  </button>
);
