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
      { keys: 'V', desc: 'Move / Selection Transform Tool' },
      { keys: 'M', desc: 'Rectangular / Elliptical Marquee' },
      { keys: 'L', desc: 'Lasso / Polygonal Lasso Tool' },
      { keys: 'W', desc: 'Magic Wand / Quick Selection' },
      { keys: 'C', desc: 'Crop Tool' },
      { keys: 'I', desc: 'Eyedropper Tool' },
      { keys: 'B', desc: 'Brush Tool' },
      { keys: 'E', desc: 'Eraser Tool' },
      { keys: 'G', desc: 'Gradient Tool / Paint Bucket' },
      { keys: 'T', desc: 'Horizontal Type Tool' },
      { keys: 'P', desc: 'Pen / Vector Path Tool' },
      { keys: 'H', desc: 'Hand Tool (Pan canvas)' },
      { keys: 'Z', desc: 'Zoom Tool' },
      { keys: 'X', desc: 'Swap Foreground / Background Colors' },
      { keys: 'D', desc: 'Reset Default Colors (Black & White)' },
    ],
  },
  {
    category: 'File & Document',
    shortcuts: [
      { keys: 'Ctrl + N', desc: 'New Document' },
      { keys: 'Ctrl + O', desc: 'Open File from Computer' },
      { keys: 'Ctrl + S', desc: 'Save / Export Project' },
      { keys: 'Ctrl + W', desc: 'Close Active Document' },
      { keys: 'Alt + H', desc: 'Toggle Home / Start Screen' },
      { keys: 'Ctrl + K', desc: 'Open Command Palette' },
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
      { keys: 'Shift + F5', desc: 'Fill Dialog (Foreground, White, Black)' },
      { keys: 'Alt + Backspace', desc: 'Fill with Foreground color' },
      { keys: 'Ctrl + Backspace', desc: 'Fill with Background color' },
      { keys: 'Delete / Backspace', desc: 'Clear selected pixels' },
    ],
  },
  {
    category: 'Image & Adjustments',
    shortcuts: [
      { keys: 'Alt + Ctrl + I', desc: 'Image Size (Resample image)' },
      { keys: 'Ctrl + L', desc: 'Levels Dialog' },
      { keys: 'Ctrl + M', desc: 'Curves Dialog' },
      { keys: 'Ctrl + U', desc: 'Hue / Saturation & Camera Raw' },
      { keys: 'Ctrl + I', desc: 'Invert Colors' },
      { keys: 'Ctrl + Shift + U', desc: 'Desaturate (Convert to Grayscale)' },
    ],
  },
  {
    category: 'Layer Operations',
    shortcuts: [
      { keys: 'Shift + Ctrl + N', desc: 'Create New Layer' },
      { keys: 'Ctrl + J', desc: 'Layer Via Copy / Duplicate Layer' },
      { keys: 'Ctrl + Shift + J', desc: 'Layer Via Cut' },
      { keys: 'Ctrl + G', desc: 'Group Selected Layers into Folder' },
      { keys: 'Ctrl + Alt + G', desc: 'Create / Release Clipping Mask' },
      { keys: 'Ctrl + ]', desc: 'Bring Layer Forward' },
      { keys: 'Ctrl + [', desc: 'Send Layer Backward' },
      { keys: 'Ctrl + Shift + ]', desc: 'Bring Layer to Front' },
      { keys: 'Ctrl + Shift + [', desc: 'Send Layer to Back' },
      { keys: 'Ctrl + E', desc: 'Merge Layer Down' },
      { keys: 'Shift + Ctrl + E', desc: 'Merge Visible Layers' },
    ],
  },
  {
    category: 'Selection Tools',
    shortcuts: [
      { keys: 'Ctrl + A', desc: 'Select All' },
      { keys: 'Ctrl + D', desc: 'Deselect (Clear selection)' },
      { keys: 'Shift + Ctrl + I', desc: 'Inverse Selection' },
      { keys: 'Shift + F6', desc: 'Feather Selection Dialog' },
    ],
  },
  {
    category: 'View & Navigation',
    shortcuts: [
      { keys: 'Space + Drag', desc: 'Pan / Hand drag across canvas' },
      { keys: 'Ctrl + / Ctrl -', desc: 'Zoom In / Zoom Out' },
      { keys: 'Ctrl + 0', desc: 'Fit Document to Screen' },
      { keys: 'Ctrl + 1', desc: 'Actual Pixels (100% Zoom)' },
      { keys: 'Ctrl + R', desc: 'Toggle Rulers' },
      { keys: 'F7', desc: 'Toggle Layers Panel' },
      { keys: 'Enter', desc: 'Confirm Transform / Tool action' },
      { keys: 'Escape', desc: 'Cancel Transform / Close Modal' },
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
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[94vw] max-w-[620px] max-h-[85vh] flex flex-col shadow-2xl text-pea-text text-xs rounded-xs overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center gap-2">
            <Command size={14} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright text-xs">Keyboard Shortcuts Reference</span>
          </div>
          <button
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
            <input
              type="text"
              placeholder="Search shortcuts (e.g. brush, merge, zoom, layer)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-pea-panel border border-pea-border pl-8 pr-3 py-1.5 text-xs text-pea-bright placeholder-pea-text/40 focus:outline-none focus:border-pea-accent rounded-xs"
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
                <h4 className="text-[11px] font-semibold text-pea-accent uppercase tracking-wider px-1">
                  {group.category}
                </h4>
                <div className="bg-pea-darkest border border-pea-border rounded-xs divide-y divide-pea-border/50">
                  {group.shortcuts.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-1.5 hover:bg-pea-panel/50 text-[11px]"
                    >
                      <span className="text-pea-text">{s.desc}</span>
                      <kbd className="px-2 py-0.5 bg-pea-panel border border-pea-border rounded font-mono text-[10px] text-pea-bright font-medium shadow-xs">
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
        <div className="flex items-center justify-between px-4 py-2 bg-pea-darker border-t border-pea-border shrink-0 text-[10px] text-pea-text/70">
          <span>Photoshop & Photopea Industry Standard</span>
          <button
            onClick={() => openModal(null)}
            className="px-3.5 py-1 text-xs bg-pea-panel hover:bg-pea-hover text-pea-bright border border-pea-border rounded-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
