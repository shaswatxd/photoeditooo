import React, { useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { ColorSwatches } from './ColorSwatches';
import { useLongPress } from '../../hooks/useLongPress';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import {
  Move,
  SquareDashed,
  Lasso,
  Wand2,
  Crop,
  Pipette,
  Bandage,
  Paintbrush,
  Stamp,
  Eraser,
  Sun,
  Flame,
  Droplets,
  Sparkles,
  PaintBucket,
  PenTool as PenIcon,
  Type,
  Square,
  Heart,
  Hand,
  ZoomIn,
  CircleDot,
} from 'lucide-react';

interface ToolItem {
  id: ToolType;
  label: string;
  hotkey: string;
  icon: React.ReactNode;
  hasSubTools?: boolean;
}

const GradientIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <defs>
      <linearGradient id="dockGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
        <stop offset="100%" stopColor="currentColor" stopOpacity="0.15" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="18" height="18" rx="2" fill="url(#dockGrad)" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export const ToolDock: React.FC = () => {
  const { activeTool, setActiveTool, quickMaskMode, toggleQuickMask } = useEditorStore();
  const touchHint = isMobileOrTouchDevice();

  const tools: ToolItem[] = [
    { id: 'move', label: 'Move Tool', hotkey: 'V', icon: <Move size={15} /> },
    { id: 'marquee-rect', label: 'Marquee Selection', hotkey: 'M', icon: <SquareDashed size={15} />, hasSubTools: true },
    { id: 'lasso', label: 'Lasso Selection', hotkey: 'L', icon: <Lasso size={15} /> },
    {
      id: activeTool === 'quick-selection' ? 'quick-selection' : 'magic-wand',
      label: activeTool === 'quick-selection' ? 'Quick Selection Tool' : 'Magic Wand Tool',
      hotkey: 'W',
      icon: <Wand2 size={15} />,
      hasSubTools: true,
    },
    { id: 'crop', label: 'Crop Tool', hotkey: 'C', icon: <Crop size={15} /> },
    { id: 'eyedropper', label: 'Eyedropper', hotkey: 'I', icon: <Pipette size={15} /> },
    {
      id: activeTool === 'patch' ? 'patch' : 'healing',
      label: activeTool === 'patch' ? 'Patch Tool' : 'Spot Healing Brush',
      hotkey: 'J',
      icon: <Bandage size={15} />,
      hasSubTools: true,
    },
    { id: 'brush', label: 'Brush Tool', hotkey: 'B', icon: <Paintbrush size={15} />, hasSubTools: true },
    { id: 'clone-stamp', label: 'Clone Stamp', hotkey: 'S', icon: <Stamp size={15} /> },
    { id: 'eraser', label: 'Eraser Tool', hotkey: 'E', icon: <Eraser size={15} /> },
    {
      id: 'dodge',
      label:
        activeTool === 'burn'
          ? 'Burn Tool'
          : activeTool === 'sponge'
          ? 'Sponge Tool'
          : 'Dodge Tool',
      hotkey: 'O',
      icon:
        activeTool === 'burn' ? (
          <Flame size={15} />
        ) : activeTool === 'sponge' ? (
          <CircleDot size={15} />
        ) : (
          <Sun size={15} />
        ),
      hasSubTools: true,
    },
    {
      id: 'blur',
      label:
        activeTool === 'sharpen'
          ? 'Sharpen Tool'
          : activeTool === 'smudge'
          ? 'Smudge Tool'
          : 'Blur Tool',
      hotkey: 'R',
      icon:
        activeTool === 'sharpen' ? (
          <Sparkles size={15} />
        ) : activeTool === 'smudge' ? (
          <Hand size={15} />
        ) : (
          <Droplets size={15} />
        ),
      hasSubTools: true,
    },
    {
      id: 'gradient',
      label: activeTool === 'paint-bucket' ? 'Paint Bucket Tool' : 'Gradient Tool',
      hotkey: 'G',
      icon: activeTool === 'paint-bucket' ? <PaintBucket size={15} /> : <GradientIcon size={15} />,
      hasSubTools: true,
    },
    { id: 'pen', label: 'Pen Tool', hotkey: 'P', icon: <PenIcon size={15} /> },
    { id: 'text', label: 'Type Tool', hotkey: 'T', icon: <Type size={15} /> },
    {
      id: 'shape-rect',
      label:
        activeTool === 'shape-ellipse'
          ? 'Ellipse Shape'
          : activeTool === 'shape-line'
          ? 'Line Shape'
          : activeTool === 'shape-custom'
          ? 'Custom Shape Tool'
          : 'Shape Tool',
      hotkey: 'U',
      icon: activeTool === 'shape-custom' ? <Heart size={15} /> : <Square size={15} />,
      hasSubTools: true,
    },
    { id: 'hand', label: 'Hand Tool', hotkey: 'H', icon: <Hand size={15} />, hasSubTools: true },
    { id: 'zoom', label: 'Zoom Tool', hotkey: 'Z', icon: <ZoomIn size={15} /> },
  ];

  // Opens the tool-group menu at a screen position. Used by both the desktop
  // right-click and the touch long press.
  const openToolMenuAt = (x: number, y: number, toolId: ToolType) => {
    const store = useEditorStore.getState();

    if (toolId === 'healing' || toolId === 'patch') {
      store.openContextMenu({
        x,
        y,
        title: 'Healing & Retouching',
        items: [
          {
            label: 'Spot Healing Brush',
            shortcut: 'J',
            onClick: () => store.setActiveTool('healing'),
          },
          {
            label: 'Patch Tool',
            shortcut: 'J',
            onClick: () => store.setActiveTool('patch'),
          },
        ],
      });
      return;
    }

    if (toolId === 'marquee-rect' || toolId === 'marquee-ellipse' || toolId === 'lasso' || toolId === 'magic-wand') {
      store.openContextMenu({
        x,
        y,
        title: 'Selection Tools',
        items: [
          {
            label: 'Rectangular Marquee',
            shortcut: 'M',
            onClick: () => store.setActiveTool('marquee-rect'),
          },
          {
            label: 'Elliptical Marquee',
            shortcut: 'M',
            onClick: () => store.setActiveTool('marquee-ellipse'),
          },
          {
            label: 'Lasso Selection',
            shortcut: 'L',
            onClick: () => store.setActiveTool('lasso'),
          },
          {
            label: 'Magic Wand Tool',
            shortcut: 'W',
            onClick: () => store.setActiveTool('magic-wand'),
          },
          {
            label: 'Quick Selection Tool',
            shortcut: 'W',
            onClick: () => store.setActiveTool('quick-selection'),
          },
        ],
      });
      return;
    }

    if (toolId === 'brush' || toolId === 'clone-stamp' || toolId === 'eraser') {
      store.openContextMenu({
        x,
        y,
        title: 'Painting & Erasing',
        items: [
          {
            label: 'Brush Tool',
            shortcut: 'B',
            onClick: () => store.setActiveTool('brush'),
          },
          {
            label: 'Clone Stamp Tool',
            shortcut: 'S',
            onClick: () => store.setActiveTool('clone-stamp'),
          },
          {
            label: 'Eraser Tool',
            shortcut: 'E',
            onClick: () => store.setActiveTool('eraser'),
          },
        ],
      });
      return;
    }

    if (toolId === 'dodge' || toolId === 'burn' || toolId === 'sponge') {
      store.openContextMenu({
        x,
        y,
        title: 'Toning Tools',
        items: [
          {
            label: 'Dodge Tool (Lighten)',
            shortcut: 'O',
            onClick: () => store.setActiveTool('dodge'),
          },
          {
            label: 'Burn Tool (Darken)',
            shortcut: 'O',
            onClick: () => store.setActiveTool('burn'),
          },
          {
            label: 'Sponge Tool (Saturate / Desaturate)',
            shortcut: 'O',
            onClick: () => store.setActiveTool('sponge'),
          },
        ],
      });
      return;
    }

    if (toolId === 'blur' || toolId === 'sharpen' || toolId === 'smudge') {
      store.openContextMenu({
        x,
        y,
        title: 'Focus & Smudge Tools',
        items: [
          {
            label: 'Blur Tool',
            shortcut: 'R',
            onClick: () => store.setActiveTool('blur'),
          },
          {
            label: 'Sharpen Tool',
            shortcut: 'R',
            onClick: () => store.setActiveTool('sharpen'),
          },
          {
            label: 'Smudge Tool',
            shortcut: 'R',
            onClick: () => store.setActiveTool('smudge'),
          },
        ],
      });
      return;
    }

    if (toolId === 'gradient' || toolId === 'paint-bucket') {
      store.openContextMenu({
        x,
        y,
        title: 'Gradient & Fill Tools',
        items: [
          {
            label: 'Gradient Tool',
            shortcut: 'G',
            onClick: () => store.setActiveTool('gradient'),
          },
          {
            label: 'Paint Bucket Tool',
            shortcut: 'G',
            onClick: () => store.setActiveTool('paint-bucket'),
          },
        ],
      });
      return;
    }

    if (toolId === 'shape-rect' || toolId.startsWith('shape-')) {
      store.openContextMenu({
        x,
        y,
        title: 'Shape Tools',
        items: [
          {
            label: 'Rectangle Shape',
            shortcut: 'U',
            onClick: () => store.setActiveTool('shape-rect'),
          },
          {
            label: 'Ellipse Shape',
            shortcut: 'U',
            onClick: () => store.setActiveTool('shape-ellipse'),
          },
          {
            label: 'Line Shape',
            shortcut: 'U',
            onClick: () => store.setActiveTool('shape-line'),
          },
          {
            label: 'Custom Shape Tool',
            shortcut: 'U',
            onClick: () => store.setActiveTool('shape-custom'),
          },
        ],
      });
      return;
    }

    if (toolId === 'hand' || toolId === 'zoom') {
      store.openContextMenu({
        x,
        y,
        title: 'Navigation Tools',
        items: [
          {
            label: 'Hand Tool',
            shortcut: 'H',
            onClick: () => store.setActiveTool('hand'),
          },
          {
            label: 'Zoom Tool',
            shortcut: 'Z',
            onClick: () => store.setActiveTool('zoom'),
          },
        ],
      });
      return;
    }

    store.setActiveTool(toolId);
  };

  // Which tool the finger is currently holding; the long press callback only
  // receives coordinates, so the tool travels through a ref.
  const pressedToolRef = useRef<ToolType | null>(null);
  const longPress = useLongPress((x, y) => {
    const toolId = pressedToolRef.current;
    if (toolId) openToolMenuAt(x, y, toolId);
  });

  return (
    <div className="w-10 bg-pea-darker border-r border-pea-border flex flex-col items-center py-1 select-none z-30 overflow-y-auto overflow-x-hidden shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex flex-col space-y-0.5">
        {tools.map((t) => {
          const isActive =
            activeTool === t.id ||
            (t.id === 'marquee-rect' && activeTool === 'marquee-ellipse') ||
            (t.id === 'shape-rect' && activeTool.startsWith('shape-')) ||
            (t.id === 'dodge' && (activeTool === 'burn' || activeTool === 'sponge')) ||
            (t.id === 'blur' && (activeTool === 'sharpen' || activeTool === 'smudge')) ||
            (t.id === 'gradient' && activeTool === 'paint-bucket');

          return (
            <button
              key={t.id}
              onClick={() =>
                setActiveTool(
                  t.id === 'gradient' && activeTool === 'paint-bucket'
                    ? 'paint-bucket'
                    : t.id === 'shape-rect' && activeTool.startsWith('shape-')
                    ? activeTool
                    : t.id === 'dodge' && (activeTool === 'burn' || activeTool === 'sponge')
                    ? activeTool
                    : t.id === 'blur' && (activeTool === 'sharpen' || activeTool === 'smudge')
                    ? activeTool
                    : t.id
                )
              }
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openToolMenuAt(e.clientX + 10, e.clientY - 10, t.id);
              }}
              onPointerDown={(e) => {
                // Only tools with a sub-tool group have anything to show.
                pressedToolRef.current = t.hasSubTools ? t.id : null;
                longPress.onPointerDown(e);
              }}
              onPointerMove={longPress.onPointerMove}
              onPointerUp={longPress.onPointerUp}
              onPointerLeave={longPress.onPointerLeave}
              onPointerCancel={longPress.onPointerCancel}
              onClickCapture={longPress.onClickCapture}
              title={`${t.label} (${t.hotkey}) — ${touchHint ? 'Long-press' : 'Right-click'} for options`}
              className={`w-9 h-9 sm:w-7 sm:h-7 relative flex items-center justify-center rounded-xs transition-colors cursor-pointer touch-manipulation ${
                isActive
                  ? 'bg-pea-hover text-pea-bright border border-pea-border'
                  : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
              }`}
            >
              {t.icon}
              {t.hasSubTools && (
                <div className="absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[3px] border-l-transparent border-b-[3px] border-b-pea-text/60 pointer-events-none" />
              )}
            </button>
          );
        })}
      </div>

      <ColorSwatches />

      {/* Quick Mask Mode Toggle Button (Photoshop & Photopea Standard) */}
      <div className="mt-2 pt-1 border-t border-pea-border/50 flex flex-col items-center">
        <button
          onClick={toggleQuickMask}
          title={quickMaskMode ? 'Standard Mode (Q) — Exit Quick Mask' : 'Edit in Quick Mask Mode (Q)'}
          className={`w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded-xs transition-colors cursor-pointer touch-manipulation ${
            quickMaskMode
              ? 'bg-red-500/20 text-red-400 border border-red-500/40 shadow-xs'
              : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
            <circle cx="12" cy="12" r="5" fill={quickMaskMode ? 'currentColor' : 'none'} />
          </svg>
        </button>
      </div>
    </div>
  );
};
