import { useEffect } from 'react';
import type React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SelectionMask } from '../../core/SelectionMask';
import type { Point } from '../../types/editor';

interface ViewportKeySetters {
  setIsSpacePressed: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPanning: React.Dispatch<React.SetStateAction<boolean>>;
  setLassoPoints: React.Dispatch<React.SetStateAction<Point[]>>;
}

/**
 * Window keys the canvas listens to: Space holds the hand tool, Enter applies a
 * crop or closes a polygonal lasso, and Escape drops an unfinished lasso.
 */
export function useViewportKeys({
  setIsSpacePressed,
  setIsPanning,
  setLassoPoints,
}: ViewportKeySetters): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        setIsSpacePressed(true);
      }
      if (e.key === 'Enter' && useEditorStore.getState().activeTool === 'crop') {
        const state = useEditorStore.getState();
        const r = state.cropRect || {
          x: 0,
          y: 0,
          width: state.document.width,
          height: state.document.height,
        };
        state.executeCrop(r);
      }
      if (e.key === 'Enter' && useEditorStore.getState().activeTool === 'lasso') {
        setLassoPoints((pts) => {
          if (pts.length >= 3) {
            const state = useEditorStore.getState();
            const draft = new SelectionMask();
            draft.setLasso(pts);
            state.selectionMask.combine(
              draft,
              state.toolOptions.selectionMode ?? 'new',
              state.document.width,
              state.document.height
            );
            state.commitSelection('Polygonal lasso');
          }
          return [];
        });
      }
      if (e.key === 'Escape' && useEditorStore.getState().activeTool === 'lasso') {
        setLassoPoints([]);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [setIsSpacePressed, setIsPanning, setLassoPoints]);
}
