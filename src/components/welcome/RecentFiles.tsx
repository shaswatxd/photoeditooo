import React, { useCallback, useEffect, useState } from 'react';
import { History, ImageOff, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { recentProjects, RECENT_CHANGED_EVENT, type RecentSummary } from '../../core/io/recentProjects';
import { ProjectSerializer } from '../../core/io/ProjectSerializer';
import { notify } from '../common/ToastContainer';
import { getErrorMessage } from '../../utils/logger';

/** "just now", "5 minutes ago", "yesterday", "3 days ago", or a date. */
export function timeAgo(then: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(then).toLocaleDateString();
}

/**
 * Recently edited projects on the Start screen. They come from autosave, so they stay
 * in this browser on this device.
 */
export const RecentFiles: React.FC = () => {
  const [items, setItems] = useState<RecentSummary[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const autosaveOn = useSettingsStore((s) => s.autosaveEnabled);

  const refresh = useCallback(() => {
    recentProjects
      .list()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(RECENT_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(RECENT_CHANGED_EVENT, refresh);
  }, [refresh]);

  const open = async (item: RecentSummary) => {
    const doOpen = async () => {
      setOpening(item.id);
      try {
        const entry = await recentProjects.load(item.id);
        if (!entry) throw new Error('This project is no longer saved in this browser.');
        const project = await ProjectSerializer.deserialize(entry.projectJson);
        useEditorStore.getState().openDocumentSafe({
          name: project.name,
          width: project.width,
          height: project.height,
          layers: project.layers,
          activeLayerId: project.activeLayerId || project.layers[0]?.id,
          selection: project.selection,
          savedSelections: project.savedSelections,
        });
      } catch (err: unknown) {
        notify(getErrorMessage(err, 'This project could not be opened.'), 'error');
        refresh();
      } finally {
        setOpening(null);
      }
    };
    const state = useEditorStore.getState();
    if (state.hasDocument && state.isDirty) {
      state.requestDiscardConfirmation(
        () => void doOpen(),
        `"${state.document.name}" has unsaved changes. Opening "${item.name}" replaces it.`,
        'Open project'
      );
    } else {
      await doOpen();
    }
  };

  if (!items || (items.length === 0 && autosaveOn)) return null;

  return (
    <section className="animate-welcome-in flex flex-col gap-4 [animation-delay:150ms]" aria-labelledby="recent-title">
      <div className="flex items-end justify-between gap-4 border-b border-pea-border pb-3.5">
        <div>
          <h2 id="recent-title" className="m-0 text-lg sm:text-xl font-semibold text-pea-bright">
            Recent
          </h2>
          <p className="mt-0.5 text-sm text-pea-muted">
            {autosaveOn
              ? 'Projects you worked on lately, saved in this browser.'
              : 'Autosave is off, so new projects are not added here. Turn it on in Settings.'}
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void recentProjects.clear()}
            className="shrink-0 text-sm text-pea-muted hover:text-pea-bright cursor-pointer"
          >
            Clear list
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-pea-active px-4 py-5 text-sm text-pea-muted">
          <History size={20} className="flex-none text-pea-text" aria-hidden="true" />
          <span>Projects you edit while autosave is on will show up here.</span>
        </div>
      ) : (
        <ul className="m-0 p-0 list-none grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 sm:gap-4">
          {items.map((item, i) => (
            <li
              key={item.id}
              className="group/recent card-lift animate-welcome-in relative rounded-md"
              style={{ animationDelay: `${180 + Math.min(i, 8) * 40}ms`, animationDuration: '450ms', animationFillMode: 'backwards' }}
            >
              <button
                type="button"
                onClick={() => void open(item)}
                disabled={opening !== null}
                aria-label={`Open ${item.name}, edited ${timeAgo(item.savedAt)}`}
                className="w-full text-left rounded-md border border-pea-border bg-pea-dark overflow-hidden transition-[border-color,background-color,transform] duration-150 hover:border-pea-active hover:bg-pea-panel active:scale-[0.985] cursor-pointer disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none"
              >
                <span className="relative block aspect-4/3 bg-checker border-b border-pea-border overflow-hidden">
                  {item.thumbnail ? (
                    <img
                      src={item.thumbnail}
                      alt=""
                      decoding="async"
                      loading="lazy"
                      draggable={false}
                      className="motion-zoom animate-thumb-in w-full h-full object-contain p-1.5 drop-shadow-[0_2px_6px_rgb(0_0_0/0.45)] transition-transform duration-300 ease-out group-hover/recent:scale-[1.04]"
                    />
                  ) : (
                    <span className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-pea-darkest text-pea-muted">
                      <ImageOff size={22} aria-hidden="true" />
                      <span className="text-ui-xs">No preview</span>
                    </span>
                  )}
                  {opening === item.id && (
                    <span aria-hidden="true" className="skeleton-shimmer bg-black/30" />
                  )}
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block text-sm font-medium text-pea-bright truncate" title={item.name}>
                    {item.name}
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] text-pea-muted tabular-nums">
                    {opening === item.id ? (
                      'Opening…'
                    ) : (
                      <>
                        <span className="truncate">{timeAgo(item.savedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="flex-none">
                          {item.width} × {item.height}
                        </span>
                      </>
                    )}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void recentProjects.remove(item.id)}
                title="Remove from this list"
                aria-label={`Remove ${item.name} from recent`}
                className="absolute top-1.5 right-1.5 w-8 h-8 flex items-center justify-center rounded-sm bg-black/65 text-white backdrop-blur-sm opacity-100 [@media(hover:hover)]:opacity-0 group-hover/recent:opacity-100 group-focus-within/recent:opacity-100 focus-visible:opacity-100 hover:bg-pea-danger transition-[opacity,background-color] duration-150 cursor-pointer"
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
