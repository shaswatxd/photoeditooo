import React from 'react';

interface SegmentedTabsProps {
  /** Spoken name of the whole row. */
  label: string;
  /** Prefix for the tab ids, so the panel can name its tab. */
  idPrefix: string;
  /** Id of the element these tabs change. */
  panelId: string;
  options: readonly string[];
  selected: number;
  onSelect: (index: number) => void;
}

/** A joined row of choices in one box; the chosen one is filled. Arrow keys move along it. */
export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({
  label,
  idPrefix,
  panelId,
  options,
  selected,
  onSelect,
}) => (
  <div
    role="tablist"
    aria-label={label}
    className="flex w-full sm:w-auto border border-pea-border rounded-md overflow-hidden"
    onKeyDown={(e) => {
      const count = options.length;
      const moves: Record<string, number> = {
        ArrowRight: (selected + 1) % count,
        ArrowLeft: (selected - 1 + count) % count,
        Home: 0,
        End: count - 1,
      };
      const next = moves[e.key];
      if (next === undefined) return;
      e.preventDefault();
      onSelect(next);
      document.getElementById(`${idPrefix}-${next}`)?.focus();
    }}
  >
    {options.map((name, i) => (
      <button
        key={name}
        id={`${idPrefix}-${i}`}
        type="button"
        role="tab"
        aria-selected={i === selected}
        aria-controls={panelId}
        tabIndex={i === selected ? 0 : -1}
        onClick={() => onSelect(i)}
        className={`flex-1 sm:flex-none min-h-11 sm:min-h-10 px-1.5 sm:px-4 text-ui-base whitespace-nowrap cursor-pointer touch-manipulation not-first:border-l border-pea-border ${
          i === selected
            ? 'bg-pea-bright text-pea-darkest font-semibold'
            : 'text-pea-muted hover:text-pea-bright'
        }`}
      >
        {name}
      </button>
    ))}
  </div>
);
