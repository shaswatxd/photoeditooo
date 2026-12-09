import React, { useCallback, useEffect, useState } from 'react';
import { ImageOff, X } from 'lucide-react';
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

      {items.length > 0 && (
        <ul className="m-0 p-0 list-none grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {items.map((item) => (
            <li key={item.id} className="group/recent relative">
              <button
                type="button"
                onClick={() => void open(item)}
                disabled={opening !== null}
                aria-label={`Open ${item.name}, edited ${timeAgo(item.savedAt)}`}
                className="w-full text-left rounded-sm border border-pea-border bg-pea-dark overflow-hidden transition-[border-color,background-color,transform] duration-150 hover:border-pea-active hover:bg-pea-panel active:scale-[0.985] cursor-pointer disabled:cursor-wait disabled:opacity-70"
              >
                <span className="block aspect-[4/3] bg-pea-darkest border-b border-pea-border overflow-hidden">
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt="" className="w-full h-full object-contain" draggable={false} />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-pea-muted">
                      <ImageOff size={22} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block text-sm font-medium text-pea-bright truncate">{item.name}</span>
                  <span className="block text-[13px] text-pea-muted tabular-nums">
                    {opening === item.id ? 'Opening…' : `${timeAgo(item.savedAt)} · ${item.width} × ${item.height}`}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void recentProjects.remove(item.id)}
                title="Remove from this list"
                aria-label={`Remove ${item.name} from recent`}
                className="absolute top-1.5 right-1.5 w-7 h-7 flex items-center justify-center rounded-xs bg-black/60 text-white opacity-0 group-hover/recent:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
