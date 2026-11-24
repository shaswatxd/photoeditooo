/**
 * Shared command labels and keyboard shortcuts used across MenuBar,
 * CommandPalette, and KeyboardShortcutsModal so definitions stay in sync.
 */
export interface ShortcutDef {
  id: string;
  label: string;
  shortcut: string;
  category: 'File' | 'Edit' | 'Image' | 'Layer' | 'Select' | 'Filter' | 'View' | 'Tools';
}

export const COMMAND_SHORTCUTS: Record<string, ShortcutDef> = {
  newDocument: { id: 'newDocument', label: 'New document', shortcut: 'Ctrl+N', category: 'File' },
  openFile: { id: 'openFile', label: 'Open from computer', shortcut: 'Ctrl+O', category: 'File' },
  exportImage: { id: 'exportImage', label: 'Export', shortcut: 'Ctrl+Shift+S', category: 'File' },
  closeDocument: { id: 'closeDocument', label: 'Close document', shortcut: 'Ctrl+W', category: 'File' },
  undo: { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', category: 'Edit' },
  redo: { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', category: 'Edit' },
  copyMerged: { id: 'copyMerged', label: 'Copy merged', shortcut: 'Ctrl+Shift+C', category: 'Edit' },
  pasteInPlace: { id: 'pasteInPlace', label: 'Paste in place', shortcut: 'Ctrl+Shift+V', category: 'Edit' },
  fill: { id: 'fill', label: 'Fill', shortcut: 'Shift+F5', category: 'Edit' },
  freeTransform: { id: 'freeTransform', label: 'Free transform', shortcut: 'Ctrl+T', category: 'Edit' },
  imageSize: { id: 'imageSize', label: 'Image size', shortcut: 'Ctrl+Alt+I', category: 'Image' },
  levels: { id: 'levels', label: 'Levels', shortcut: 'Ctrl+L', category: 'Image' },
  curves: { id: 'curves', label: 'Curves', shortcut: 'Ctrl+M', category: 'Image' },
  duplicateLayer: { id: 'duplicateLayer', label: 'Duplicate layer', shortcut: 'Ctrl+J', category: 'Layer' },
  mergeDown: { id: 'mergeDown', label: 'Merge down', shortcut: 'Ctrl+E', category: 'Layer' },
  mergeVisible: { id: 'mergeVisible', label: 'Merge visible', shortcut: 'Ctrl+Shift+E', category: 'Layer' },
  groupLayers: { id: 'groupLayers', label: 'Group layers', shortcut: 'Ctrl+G', category: 'Layer' },
  clippingMask: { id: 'clippingMask', label: 'Create clipping mask', shortcut: 'Ctrl+Alt+G', category: 'Layer' },
  selectAll: { id: 'selectAll', label: 'Select all', shortcut: 'Ctrl+A', category: 'Select' },
  deselect: { id: 'deselect', label: 'Deselect', shortcut: 'Ctrl+D', category: 'Select' },
  inverseSelection: { id: 'inverseSelection', label: 'Inverse selection', shortcut: 'Ctrl+Shift+I', category: 'Select' },
  filterGallery: { id: 'filterGallery', label: 'Filter gallery', shortcut: 'Ctrl+Alt+F', category: 'Filter' },
  fitOnScreen: { id: 'fitOnScreen', label: 'Fit on screen', shortcut: 'Ctrl+0', category: 'View' },
  zoomIn: { id: 'zoomIn', label: 'Zoom in', shortcut: 'Ctrl+=', category: 'View' },
  zoomOut: { id: 'zoomOut', label: 'Zoom out', shortcut: 'Ctrl+-', category: 'View' },
  toggleRulers: { id: 'toggleRulers', label: 'Rulers', shortcut: 'Ctrl+R', category: 'View' },
  togglePanels: { id: 'togglePanels', label: 'Toggle panels', shortcut: 'F7', category: 'View' },
  settings: { id: 'settings', label: 'Settings', shortcut: 'Ctrl+,', category: 'View' },
  commandPalette: { id: 'commandPalette', label: 'Command palette', shortcut: 'Ctrl+K', category: 'View' },
  shortcuts: { id: 'shortcuts', label: 'Keyboard shortcuts', shortcut: 'F1', category: 'View' },
};
