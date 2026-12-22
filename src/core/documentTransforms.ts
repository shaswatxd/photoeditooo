/**
 * Whole-document turns and flips, each as one undo step. Shared by the Image
 * menu and the command palette's Ask box.
 */
import { useEditorStore } from '../store/useEditorStore';
import { flipLayerPixels, rotateLayerPixelsCW, rotatedLayerOrigin } from './layerGeometry';

export function flipDocument(direction: 'horizontal' | 'vertical'): void {
  const state = useEditorStore.getState();
  const { width: docW, height: docH } = state.document;
  for (const l of state.layers) {
    flipLayerPixels(l, direction);
    if (direction === 'horizontal') l.x = docW - (l.x + l.width);
    else l.y = docH - (l.y + l.height);
  }
  useEditorStore.setState({ layers: [...state.layers] });
  state.pushHistory(`Flip canvas ${direction === 'horizontal' ? 'horizontal' : 'vertical'}`);
}

/** Turns the whole document clockwise by `quarterTurns`. */
export function rotateDocument(quarterTurns: 1 | 2 | 3): void {
  const state = useEditorStore.getState();
  const { width: docW, height: docH } = state.document;
  for (const l of state.layers) {
    const origin = rotatedLayerOrigin(l.x, l.y, l.width, l.height, docW, docH, quarterTurns);
    for (let i = 0; i < quarterTurns; i++) rotateLayerPixelsCW(l);
    l.x = origin.x;
    l.y = origin.y;
  }
  const swap = quarterTurns % 2 === 1;
  useEditorStore.setState({
    document: { ...state.document, width: swap ? docH : docW, height: swap ? docW : docH },
    layers: [...state.layers],
  });
  state.pushHistory(quarterTurns === 2 ? 'Rotate Canvas 180°' : quarterTurns === 1 ? 'Rotate Canvas 90° CW' : 'Rotate Canvas 90° CCW');
}
