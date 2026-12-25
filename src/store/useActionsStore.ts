import { create } from 'zustand';
import type { AdjustmentData, BlendMode } from '../types/editor';
import type { FilterId, FilterParams } from '../core/workers/filterJob';
import { useEditorStore } from './useEditorStore';
import { AiCancelled, untilCancelled } from '../core/ai/aiCancel';
import { requireAccount } from './accountGate';
import { setActionRecorder } from './actionRecorder';
import { replayPixelEdit } from './pixelEdits';
import { parsePixelEdit, type PixelEdit } from '../core/filters/pixelEdit';

const STORAGE_KEY = 'photoeditooo-actions-v1';
const MAX_CUSTOM_ACTIONS = 40;
const MAX_STEPS_PER_ACTION = 60;

export type ActionStep =
  | { type: 'add-adjustment-layer'; adjustmentType: AdjustmentData['type']; params?: Record<string, unknown>; label: string }
  | { type: 'add-smart-filter'; filter: FilterId; params?: FilterParams; name?: string; label: string }
  | { type: 'edit-pixels'; edit: PixelEdit; label: string }
  | { type: 'duplicate-layer'; label: string }
  | { type: 'add-layer'; name?: string; label: string }
  | { type: 'flatten-image'; label: string }
  | { type: 'merge-visible'; label: string }
  | { type: 'trim-document'; basedOn?: 'transparent' | 'top-left'; label: string }
  | { type: 'flip-layer'; direction: 'horizontal' | 'vertical'; label: string }
  | { type: 'rotate-layer-90'; clockwise: boolean; label: string }
  | { type: 'set-blend-mode'; blendMode: BlendMode; label: string }
  | { type: 'set-opacity'; opacity: number; label: string }
  | { type: 'add-layer-mask'; fillWhite: boolean; label: string }
  | { type: 'deselect'; label: string }
  | { type: 'fill-selection'; color: string; label: string }
  | { type: 'remove-background'; label: string };

export interface EditorAction {
  id: string;
  name: string;
  steps: ActionStep[];
  builtIn?: boolean;
}

const VALID_STEP_TYPES = new Set<string>([
  'add-adjustment-layer',
  'add-smart-filter',
  'edit-pixels',
  'duplicate-layer',
  'add-layer',
  'flatten-image',
  'merge-visible',
  'trim-document',
  'flip-layer',
  'rotate-layer-90',
  'set-blend-mode',
  'set-opacity',
  'add-layer-mask',
  'deselect',
  'fill-selection',
  'remove-background',
]);

export const BUILT_IN_ACTIONS: EditorAction[] = [
  {
    id: 'builtin-warm-vintage',
    name: 'Warm Vintage',
    builtIn: true,
    steps: [
      // First, while the photo is still the active layer. Each adjustment step selects its new layer.
      {
        type: 'add-smart-filter',
        filter: 'vignette',
        params: { vignetteStrength: 0.45 },
        name: 'Vignette',
        label: 'Soft vignette',
      },
      {
        type: 'add-adjustment-layer',
        adjustmentType: 'hue-saturation',
        params: { hue: 8, saturation: -18 },
        label: 'Muted warm hue/sat',
      },
      {
        type: 'add-adjustment-layer',
        adjustmentType: 'color-balance',
        params: { midtones: { cyanRed: 18, magentaGreen: 6, yellowBlue: -16 } },
        label: 'Golden color balance',
      },
    ],
  },
  {
    id: 'builtin-bw-crisp',
    name: 'Crisp B&W',
    builtIn: true,
    steps: [
      // First, while the photo is still the active layer. Each adjustment step selects its new layer.
      {
        type: 'add-smart-filter',
        filter: 'unsharp-mask',
        params: { unsharpAmount: 110, blurRadius: 1.5 },
        name: 'Unsharp Mask',
        label: 'Crisp sharpen',
      },
      {
        type: 'add-adjustment-layer',
        adjustmentType: 'hue-saturation',
        params: { hue: 0, saturation: -100 },
        label: 'Desaturate to B&W',
      },
      {
        type: 'add-adjustment-layer',
        adjustmentType: 'brightness-contrast',
        params: { brightness: 4, contrast: 28 },
        label: 'Boost contrast (+28)',
      },
    ],
  },
  {
    id: 'builtin-soft-glow',
    name: 'Soft Dream Glow',
    builtIn: true,
    steps: [
      { type: 'duplicate-layer', label: 'Duplicate active layer' },
      {
        type: 'add-smart-filter',
        // Not gaussian-blur: that one is a fixed, very light blur with no radius.
        filter: 'box-blur',
        params: { blurRadius: 12 },
        name: 'Box Blur',
        label: 'Blur duplicate (12 px)',
      },
      { type: 'set-blend-mode', blendMode: 'screen', label: 'Set blend mode: Screen' },
      { type: 'set-opacity', opacity: 0.45, label: 'Set opacity: 45%' },
    ],
  },
  {
    id: 'builtin-cutout-trim',
    name: 'Cutout & Trim',
    builtIn: true,
    steps: [
      { type: 'remove-background', label: 'Remove background' },
      { type: 'trim-document', basedOn: 'transparent', label: 'Trim transparent edges' },
    ],
  },
];

