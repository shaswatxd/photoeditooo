/// <reference types="vite/client" />
import type { Layer } from './core/Layer';

declare global {
  interface Window {
    __PHOTOEDITOOO_CLIPBOARD_LAYER__?: Layer;
    __editorStore?: unknown;
  }
}
