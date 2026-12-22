import { describe, expect, it, vi } from 'vitest';
import type { EditorStore } from '../../src/store/editorStoreTypes';
import type { ContextMenuState, TransformState } from '../../src/types/editor';
import {
  hitTestTransformHandle,
  transformCursorClass,
  viewportCursorClass,
} from '../../src/components/viewport/viewportHitTest';
import {
  defaultLayerMenuItems,
  openViewportContextMenu,
  viewNavigationMenuItems,
} from '../../src/components/viewport/viewportContextMenu';
import { createViewportTools, stylusPressure } from '../../src/components/viewport/viewportTools';

const box = (over: Partial<TransformState> = {}): TransformState => ({
  active: true,
  layerId: 'l1',
  originalSnapshot: null,
  x: 100,
  y: 100,
  width: 200,
  height: 100,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  ...over,
});

describe('transform handle hit test', () => {
  it('finds the box handles, the rotate pin and the inside', () => {
    const ts = box();
    expect(hitTestTransformHandle(ts, { x: 100, y: 100 }, 1)).toBe('nw');
    expect(hitTestTransformHandle(ts, { x: 300, y: 200 }, 1)).toBe('se');
    expect(hitTestTransformHandle(ts, { x: 200, y: 100 }, 1)).toBe('n');
    expect(hitTestTransformHandle(ts, { x: 200, y: 76 }, 1)).toBe('rotate');
    expect(hitTestTransformHandle(ts, { x: 180, y: 160 }, 1)).toBe('move');
    expect(hitTestTransformHandle(ts, { x: 600, y: 600 }, 1)).toBeNull();
  });

  it('scales the grab distance with the zoom', () => {
    const ts = box();
    expect(hitTestTransformHandle(ts, { x: 90, y: 100 }, 1)).toBe('nw');
    expect(hitTestTransformHandle(ts, { x: 90, y: 100 }, 4)).toBeNull();
  });

  it('returns nothing when no transform is running', () => {
    expect(hitTestTransformHandle(box({ active: false }), { x: 100, y: 100 }, 1)).toBeNull();
  });

  it('finds perspective corners and the inside of the quad', () => {
    const ts = box({
      mode: 'perspective',
      quad: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
    });
    expect(hitTestTransformHandle(ts, { x: 100, y: 100 }, 1)).toBe('p2');
    expect(hitTestTransformHandle(ts, { x: 50, y: 50 }, 1)).toBe('move');
    expect(hitTestTransformHandle(ts, { x: 150, y: 50 }, 1)).toBeNull();
  });
});

describe('viewport cursor', () => {
  const base = {
    splitActive: false,
    transformActive: false,
    draggedHandle: null,
    hoveredHandle: null,
    spacePressed: false,
    tool: 'brush',
  } as const;

  it('maps transform handles the way the viewport always did', () => {
    expect(transformCursorClass('rotate', false)).toBe('cursor-alias');
    expect(transformCursorClass('ne', false)).toBe('cursor-nesw-resize');
    expect(transformCursorClass('w', false)).toBe('cursor-ew-resize');
    expect(transformCursorClass('w:3', false)).toBe('cursor-grab');
    expect(transformCursorClass('p1', true)).toBe('cursor-grabbing');
    expect(transformCursorClass(null, false)).toBe('cursor-default');
  });

  it('puts the split handle and transforms before the tool cursor', () => {
    expect(viewportCursorClass({ ...base, splitActive: true, transformActive: true })).toBe(
      'cursor-ew-resize'
    );
    expect(viewportCursorClass({ ...base, transformActive: true, hoveredHandle: 'move' })).toBe(
      'cursor-move'
    );
    expect(viewportCursorClass({ ...base, spacePressed: true })).toBe('cursor-grab active:cursor-grabbing');
    expect(viewportCursorClass({ ...base, tool: 'text' })).toBe('cursor-text');
    expect(viewportCursorClass(base)).toBe('cursor-crosshair');
  });
});

function fakeState(over: Partial<Record<string, unknown>> = {}) {
  const opened: ContextMenuState[] = [];
  const layer = { id: 'l1', name: 'Photo', locked: false, visible: true };
  const state = {
    layers: [layer],
    activeLayerId: 'l1',
    selectedLayerIds: ['l1'],
    savedSelections: [],
    activeTool: 'brush',
    transformState: { active: false },
    selectionMask: { hasSelection: () => false },
    openContextMenu: (menu: ContextMenuState) => opened.push(menu),
    ...over,
  } as unknown as EditorStore;
  return { state, opened };
}

describe('viewport context menu', () => {
  const at = { x: 10, y: 20 };
  const doc = { x: 0, y: 0 };

  it('opens the brush picker for painting tools', () => {
    const { state, opened } = fakeState();
    openViewportContextMenu(state, at, doc, vi.fn());
    expect(opened[0]).toMatchObject({ x: 10, y: 20, isBrushPicker: true, items: [] });
  });

  it('opens the transform menu first while a transform runs', () => {
    const { state, opened } = fakeState({ transformState: { active: true }, activeTool: 'move' });
    openViewportContextMenu(state, at, doc, vi.fn());
    expect(opened[0].items[0].label).toBe('Apply transform');
  });

  it('opens the selection menu with a selection tool', () => {
    const { state, opened } = fakeState({ activeTool: 'lasso' });
    openViewportContextMenu(state, at, doc, vi.fn());
    const labels = opened[0].items.map((i) => i.label);
    expect(labels).toContain('Deselect');
    expect(opened[0].items.find((i) => i.label === 'Deselect')?.disabled).toBe(true);
  });

  it('opens view navigation for the hand tool', () => {
    const { state, opened } = fakeState({ activeTool: 'hand' });
    openViewportContextMenu(state, at, doc, vi.fn());
    expect(opened[0].title).toBe('View navigation');
    expect(opened[0].items.map((i) => i.label)).toEqual(viewNavigationMenuItems().map((i) => i.label));
    expect(opened[0].items.map((i) => i.label)).toContain('Fit to window');
  });

  it('opens the layer menu for other tools, titled with the layer', () => {
    const { state, opened } = fakeState({ activeTool: 'eyedropper' });
    openViewportContextMenu(state, at, doc, vi.fn());
    expect(opened[0].title).toBe('Layer: Photo');
    const del = defaultLayerMenuItems(state, state.layers[0]).find((i) => i.label === 'Delete layer');
    expect(del?.disabled).toBe(true);
  });
});

describe('viewport tools', () => {
  it('makes a separate set of tools each time', () => {
    const a = createViewportTools();
    const b = createViewportTools();
    expect(Object.keys(a)).toHaveLength(18);
    expect(a.brush).not.toBe(b.brush);
  });

  it('reads pressure only from a pen', () => {
    const ev = (pointerType: string, pressure: number) =>
      ({ pointerType, pressure }) as unknown as React.PointerEvent;
    expect(stylusPressure(ev('mouse', 0.5))).toBeUndefined();
    expect(stylusPressure(ev('pen', 0.4))).toBe(0.4);
    expect(stylusPressure(ev('pen', 0))).toBeUndefined();
  });
});
