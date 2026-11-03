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
    { id: 'move', label: 'Move Tool', hotkey: 'V', icon: <Move size={17} /> },
    { id: 'marquee-rect', label: 'Rectangular Marquee', hotkey: 'M', icon: <SquareDashed size={17} /> },
    { id: 'lasso', label: 'Lasso Selection', hotkey: 'L', icon: <Lasso size={17} /> },
    { id: 'crop', label: 'Crop Tool', hotkey: 'C', icon: <Crop size={17} /> },
    { id: 'eyedropper', label: 'Eyedropper', hotkey: 'I', icon: <Pipette size={17} /> },
    { id: 'brush', label: 'Brush Tool', hotkey: 'B', icon: <Paintbrush size={17} /> },
    { id: 'clone-stamp', label: 'Clone Stamp', hotkey: 'S', icon: <Stamp size={17} /> },
    { id: 'eraser', label: 'Eraser Tool', hotkey: 'E', icon: <Eraser size={17} /> },
    { id: 'paint-bucket', label: 'Paint Bucket Tool', hotkey: 'G', icon: <PaintBucket size={17} /> },
    { id: 'text', label: 'Type / Text Tool', hotkey: 'T', icon: <Type size={17} /> },
    { id: 'shape-rect', label: 'Rectangle Shape', hotkey: 'U', icon: <Square size={17} /> },
    { id: 'hand', label: 'Hand Tool', hotkey: 'H', icon: <Hand size={17} /> },
    { id: 'zoom', label: 'Zoom Tool', hotkey: 'Z', icon: <ZoomIn size={17} /> },
  ];

  return (
    <div className="w-10 bg-pea-darker border-r border-pea-border flex flex-col items-center py-2 select-none z-30">
      <div className="flex flex-col space-y-1">
        {tools.map((t) => {
          const isActive = activeTool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              title={`${t.label} (${t.hotkey})`}
              className={`w-7 h-7 flex items-center justify-center rounded-xs transition-colors ${
                isActive
                  ? 'bg-pea-hover text-pea-bright border border-pea-border/80 shadow-xs'
                  : 'text-pea-text hover:bg-pea-panel hover:text-pea-bright'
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