function sanitizeActionStep(raw: unknown): ActionStep | null {
  if (!raw || typeof raw !== 'object') return null;
  const step = raw as Record<string, unknown>;
  if (typeof step.type !== 'string' || !VALID_STEP_TYPES.has(step.type)) return null;
  const label = typeof step.label === 'string' && step.label.trim() ? step.label.trim().slice(0, 80) : step.type;
  if (step.type === 'edit-pixels') {
    const edit = parsePixelEdit(step.edit);
    return edit && { type: 'edit-pixels', edit, label };
  }
  return { ...step, label } as ActionStep;
}

function readCustomActions(): EditorAction[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const result: EditorAction[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      if (typeof entry.id !== 'string' || typeof entry.name !== 'string' || !Array.isArray(entry.steps)) {
        continue;
      }
      const steps = entry.steps
        .map(sanitizeActionStep)
        .filter((s): s is ActionStep => s !== null)
        .slice(0, MAX_STEPS_PER_ACTION);
      if (steps.length === 0) continue;
      result.push({
        id: entry.id,
        name: entry.name.trim().slice(0, 48) || 'Action',
        steps,
        builtIn: false,
      });
      if (result.length >= MAX_CUSTOM_ACTIONS) break;
    }
    return result;
  } catch {
    return [];
  }
}

function persistCustomActions(actions: EditorAction[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(actions));
  } catch {
    // Private mode or quota reached: keep in memory for this session.
  }
}

interface ActionsStoreState {
  customActions: EditorAction[];
  isRecording: boolean;
  recordingName: string;
  recordingSteps: ActionStep[];
  isPlaying: boolean;

  startRecording: (name?: string) => void;
  stopRecording: () => EditorAction | null;
  cancelRecording: () => void;
  recordStep: (step: ActionStep) => void;
  playAction: (id: string) => Promise<{ ok: boolean; ran: number; name: string }>;
  /** False when the list is full. */
  addAction: (action: EditorAction) => boolean;
  deleteAction: (id: string) => void;
  exportActionJson: (id: string) => string | null;
  importActionsJson: (jsonText: string) => number;
  replaceCustomActions: (rawActions: unknown[]) => void;
}

