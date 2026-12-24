/**
 * Asks the canvas view to draw again without telling the rest of the editor.
 *
 * Putting a new `layers` array in the store re-renders every panel and redraws
 * every thumbnail. A slider being dragged needs only the photo itself redrawn, so
 * live previews call this for each frame and update the store once at the end.
 */
type Repaint = () => void;

const views = new Set<Repaint>();

/** Registers a view; returns the function that removes it. */
export function onViewportRepaint(repaint: Repaint): () => void {
  views.add(repaint);
  return () => {
    views.delete(repaint);
  };
}

export function requestViewportRepaint(): void {
  for (const repaint of views) repaint();
}
