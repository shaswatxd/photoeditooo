import { create } from 'zustand';

/** Which history step the History brush paints back from (null = the first step). */
interface HistoryBrushState {
  sourceId: string | null;
  setSource: (entryId: string | null) => void;
}

export const useHistoryBrushStore = create<HistoryBrushState>((set) => ({
  sourceId: null,
  setSource: (sourceId) => set({ sourceId }),
}));
