import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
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
  Triangle,
  PaintBucket,
  PenTool as PenIcon,
  Type,
  Square,
  Heart,
  Hand,
  ZoomIn,
  CircleDot,
} from 'lucide-react';

export interface ToolItem {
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

export function getToolItems(activeTool: ToolType, iconSize = 15): ToolItem[] {
  return [
    { id: 'move', label: 'Move Tool', hotkey: 'V', icon: <Move size={iconSize} /> },
    { id: 'marquee-rect', label: 'Marquee Selection', hotkey: 'M', icon: <SquareDashed size={iconSize} />, hasSubTools: true },
    { id: 'lasso', label: 'Lasso Selection', hotkey: 'L', icon: <Lasso size={iconSize} /> },
    {
      id: activeTool === 'quick-selection' ? 'quick-selection' : 'magic-wand',
      label: activeTool === 'quick-selection' ? 'Quick Selection Tool' : 'Magic Wand Tool',
      hotkey: 'W',
      icon: <Wand2 size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'crop', label: 'Crop Tool', hotkey: 'C', icon: <Crop size={iconSize} /> },
    { id: 'eyedropper', label: 'Eyedropper', hotkey: 'I', icon: <Pipette size={iconSize} /> },
    {
      id: activeTool === 'patch' ? 'patch' : 'healing',
      label: activeTool === 'patch' ? 'Patch Tool' : 'Spot Healing Brush',
      hotkey: 'J',
      icon: <Bandage size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'brush', label: 'Brush Tool', hotkey: 'B', icon: <Paintbrush size={iconSize} />, hasSubTools: true },
    { id: 'clone-stamp', label: 'Clone Stamp', hotkey: 'S', icon: <Stamp size={iconSize} /> },
    { id: 'eraser', label: 'Eraser Tool', hotkey: 'E', icon: <Eraser size={iconSize} /> },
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
          <Flame size={iconSize} />
        ) : activeTool === 'sponge' ? (
          <CircleDot size={iconSize} />
        ) : (
          <Sun size={iconSize} />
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
          <Triangle size={iconSize} />
        ) : activeTool === 'smudge' ? (
          <Hand size={iconSize} />
        ) : (
          <Droplets size={iconSize} />
        ),
      hasSubTools: true,
    },
    {
      id: 'gradient',
      label: activeTool === 'paint-bucket' ? 'Paint Bucket Tool' : 'Gradient Tool',
      hotkey: 'G',
      icon: activeTool === 'paint-bucket' ? <PaintBucket size={iconSize} /> : <GradientIcon size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'pen', label: 'Pen Tool', hotkey: 'P', icon: <PenIcon size={iconSize} /> },
    { id: 'text', label: 'Type Tool', hotkey: 'T', icon: <Type size={iconSize} /> },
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
      icon: activeTool === 'shape-custom' ? <Heart size={iconSize} /> : <Square size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'hand', label: 'Hand Tool', hotkey: 'H', icon: <Hand size={iconSize} />, hasSubTools: true },
    { id: 'zoom', label: 'Zoom Tool', hotkey: 'Z', icon: <ZoomIn size={iconSize} /> },
  ];
}

export function useToolItems(iconSize = 15): ToolItem[] {
  const activeTool = useEditorStore((state) => state.activeTool);
  return getToolItems(activeTool, iconSize);
}

export function isToolItemActive(itemId: ToolType, activeTool: ToolType): boolean {
  return (
    activeTool === itemId ||
    (itemId === 'marquee-rect' && activeTool === 'marquee-ellipse') ||
    (itemId === 'shape-rect' && activeTool.startsWith('shape-')) ||
    (itemId === 'dodge' && (activeTool === 'burn' || activeTool === 'sponge')) ||
    (itemId === 'blur' && (activeTool === 'sharpen' || activeTool === 'smudge')) ||
    (itemId === 'gradient' && activeTool === 'paint-bucket')
  );
}

export function resolveToolSelection(itemId: ToolType, activeTool: ToolType): ToolType {
  if (itemId === 'gradient' && activeTool === 'paint-bucket') return 'paint-bucket';
  if (itemId === 'shape-rect' && activeTool.startsWith('shape-')) return activeTool;
  if (itemId === 'dodge' && (activeTool === 'burn' || activeTool === 'sponge')) return activeTool;
  if (itemId === 'blur' && (activeTool === 'sharpen' || activeTool === 'smudge')) return activeTool;
  return itemId;
}

/** Opens the tool-group menu at a screen position (desktop right-click & touch long-press). */
export function openToolMenuAt(x: number, y: number, toolId: ToolType): void {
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

  if (toolId === 'marquee-rect' || toolId === 'marquee-ellipse' || toolId === 'lasso' || toolId === 'magic-wand' || toolId === 'quick-selection') {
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
}
