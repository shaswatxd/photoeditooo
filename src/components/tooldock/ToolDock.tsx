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
    { id: 'move', label: 'Move & Transform', hotkey: 'V', icon: <Move size={16} /> },
    { id: 'marquee-rect', label: 'Marquee Selection', hotkey: 'M', icon: <SquareDashed size={16} /> },
    { id: 'lasso', label: 'Lasso Selection', hotkey: 'L', icon: <Lasso size={16} /> },
    { id: 'crop', label: 'Crop Tool', hotkey: 'C', icon: <Crop size={16} /> },
    { id: 'eyedropper', label: 'Eyedropper', hotkey: 'I', icon: <Pipette size={16} /> },
    { id: 'brush', label: 'Art Brush', hotkey: 'B', icon: <Paintbrush size={16} /> },
    { id: 'clone-stamp', label: 'Clone Stamp', hotkey: 'S', icon: <Stamp size={16} /> },
    { id: 'eraser', label: 'Eraser', hotkey: 'E', icon: <Eraser size={16} /> },
    { id: 'paint-bucket', label: 'Paint Bucket', hotkey: 'G', icon: <PaintBucket size={16} /> },
    { id: 'text', label: 'Type Tool', hotkey: 'T', icon: <Type size={16} /> },
    { id: 'shape-rect', label: 'Vector Shapes', hotkey: 'U', icon: <Square size={16} /> },
    { id: 'hand', label: 'Hand Tool', hotkey: 'H', icon: <Hand size={16} /> },
    { id: 'zoom', label: 'Zoom Tool', hotkey: 'Z', icon: <ZoomIn size={16} /> },
  ];

  return (
    <div className="w-11 bg-pea-darker border-r border-pea-border flex flex-col items-center py-2 select-none z-30 shadow-xs">
      <div className="flex flex-col space-y-1">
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
              className={`w-8 h-8 flex items-center justify-center rounded-md transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/50 shadow-brand'
                  : 'text-pea-text hover:bg-pea-hover hover:text-pea-bright'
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
