import { StateCreator } from 'zustand';
import {
  ContextMenuState,
  DiscardConfirmationState,
  PromptModalState,
} from '../../types/editor';

export interface ViewUiSlice {
  discardConfirmation: DiscardConfirmationState | null;
  requestDiscardConfirmation: (
    onConfirm: () => void,
    message?: string,
    title?: string,
    options?: {
      confirmLabel?: string;
      cancelLabel?: string;
      alwaysPrompt?: boolean;
      tone?: 'danger' | 'warning';
    }
  ) => void;
  cancelDiscardConfirmation: () => void;

  promptModal: PromptModalState | null;
  openPromptModal: (params: Omit<PromptModalState, 'isOpen'>) => void;
  closePromptModal: () => void;

  contextMenu: ContextMenuState | null;
  openContextMenu: (state: ContextMenuState) => void;
  closeContextMenu: () => void;
}

interface ViewUiHostState extends ViewUiSlice {
  hasDocument: boolean;
  isDirty: boolean;
  document: { name: string };
}

export const createViewUiSlice: StateCreator<ViewUiHostState, [], [], ViewUiSlice> = (set, get) => ({
  discardConfirmation: null,
  requestDiscardConfirmation: (onConfirm, message, title, options) => {
    const state = get();
    if (!options?.alwaysPrompt && (!state.hasDocument || !state.isDirty)) {
      onConfirm();
      return;
    }
    set({
      discardConfirmation: {
        isOpen: true,
        title: title || 'Unsaved changes',
        message:
          message ||
          `Document "${state.document.name}" has unsaved changes. Discarding removes recent edits.`,
        confirmLabel: options?.confirmLabel,
        cancelLabel: options?.cancelLabel,
        tone: options?.tone ?? 'danger',
        onConfirm: () => {
          set({ discardConfirmation: null });
          onConfirm();
        },
      },
    });
  },
  cancelDiscardConfirmation: () => set({ discardConfirmation: null }),

  promptModal: null,
  openPromptModal: (params) =>
    set({
      promptModal: {
        ...params,
        isOpen: true,
      },
    }),
  closePromptModal: () => set({ promptModal: null }),

  contextMenu: null,
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
});
