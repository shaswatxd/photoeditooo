import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { TOOL_INFO } from '../../config/toolInfo';
import {
  Move,
  SquareDashed,
  Lasso,
  Wand2,
  MousePointerClick,
  Crop,
  Pipette,
  Bandage,
  Paintbrush,
  Stamp,
  History,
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
  Sparkles,
  WandSparkles,
} from 'lucide-react';

export interface ToolItem {
  id: ToolType;
  label: string;
  hotkey: string;
  icon: React.ReactNode;
  hasSubTools?: boolean;
  /** 0 select, 1 retouch and paint, 2 draw, 3 navigate. The dock puts a divider between groups. */
  group?: number;
}

const TOOL_GROUP: Partial<Record<ToolType, number>> = {
  move: 0, 'marquee-rect': 0, lasso: 0, 'magic-wand': 0, 'quick-selection': 0, 'object-select': 0, crop: 0,
  eyedropper: 1, healing: 1, patch: 1, brush: 1, 'clone-stamp': 1, eraser: 1, dodge: 1, blur: 1, gradient: 1,
  pen: 2, text: 2, 'shape-rect': 2,
  hand: 3, zoom: 3,
};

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
  return buildToolItems(activeTool, iconSize).map((item) => {
    // Show the sub-tool that is active (e.g. Burn inside the Dodge group) by its own name.
    const shown = isToolItemActive(item.id, activeTool) ? activeTool : item.id;
    return { ...item, label: TOOL_INFO[shown].name, group: TOOL_GROUP[item.id] ?? 0 };
  });
}

/** Labels here are placeholders: getToolItems replaces them with TOOL_INFO names. */
function buildToolItems(activeTool: ToolType, iconSize: number): ToolItem[] {
  return [
    { id: 'move', label: '', hotkey: 'V', icon: <Move size={iconSize} /> },
    { id: 'marquee-rect', label: '', hotkey: 'M', icon: <SquareDashed size={iconSize} />, hasSubTools: true },
    { id: 'lasso', label: '', hotkey: 'L', icon: <Lasso size={iconSize} /> },
    {
      id:
        activeTool === 'quick-selection' || activeTool === 'object-select' ? activeTool : 'magic-wand',
      label: '',
      hotkey: 'W',
      icon: activeTool === 'object-select' ? <MousePointerClick size={iconSize} /> : <Wand2 size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'crop', label: '', hotkey: 'C', icon: <Crop size={iconSize} /> },
    { id: 'eyedropper', label: '', hotkey: 'I', icon: <Pipette size={iconSize} /> },
    {
      id: activeTool === 'patch' ? 'patch' : activeTool === 'remove-object' ? 'remove-object' : 'healing',
      label: '',
      hotkey: 'J',
      icon: activeTool === 'remove-object' ? <Sparkles size={iconSize} /> : <Bandage size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'brush', label: '', hotkey: 'B', icon: <Paintbrush size={iconSize} />, hasSubTools: true },
    {
      id: activeTool === 'history-brush' ? 'history-brush' : 'clone-stamp',
      label: '',
      hotkey: activeTool === 'history-brush' ? 'Y' : 'S',
      icon: activeTool === 'history-brush' ? <History size={iconSize} /> : <Stamp size={iconSize} />,
      hasSubTools: true,
    },
    {
      id: 'eraser',
      label: '',
      hotkey: 'E',
      icon: activeTool === 'magic-eraser' ? <WandSparkles size={iconSize} /> : <Eraser size={iconSize} />,
      hasSubTools: true,
    },
    {
      id: 'dodge',
      label: '',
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
      label: '',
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
      label: '',
      hotkey: 'G',
      icon: activeTool === 'paint-bucket' ? <PaintBucket size={iconSize} /> : <GradientIcon size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'pen', label: '', hotkey: 'P', icon: <PenIcon size={iconSize} /> },
    { id: 'text', label: '', hotkey: 'T', icon: <Type size={iconSize} /> },
    {
      id: 'shape-rect',
      label: '',
      hotkey: 'U',
      icon: activeTool === 'shape-custom' ? <Heart size={iconSize} /> : <Square size={iconSize} />,
      hasSubTools: true,
    },
    { id: 'hand', label: '', hotkey: 'H', icon: <Hand size={iconSize} />, hasSubTools: true },
    { id: 'zoom', label: '', hotkey: 'Z', icon: <ZoomIn size={iconSize} /> },
  ];
}

