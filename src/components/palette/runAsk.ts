/**
 * Carries out what parseAsk understood, one step after another. Steps that
 * run AI or long filters are waited for, so "remove the background and crop
 * to square" crops the cut-out. A step that opens a window or picks a tool
 * needs the user, so the chain stops there and says what was left.
 */
import type { AskAction } from '../../core/ask/parseAsk';
import { useEditorStore } from '../../store/useEditorStore';
import { useProgressStore } from '../../store/useProgressStore';
import { editPixels } from '../../store/pixelEdits';
import type { PixelEdit } from '../../core/filters/pixelEdit';
import { flipDocument, rotateDocument } from '../../core/documentTransforms';
import { notify } from '../common/ToastContainer';
import type { EditorStore } from '../../store/editorStoreTypes';
import type { ToolType } from '../../types/editor';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits until no progress bar is running and no AI job is busy (up to 5 minutes). */
async function waitIdle(): Promise<void> {
  const until = Date.now() + 5 * 60_000;
  await sleep(30);
  while (Date.now() < until) {
    const task = useProgressStore.getState().task;
    if ((!task || task.status === 'completing') && !useEditorStore.getState().aiBusy) return;
    await sleep(80);
  }
}

/** Runs a pixel change on the active layer, inside the selection when there is one. */
async function applyToActiveLayer(name: string, edit: PixelEdit): Promise<boolean> {
  if (await editPixels(edit, name)) return true;
  notify('Pick an unlocked image layer first', 'warn');
  return false;
}

/**
 * Runs `actions` in order. `runCommand` runs a command palette entry by id.
 * Returns how many steps ran.
 */
export async function runAsk(actions: AskAction[], runCommand: (id: string) => boolean): Promise<number> {
  let done = 0;
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    const store = useEditorStore.getState();
    const needsDocument = action.kind !== 'command' || !/^edit-(undo|redo)$/.test(action.command);
    if (needsDocument && !store.hasDocument) {
      notify('Open a photo first', 'warn');
      return done;
    }
    let stop = false;
    switch (action.kind) {
      case 'command':
        if (!runCommand(action.command)) {
          notify(`Could not run "${action.label}" here`, 'warn');
          return done;
        }
        break;
      case 'modal':
        store.openModal(action.modal as EditorStore['modalOpen']);
        stop = true;
        break;
      case 'tool':
        store.setActiveTool(action.tool as ToolType);
        stop = true;
        break;
      case 'adjust':
        if (!(await applyToActiveLayer(action.label, { kind: 'adjustments', adjustments: action.opts }))) return done;
        break;
      case 'filter':
        if (!(await applyToActiveLayer(action.label, { kind: 'preset', preset: action.filter }))) return done;
        break;
      case 'resize':
        store.resampleDocument(action.width, action.height, 'bilinear');
        store.fitToScreen();
        break;
      case 'crop-ratio': {
        const { width: w, height: h } = store.document;
        // Largest centred box of the asked shape.
        const k = Math.min(w / action.rw, h / action.rh);
        const cw = Math.max(1, Math.floor(action.rw * k));
        const ch = Math.max(1, Math.floor(action.rh * k));
        if (cw !== w || ch !== h) {
          store.resizeCanvas(cw, ch, { x: 0.5, y: 0.5 });
          store.fitToScreen();
        }
        break;
      }
      case 'rotate':
        rotateDocument(action.turns);
        store.fitToScreen();
        break;
      case 'flip':
        flipDocument(action.direction);
        break;
      case 'blur-background':
        if (!(await store.blurBackground(action.radius))) notify('Could not find a clear subject to keep sharp', 'warn');
        break;
      case 'text': {
        const { width, height } = store.document;
        store.addTextLayer(action.text, Math.round(width * 0.1), Math.round(height * 0.1));
        break;
      }
    }
    done++;
    if (stop) {
      const rest = actions.slice(i + 1).map((a) => a.label);
      if (rest.length) notify(`Finish this first, then ask again for: ${rest.join(', ')}`, 'info', 6000);
      return done;
    }
    await waitIdle();
  }
  return done;
}
