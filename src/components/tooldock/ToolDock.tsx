import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { ColorSwatches } from './ColorSwatches';
import {
  Move,
  SquareDashed,
  Lasso,
  Crop,
  Pipette,
  Paintbrush,
  Stamp,
  Eraser,
  PaintBucket,
  Type,
  Square,
  Hand,
  ZoomIn,
} from 'lucide-react';

interface ToolItem {
  id: ToolType;
  label: string;
  hotkey: string;
  icon: React.ReactNode;
}

export const ToolDock: React.FC = () => {
  const { activeTool, setActiveTool } = useEditorStore();

  const tools: ToolItem[] = [
    { id: 'move', label: 'Move Tool', hotkey: 'V', icon: <Move size={15} /> },
    { id: 'marquee-rect', label: 'Marquee Selection', hotkey: 'M', icon: <SquareDashed size={15} /> },
    { id: 'lasso', label: 'Lasso Selection', hotkey: 'L', icon: <Lasso size={15} /> },
    { id: 'crop', label: 'Crop Tool', hotkey: 'C', icon: <Crop size={15} /> },
    { id: 'eyedropper', label: 'Eyedropper', hotkey: 'I', icon: <Pipette size={15} /> },
    { id: 'brush', label: 'Brush Tool', hotkey: 'B', icon: <Paintbrush size={15} /> },
    { id: 'clone-stamp', label: 'Clone Stamp', hotkey: 'S', icon: <Stamp size={15} /> },
    { id: 'eraser', label: 'Eraser Tool', hotkey: 'E', icon: <Eraser size={15} /> },
    { id: 'paint-bucket', label: 'Paint Bucket Tool', hotkey: 'G', icon: <PaintBucket size={15} /> },
    { id: 'text', label: 'Type Tool', hotkey: 'T', icon: <Type size={15} /> },
    { id: 'shape-rect', label: 'Shape Tool', hotkey: 'U', icon: <Square size={15} /> },
    { id: 'hand', label: 'Hand Tool', hotkey: 'H', icon: <Hand size={15} /> },
    { id: 'zoom', label: 'Zoom Tool', hotkey: 'Z', icon: <ZoomIn size={15} /> },
  ];

  return (
    <div className="w-9 sm:w-10 bg-pea-darker border-r border-pea-border flex flex-col items-center py-1 select-none z-30 overflow-y-auto overflow-x-hidden shrink-0">
      <div className="flex flex-col space-y-0.5">
        {tools.map((t) => {
          const isActive =
            activeTool === t.id ||
            (t.id === 'marquee-rect' && activeTool === 'marquee-ellipse') ||
            (t.id === 'shape-rect' && activeTool.startsWith('shape-'));

          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              title={`${t.label} (${t.hotkey})`}
              className={`w-7 h-7 flex items-center justify-center rounded-xs transition-colors cursor-pointer ${
                isActive
                  ? 'bg-pea-hover text-pea-bright border border-pea-border'
                  : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
              }`}
            >
              {t.icon}
            </button>
          );
        })}
      </div>

      <ColorSwatches />
    </div>
  );
};