export const useActionsStore = create<ActionsStoreState>((set, get) => ({
  customActions: readCustomActions(),
  isRecording: false,
  recordingName: '',
  recordingSteps: [],
  isPlaying: false,

  startRecording: (name) => {
    const nextNum = get().customActions.length + 1;
    set({
      isRecording: true,
      recordingName: (name?.trim() || `Action ${nextNum}`).slice(0, 48),
      recordingSteps: [],
    });
  },

  stopRecording: () => {
    const { isRecording, recordingName, recordingSteps, customActions } = get();
    if (!isRecording) return null;
    if (recordingSteps.length === 0) {
      set({ isRecording: false, recordingName: '', recordingSteps: [] });
      return null;
    }
    const created: EditorAction = {
      id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: recordingName || `Action ${customActions.length + 1}`,
      steps: recordingSteps.slice(0, MAX_STEPS_PER_ACTION),
      builtIn: false,
    };
    const next = [created, ...customActions].slice(0, MAX_CUSTOM_ACTIONS);
    persistCustomActions(next);
    set({
      customActions: next,
      isRecording: false,
      recordingName: '',
      recordingSteps: [],
    });
    return created;
  },

  cancelRecording: () => {
    set({ isRecording: false, recordingName: '', recordingSteps: [] });
  },

  recordStep: (step) => {
    const { isRecording, isPlaying, recordingSteps } = get();
    if (!isRecording || isPlaying || recordingSteps.length >= MAX_STEPS_PER_ACTION) return;
    set({ recordingSteps: [...recordingSteps, step] });
  },

  playAction: async (id) => {
    const all = [...BUILT_IN_ACTIONS, ...get().customActions];
    const action = all.find((a) => a.id === id);
    if (!action || get().isPlaying) return { ok: false, ran: 0, name: action?.name ?? '' };

    set({ isPlaying: true });
    let ran = 0;
    try {
      for (const step of action.steps) {
        const editor = useEditorStore.getState();
        const activeId = editor.activeLayerId;

        switch (step.type) {
          case 'add-adjustment-layer':
            editor.addAdjustmentLayer(step.adjustmentType, step.params);
            break;
          case 'add-smart-filter':
            if (activeId) {
              editor.addSmartFilter(
                activeId,
                step.filter,
                step.params as Record<string, number | undefined> | undefined,
                step.name
              );
            }
            break;
          case 'edit-pixels':
            await replayPixelEdit(step.edit, step.label);
            break;
          case 'duplicate-layer':
            if (activeId) editor.duplicateLayer(activeId);
            break;
          case 'add-layer':
            editor.addLayer(step.name);
            break;
          case 'flatten-image':
            editor.flattenImage();
            break;
          case 'merge-visible':
            editor.mergeVisibleLayers();
            break;
          case 'trim-document':
            editor.trimDocument(step.basedOn ?? 'transparent');
            break;
          case 'flip-layer':
            editor.flipLayer(step.direction, activeId);
            break;
          case 'rotate-layer-90':
            editor.rotateLayer90(step.clockwise, activeId);
            break;
          case 'set-blend-mode':
            if (activeId) editor.setLayerBlendMode(activeId, step.blendMode);
            break;
          case 'set-opacity':
            if (activeId) {
              editor.setLayerOpacity(activeId, step.opacity);
              editor.commitLayerOpacity(activeId);
            }
            break;
          case 'add-layer-mask':
            editor.addLayerMask(activeId, step.fillWhite);
            break;
          case 'deselect':
            editor.deselect();
            break;
          case 'fill-selection':
            editor.fillSelection(step.color);
            break;
          case 'remove-background':
            if (!(await requireAccount('ai'))) return { ok: false, ran, name: action.name };
            // Stopped by the user: the rest of the action would run on a photo that is not ready for it.
            try {
              await untilCancelled(editor.removeBackground());
            } catch (error) {
              if (error instanceof AiCancelled) return { ok: false, ran, name: action.name };
              throw error;
            }
            break;
        }
        ran++;
      }
      return { ok: true, ran, name: action.name };
    } finally {
      set({ isPlaying: false });
    }
  },

  addAction: (action) => {
    const { customActions } = get();
    if (customActions.length >= MAX_CUSTOM_ACTIONS) return false;
    const next = [action, ...customActions];
    persistCustomActions(next);
    set({ customActions: next });
    return true;
  },

  deleteAction: (id) => {
    const next = get().customActions.filter((a) => a.id !== id);
    persistCustomActions(next);
    set({ customActions: next });
  },

  exportActionJson: (id) => {
    const all = [...BUILT_IN_ACTIONS, ...get().customActions];
    const action = all.find((a) => a.id === id);
    if (!action) return null;
    return JSON.stringify(
      { name: action.name, steps: action.steps },
      null,
      2
    );
  },

  importActionsJson: (jsonText) => {
    const parsed: unknown = JSON.parse(jsonText);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    const imported: EditorAction[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.name !== 'string' || !Array.isArray(obj.steps)) continue;
      const steps = obj.steps
        .map(sanitizeActionStep)
        .filter((s): s is ActionStep => s !== null)
        .slice(0, MAX_STEPS_PER_ACTION);
      if (steps.length === 0) continue;
      imported.push({
        id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: obj.name.trim().slice(0, 48) || 'Imported Action',
        steps,
        builtIn: false,
      });
    }
    if (imported.length === 0) {
      throw new Error('No valid actions found in this JSON file.');
    }
    const next = [...imported, ...get().customActions].slice(0, MAX_CUSTOM_ACTIONS);
    persistCustomActions(next);
    set({ customActions: next });
    return imported.length;
  },

  replaceCustomActions: (rawActions) => {
    const sanitized: EditorAction[] = [];
    const seen = new Set<string>();
    for (const item of rawActions) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (obj.builtIn === true) continue;
      if (typeof obj.id !== 'string' || !obj.id.trim() || seen.has(obj.id)) continue;
      if (typeof obj.name !== 'string' || !Array.isArray(obj.steps)) continue;
      const steps = obj.steps
        .map(sanitizeActionStep)
        .filter((s): s is ActionStep => s !== null)
        .slice(0, MAX_STEPS_PER_ACTION);
      if (steps.length === 0) continue;
      seen.add(obj.id);
      sanitized.push({
        id: obj.id,
        name: obj.name.trim().slice(0, 48) || 'Action',
        steps,
        builtIn: false,
      });
      if (sanitized.length >= MAX_CUSTOM_ACTIONS) break;
    }
    persistCustomActions(sanitized);
    set({ customActions: sanitized });
  },
}));

/** Register recorder callback once without creating a circular import. */
setActionRecorder((step) => {
  const state = useActionsStore.getState();
  if (state.isRecording && !state.isPlaying) {
    state.recordStep(step);
  }
});
