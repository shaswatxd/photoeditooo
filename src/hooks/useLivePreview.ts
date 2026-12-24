import { useEffect, useRef } from 'react';
import { LivePreview, type PreviewEffect } from '../store/livePreview';
import { useEditorStore } from '../store/useEditorStore';

/**
 * Shows `effect` on the active layer while a dialog is open, and the original while it is
 * null. Memoize the effect: a new object means the settings changed. The dialog ends the
 * preview with `commit` or `cancel`; closing it any other way brings the original back.
 */
export function useLivePreview(
  open: boolean,
  layerId: string | null,
  effect: PreviewEffect | null,
  onBusy?: (busy: boolean) => void
): React.RefObject<LivePreview | null> {
  const preview = useRef<LivePreview | null>(null);

  useEffect(() => {
    if (!open) return;
    const layer = useEditorStore.getState().layers.find((l) => l.id === layerId);
    if (!layer) return;
    const live = new LivePreview(layer, onBusy);
    preview.current = live;
    return () => {
      live.dispose();
      preview.current = null;
    };
  }, [open, layerId, onBusy]);

  useEffect(() => {
    if (open) preview.current?.show(effect);
  }, [open, layerId, effect]);

  return preview;
}
