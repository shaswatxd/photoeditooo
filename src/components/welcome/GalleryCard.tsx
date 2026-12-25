import React from 'react';

interface GalleryCardProps {
  name: string;
  /** One short line under the name. */
  detail: string;
  /** Shown at the end of that line, such as the shape or the number of layers. */
  extra?: string;
  thumbUrl?: string;
  /** Width / height of the frame, which the picture fills. */
  shape: string;
  className?: string;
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
  shape,
  className = '',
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
    className={`group/card flex w-full min-w-0 flex-col gap-2 text-left cursor-pointer touch-manipulation disabled:cursor-wait ${className}`}
  >
    <span
      style={{ aspectRatio: shape }}
      className="relative block w-full overflow-hidden rounded-lg bg-pea-hover/60 outline-pea-bright group-hover/card:outline-2 group-focus-visible/card:outline-2"
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt=""
          decoding="async"
          draggable={false}
          className={`animate-thumb-in absolute inset-0 h-full w-full object-cover ${coverTop ? 'object-top' : 'object-center'}`}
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