/** The other tools in each dock group, after the group's first tool. */
const SUB_TOOLS: Partial<Record<ToolType, ToolType[]>> = {
  'marquee-rect': ['marquee-ellipse'],
  'magic-wand': ['quick-selection', 'object-select'],
  healing: ['remove-object', 'patch'],
  'clone-stamp': ['history-brush'],
  eraser: ['magic-eraser'],
  dodge: ['burn', 'sponge'],
  blur: ['sharpen', 'smudge'],
  gradient: ['paint-bucket'],
  'shape-rect': ['shape-ellipse', 'shape-line', 'shape-custom'],
};

/**
 * Every tool as its own item, each group's other tools right after its first.
 * Phones list tools in a sheet with no group menu, so tools like Remove object
 * would otherwise be out of reach there.
 */
export function getAllToolItems(iconSize = 15): ToolItem[] {
  return getToolItems('move', iconSize).flatMap((item) => [
    { ...item, hasSubTools: false },
    ...(SUB_TOOLS[item.id] ?? []).map((sub) => {
      const shown = getToolItems(sub, iconSize).find((i) => i.id === sub || isToolItemActive(i.id, sub));
      return { ...item, icon: shown?.icon ?? item.icon, id: sub, label: TOOL_INFO[sub].name, hasSubTools: false };
    }),
  ]);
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
    (itemId === 'gradient' && activeTool === 'paint-bucket') ||
    (itemId === 'eraser' && activeTool === 'magic-eraser')
  );
}

export function resolveToolSelection(itemId: ToolType, activeTool: ToolType): ToolType {
  if (itemId === 'gradient' && activeTool === 'paint-bucket') return 'paint-bucket';
  if (itemId === 'eraser' && activeTool === 'magic-eraser') return 'magic-eraser';
  if (itemId === 'shape-rect' && activeTool.startsWith('shape-')) return activeTool;
  if (itemId === 'dodge' && (activeTool === 'burn' || activeTool === 'sponge')) return activeTool;
  if (itemId === 'blur' && (activeTool === 'sharpen' || activeTool === 'smudge')) return activeTool;
  return itemId;
}

/** Each tool group's menu: its title and the tools in it, with their shortcut keys. */
const TOOL_MENUS: { title: string; tools: [ToolType, string][] }[] = [
  {
    title: 'Selection tools',
    tools: [['marquee-rect', 'M'], ['marquee-ellipse', 'M'], ['lasso', 'L'], ['magic-wand', 'W'], ['quick-selection', 'W'], ['object-select', 'W']],
  },
  { title: 'Healing tools', tools: [['healing', 'J'], ['remove-object', 'J'], ['patch', 'J']] },
  { title: 'Painting tools', tools: [['brush', 'B'], ['clone-stamp', 'S'], ['history-brush', 'Y'], ['eraser', 'E'], ['magic-eraser', 'E']] },
  { title: 'Lighten and darken', tools: [['dodge', 'O'], ['burn', 'O'], ['sponge', 'O']] },
  { title: 'Blur and sharpen', tools: [['blur', 'R'], ['sharpen', 'R'], ['smudge', 'R']] },
  { title: 'Fill tools', tools: [['gradient', 'G'], ['paint-bucket', 'G']] },
  {
    title: 'Shape tools',
    tools: [['shape-rect', 'U'], ['shape-ellipse', 'U'], ['shape-line', 'U'], ['shape-custom', 'U']],
  },
  { title: 'Navigation tools', tools: [['hand', 'H'], ['zoom', 'Z']] },
];

/** Opens the tool-group menu at a screen position (desktop right-click & touch long-press). */
export function openToolMenuAt(x: number, y: number, toolId: ToolType): void {
  const store = useEditorStore.getState();
  const menu = TOOL_MENUS.find((m) => m.tools.some(([id]) => id === toolId));

  if (!menu) {
    store.setActiveTool(toolId);
    return;
  }

  store.openContextMenu({
    x,
    y,
    title: menu.title,
    items: menu.tools.map(([id, key]) => ({
      label: TOOL_INFO[id].name,
      shortcut: key,
      checked: store.activeTool === id ? true : undefined,
      onClick: () => store.setActiveTool(id),
    })),
  });
}
