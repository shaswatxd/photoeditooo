import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X, Search, Command } from 'lucide-react';

interface ShortcutGroup {
  category: string;
  shortcuts: { keys: string; desc: string }[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    category: 'Essential Tools',
    shortcuts: [
      { keys: 'V', desc: 'Move / selection transform tool' },
      { keys: 'M', desc: 'Rectangular / elliptical marquee' },
      { keys: 'L', desc: 'Lasso / polygonal lasso tool' },
      { keys: 'W', desc: 'Magic wand / quick selection' },
      { keys: 'C', desc: 'Crop tool' },
      { keys: 'I', desc: 'Eyedropper tool' },
      { keys: 'B', desc: 'Brush tool' },
      { keys: 'E', desc: 'Eraser tool' },
      { keys: 'G', desc: 'Gradient tool / paint bucket' },
      { keys: 'T', desc: 'Horizontal type tool' },
      { keys: 'P', desc: 'Pen tool (drag anchors, Alt+drag Bezier handle)' },
      { keys: 'H', desc: 'Hand tool (pan canvas)' },
      { keys: 'Z', desc: 'Zoom tool' },
      { keys: 'X', desc: 'Swap foreground / background colors' },
      { keys: 'D', desc: 'Reset default colors (black & white)' },
    ],
  },
  {
    category: 'File & Document',
    shortcuts: [
      { keys: 'Ctrl + N', desc: 'New document' },
      { keys: 'Ctrl + O', desc: 'Open file from computer' },
      { keys: 'Ctrl + S', desc: 'Save / export project' },
      { keys: 'Ctrl + W', desc: 'Close active document' },
      { keys: 'Alt + H', desc: 'Toggle home / start screen' },
      { keys: 'Ctrl + K', desc: 'Open command palette' },
    ],
  },
  {
    category: 'Edit & Clipboard',
    shortcuts: [
      { keys: 'Ctrl + Z', desc: 'Undo last step' },
      { keys: 'Ctrl + Shift + Z / Ctrl + Y', desc: 'Redo step' },
      { keys: 'Ctrl + C', desc: 'Copy selected pixels' },
      { keys: 'Ctrl + Shift + C', desc: 'Copy Merged (all visible layers)' },
      { keys: 'Ctrl + V', desc: 'Paste into new layer' },
      { keys: 'Ctrl + Shift + V', desc: 'Paste in Place (exact coordinates)' },
      { keys: 'Ctrl + T', desc: 'Free Transform active layer / selection' },
      { keys: 'Shift + F5', desc: 'Fill dialog (foreground, white, black)' },
      { keys: 'Alt + Backspace', desc: 'Fill with Foreground color' },
      { keys: 'Ctrl + Backspace', desc: 'Fill with Background color' },
      { keys: 'Delete / Backspace', desc: 'Clear selected pixels' },
    ],
  },
  {
    category: 'Image & Adjustments',
    shortcuts: [
      { keys: 'Alt + Ctrl + I', desc: 'Image size (resample image)' },
      { keys: 'Ctrl + L', desc: 'Levels dialog' },
      { keys: 'Ctrl + M', desc: 'Curves dialog' },
      { keys: 'Ctrl + U', desc: 'Hue / saturation & camera raw' },
      { keys: 'Ctrl + I', desc: 'Invert colors' },
      { keys: 'Ctrl + Shift + U', desc: 'Desaturate (convert to grayscale)' },
    ],
  },
  {
    category: 'Layer Operations',
    shortcuts: [
      { keys: 'Shift + Ctrl + N', desc: 'Create new layer' },
      { keys: 'Ctrl + J', desc: 'Layer via copy / duplicate layer' },
      { keys: 'Ctrl + Shift + J', desc: 'Layer via cut' },
      { keys: 'Ctrl + G', desc: 'Group selected layers into folder' },
      { keys: 'Ctrl + Alt + G', desc: 'Create / release clipping mask' },
      { keys: 'Ctrl + ]', desc: 'Bring layer forward' },
      { keys: 'Ctrl + [', desc: 'Send layer backward' },
      { keys: 'Ctrl + Shift + ]', desc: 'Bring layer to front' },
      { keys: 'Ctrl + Shift + [', desc: 'Send layer to back' },
      { keys: 'Ctrl + E', desc: 'Merge layer down' },
      { keys: 'Shift + Ctrl + E', desc: 'Merge visible layers' },
    ],
  },
  {
    category: 'Selection Tools',
    shortcuts: [
      { keys: 'Ctrl + A', desc: 'Select all' },
      { keys: 'Ctrl + D', desc: 'Deselect (clear selection)' },
      { keys: 'Shift + Ctrl + I', desc: 'Inverse selection' },
      { keys: 'Shift + F6', desc: 'Feather selection dialog' },
    ],
  },
  {
    category: 'View & Navigation',
    shortcuts: [
      { keys: 'Space + Drag', desc: 'Pan / Hand drag across canvas' },
      { keys: 'Ctrl + / Ctrl -', desc: 'Zoom in / zoom out' },
      { keys: 'Ctrl + 0', desc: 'Fit document to screen' },
      { keys: 'Ctrl + 1', desc: 'Actual pixels (100% zoom)' },
      { keys: 'Ctrl + R', desc: 'Toggle rulers' },
      { keys: 'F7', desc: 'Toggle layers panel' },
      { keys: 'Enter', desc: 'Confirm transform / tool action' },
      { keys: 'Escape', desc: 'Cancel transform / close modal' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC = () => {
  const { modalOpen, openModal } = useEditorStore();
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (modalOpen !== 'shortcuts') return;
    setSearchTerm('');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, openModal]);

  if (modalOpen !== 'shortcuts') return null;

  const filteredGroups = SHORTCUT_GROUPS.map((group) => ({
    category: group.category,
    shortcuts: group.shortcuts.filter(
      (s) =>
        s.desc.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.keys.toLowerCase().includes(searchTerm.toLowerCase())
    ),
  })).filter((group) => group.shortcuts.length > 0);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 animate-backdrop-enter"
    >
      <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="bg-pea-panel border border-pea-border w-[94vw] max-w-[620px] max-h-[85vh] flex flex-col shadow-2xl text-pea-text text-xs rounded-xs overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center gap-2">
            <Command size={14} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright text-xs">Keyboard shortcuts reference</span>
          </div>
          <button
            type="button"
            aria-label="Close keyboard shortcuts"
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-3 bg-pea-darkest border-b border-pea-border shrink-0">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-2 text-pea-text/50" />
            <input aria-label="Search shortcuts"
              type="text"
              placeholder="Search shortcuts (e.g. brush, merge, zoom, layer)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-pea-panel border border-pea-border pl-8 pr-3 py-1.5 text-xs text-pea-bright placeholder-pea-text/40 focus:outline-hidden focus:border-pea-accent rounded-xs"
              autoFocus
            />
          </div>
        </div>

        {/* Shortcuts List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {filteredGroups.length === 0 ? (
            <div className="text-center py-8 text-pea-text/60">
              No shortcuts found matching "{searchTerm}"
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.category} className="space-y-1.5">
                <h4 className="text-ui-xs font-semibold text-pea-accent px-1">
                  {group.category}
                </h4>
                <div className="bg-pea-darkest border border-pea-border rounded-xs divide-y divide-pea-border/50">
                  {group.shortcuts.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-1.5 hover:bg-pea-panel/50 text-ui-xs"
                    >
                      <span className="text-pea-text">{s.desc}</span>
                      <kbd className="px-2 py-0.5 bg-pea-panel border border-pea-border rounded font-mono text-ui-xs text-pea-bright font-medium shadow-2xs">
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 bg-pea-darker border-t border-pea-border shrink-0 text-ui-xs text-pea-text/70">
          <span>Keyboard shortcuts</span>
          <button
            onClick={() => openModal(null)}
            className="dlg-btn"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
