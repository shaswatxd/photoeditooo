import { create } from 'zustand';
import type { Point } from '../types/editor';

/** Where the clone stamp copies from, shared by the canvas, its overlay and the options bar. */
interface CloneSourceState {
  source: (Point & { docId: string }) | null;
  /** Brush to source distance once a stroke has fixed it. */
  offset: Point | null;
  /** The next click on the canvas sets the source (touch has no Alt key). */
  picking: boolean;
  setPicking: (picking: boolean) => void;
  setSource: (source: CloneSourceState['source']) => void;
  setOffset: (offset: Point | null) => void;
}

export const useCloneSourceStore = create<CloneSourceState>((set) => ({
  source: null,
  offset: null,
  picking: false,
  setPicking: (picking) => set({ picking }),
  setSource: (source) => set({ source, offset: null, picking: false }),
  setOffset: (offset) => set({ offset }),
}));
