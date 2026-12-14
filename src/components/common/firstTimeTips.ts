/**
 * One-time hints about options a tool has that are easy to miss. Each shows
 * the first time its tool is picked, then never again on this device.
 */
import { useEditorStore } from '../../store/useEditorStore';
import { notify } from './ToastContainer';

const STORAGE_KEY = 'photoeditooo-tips-seen';

export const TOOL_TIPS: Partial<Record<string, string>> = {
  'remove-object':
    'Tip: switch to Brush to paint over wires and lines, and use Edge to take soft shadows with it.',
  brush: 'Tip: pick a Texture to paint with the grain of paper, canvas or stone.',
};

function seen(): Set<string> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function markSeen(tool: string): void {
  try {
    const all = seen();
    all.add(tool);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...all]));
  } catch {
    // Storage unavailable (private mode): the tip may show again next visit.
  }
}

/** The tip to show for `tool` now, if any; marks it shown. */
export function takeToolTip(tool: string): string | null {
  const tip = TOOL_TIPS[tool];
  if (!tip || seen().has(tool)) return null;
  markSeen(tool);
  return tip;
}

/** Starts watching tool changes; returns a function that stops it. */
export function startFirstTimeTips(): () => void {
  return useEditorStore.subscribe((state, prev) => {
    if (state.activeTool === prev.activeTool || !state.hasDocument) return;
    const tip = takeToolTip(state.activeTool);
    if (tip) notify(tip, 'info', 7000);
  });
}
