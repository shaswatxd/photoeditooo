import { useEditorStore } from '../../store/useEditorStore';
import type { EditorStore } from '../../store/editorStoreTypes';
import type { ContextMenuItem, Point } from '../../types/editor';
import type { Layer } from '../../core/Layer';
import { fitView, zoomViewBy, zoomViewTo } from './viewAnimation';

/**
 * Right-click menus for the canvas. Each builder returns the items for one
 * situation, and openViewportContextMenu picks the one that fits the current
 * tool and state, in the same order the viewport always used.
 */

type ShowToast = (message: string) => void;
type ActiveLayer = Layer | undefined;

/** Menu while a free transform is running. */
export function transformMenuItems(state: EditorStore, showToast: ShowToast): ContextMenuItem[] {
  return [
    {
      label: 'Apply transform',
      shortcut: 'Enter',
      onClick: () => {
        state.commitTransform();
        showToast('Transform applied');
      },
    },
    {
      label: 'Cancel transform',
      shortcut: 'Esc',
      onClick: () => {
        state.cancelTransform();
        showToast('Transform canceled');
      },
    },
    { divider: true },
    {
      label: 'Rotate 180°',
      onClick: () => {
        state.updateTransform({
          rotation: (state.transformState.rotation || 0) + Math.PI,
        });
      },
    },
    {
      label: 'Rotate 90° clockwise',
      onClick: () => {
        state.updateTransform({
          rotation: (state.transformState.rotation || 0) + Math.PI / 2,
        });
      },
    },
    {
      label: 'Rotate 90° counterclockwise',
      onClick: () => {
        state.updateTransform({
          rotation: (state.transformState.rotation || 0) - Math.PI / 2,
        });
      },
    },
    { divider: true },
    {
      label: 'Flip horizontal',
      onClick: () => {
        state.updateTransform({
          scaleX: -(state.transformState.scaleX || 1),
        });
      },
    },
    {
      label: 'Flip vertical',
      onClick: () => {
        state.updateTransform({
          scaleY: -(state.transformState.scaleY || 1),
        });
      },
    },
  ];
}

/** Menu while a selection exists or a selection tool is active. */
export function selectionMenuItems(
  state: EditorStore,
  activeLayer: ActiveLayer,
  showToast: ShowToast
): ContextMenuItem[] {
  const hasSel = state.selectionMask.hasSelection();
  return [
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      disabled: !hasSel,
      onClick: () => state.deselect(),
    },
    {
      label: 'Inverse',
      shortcut: 'Ctrl+Shift+I',
      disabled: !hasSel,
      onClick: () => {
        state.selectionMask.invert(state.document.width, state.document.height);
        useEditorStore.setState({ selectionMask: state.selectionMask, isDirty: true });
        state.pushHistory('Inverse selection');
      },
    },
    {
      label: 'Feather...',
      shortcut: 'Shift+F6',
      disabled: !hasSel,
      onClick: () => {
        state.openPromptModal({
          title: 'Feather selection',
          label: 'Feather radius in pixels (1 - 50):',
          defaultValue: '5',
          confirmText: 'Feather',
          onConfirm: (val) => {
            const px = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
            const cur = useEditorStore.getState();
            cur.selectionMask.feather(px, cur.document.width, cur.document.height);
            useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
            cur.pushHistory(`Feather selection (${px}px)`);
          },
        });
      },
    },
    {
      label: 'Expand or contract…',
      disabled: !hasSel,
      onClick: () => {
        state.openPromptModal({
          title: 'Expand or contract selection',
          label: 'Enter pixels (e.g. 5 to Expand, -5 to Contract):',
          defaultValue: '5',
          confirmText: 'Apply',
          onConfirm: (val) => {
            const px = parseInt(val, 10);
            if (isNaN(px) || px === 0) return;
            const cur = useEditorStore.getState();
            if (px > 0) {
              const clamped = Math.min(100, px);
              cur.selectionMask.expand(clamped, cur.document.width, cur.document.height);
              cur.pushHistory(`Expand selection (${clamped}px)`);
            } else {
              const clamped = Math.min(100, Math.abs(px));
              cur.selectionMask.contract(clamped, cur.document.width, cur.document.height);
              cur.pushHistory(`Contract selection (${clamped}px)`);
            }
            useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
          },
        });
      },
    },
    {
      label: 'Modify',
      disabled: !hasSel,
      submenu: [
        {
          label: 'Border...',
          onClick: () => {
            state.openPromptModal({
              title: 'Border selection',
              label: 'Border width in pixels (1 - 50):',
              defaultValue: '4',
              confirmText: 'Apply',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 4));
                const cur = useEditorStore.getState();
                cur.selectionMask.border(px, cur.document.width, cur.document.height);
                useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
                cur.pushHistory(`Border selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Smooth...',
          onClick: () => {
            state.openPromptModal({
              title: 'Smooth selection',
              label: 'Sample radius in pixels (1 - 5):',
              defaultValue: '2',
              confirmText: 'Smooth',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(5, parseInt(val, 10) || 2));
                const cur = useEditorStore.getState();
                cur.selectionMask.smooth(px, cur.document.width, cur.document.height);
                useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
                cur.pushHistory(`Smooth selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Expand...',
          onClick: () => {
            state.openPromptModal({
              title: 'Expand selection',
              label: 'Expand by (pixels):',
              defaultValue: '5',
              confirmText: 'Expand',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                const cur = useEditorStore.getState();
                cur.selectionMask.expand(px, cur.document.width, cur.document.height);
                useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
                cur.pushHistory(`Expand selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Contract...',
          onClick: () => {
            state.openPromptModal({
              title: 'Contract selection',
              label: 'Contract by (pixels):',
              defaultValue: '5',
              confirmText: 'Contract',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                const cur = useEditorStore.getState();
                cur.selectionMask.contract(px, cur.document.width, cur.document.height);
                useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
                cur.pushHistory(`Contract selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Feather...',
          shortcut: 'Shift+F6',
          onClick: () => {
            state.openPromptModal({
              title: 'Feather selection',
              label: 'Feather radius in pixels (1 - 50):',
              defaultValue: '5',
              confirmText: 'Feather',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
                const cur = useEditorStore.getState();
                cur.selectionMask.feather(px, cur.document.width, cur.document.height);
                useEditorStore.setState({ selectionMask: cur.selectionMask, isDirty: true });
                cur.pushHistory(`Feather selection (${px}px)`);
              },
            });
          },
        },
      ],
    },
    {
      label: 'Refine edges…',
      disabled: !hasSel,
      onClick: () => {
        // Real refine pass instead of a placeholder: smooth the outline,
        // then feather it so the edge is usable on a composite.
        state.selectionMask.smooth(2, state.document.width, state.document.height);
        state.selectionMask.feather(2, state.document.width, state.document.height);
        useEditorStore.setState({ selectionMask: state.selectionMask });
        state.pushHistory('Refine edge (smooth 2px + feather 2px)');
        showToast('Refined selection edges (smooth 2px, feather 2px)');
      },
    },
    { divider: true },
    {
      label: 'Save selection',
      disabled: !hasSel,
      onClick: () => {
        const saved = state.saveSelection();
        if (saved) {
          const count = useEditorStore.getState().savedSelections.length;
          showToast(`Selection saved as channel #${count}`);
        } else {
          showToast('Nothing to save: make a selection first');
        }
      },
    },
    ...state.savedSelections.map((selection) => ({
      label: `Load Selection: ${selection.name}`,
      onClick: () => {
        const loaded = state.loadSelection(selection.id);
        showToast(
          loaded
            ? `Loaded selection "${selection.name}"`
            : 'That selection belongs to a different document size'
        );
      },
    })),
    ...(state.savedSelections.length > 0
      ? [
          {
            label: 'Delete saved selection',
            submenu: state.savedSelections.map((selection) => ({
              label: selection.name,
              onClick: () => {
                state.deleteSavedSelection(selection.id);
                showToast(`Deleted saved selection "${selection.name}"`);
              },
            })),
          },
        ]
      : []),
    {
      label: 'Turn selection into a path',
      disabled: !hasSel,
      onClick: () => {
        state.makeWorkPathFromSelection();
        showToast('Work Path created from selection (opened in Paths panel)');
      },
    },
    { divider: true },
    {
      label: 'New layer from copied selection',
      shortcut: 'Ctrl+J',
      disabled: !activeLayer,
      onClick: () => {
        state.layerViaCopy();
        showToast('Layer created via copy (Selection deselected)');
      },
    },
    {
      label: 'New layer from cut selection',
      shortcut: 'Ctrl+Shift+J',
      disabled: !activeLayer || activeLayer.locked || !hasSel,
      onClick: () => {
        state.layerViaCut();
        showToast('Layer created via cut (Selection deselected)');
      },
    },
    {
      label: 'New layer',
      onClick: () => {
        const layer = state.addLayer();
        showToast(`New Layer added: ${layer.name}`);
      },
    },
    { divider: true },
    {
      label: 'Free transform',
      shortcut: 'Ctrl+T',
      disabled: !activeLayer,
      onClick: () => activeLayer && state.startTransform(),
    },
    {
      label: 'Transform selection',
      disabled: !hasSel,
      onClick: () => {
        state.startTransformSelection();
      },
    },
    { divider: true },
    {
      label: 'Fill...',
      disabled: !activeLayer || activeLayer.locked,
      onClick: () => {
        state.openPromptModal({
          title: 'Fill selection',
          label: 'Enter Hex color (#rrggbb) or "white" / "black":',
          defaultValue: state.foregroundColor,
          confirmText: 'Fill',
          onConfirm: (color) => {
            state.fillSelection(color || state.foregroundColor);
          },
        });
      },
    },
    {
      label: 'Stroke...',
      disabled: !activeLayer || activeLayer.locked || !hasSel,
      onClick: () => {
        state.openPromptModal({
          title: 'Stroke selection',
          label: 'Stroke width in pixels (1 - 50):',
          defaultValue: '3',
          confirmText: 'Stroke',
          onConfirm: (val) => {
            const px = Math.max(1, Math.min(50, parseInt(val, 10) || 3));
            state.strokeSelection(state.foregroundColor, px);
          },
        });
      },
    },
  ];
}

/** Move tool menu: the layers under the pointer, then layer actions. */
export function moveToolMenuItems(
  state: EditorStore,
  activeLayer: ActiveLayer,
  docPos: Point
): ContextMenuItem[] {
  const hitLayers = state.layers.filter((layer) => {
    if (!layer.visible) return false;
    const lx = docPos.x - layer.x;
    const ly = docPos.y - layer.y;
    if (lx >= 0 && lx < layer.width && ly >= 0 && ly < layer.height) {
      try {
        const pixel = layer.ctx.getImageData(Math.floor(lx), Math.floor(ly), 1, 1).data;
        return pixel[3] > 0;
      } catch {
        return true;
      }
    }
    return false;
  });

  const menuItems: ContextMenuItem[] = [];

  if (hitLayers.length > 0) {
    menuItems.push({ header: true, label: 'Select layer' });
    hitLayers.forEach((l) => {
      menuItems.push({
        label: l.name,
        checked: l.id === state.activeLayerId,
        onClick: () => state.selectLayer(l.id),
      });
    });
    menuItems.push({ divider: true });
  }

  const isMultiSelected = state.selectedLayerIds.length > 1;
  menuItems.push(
    {
      label: isMultiSelected ? `Duplicate ${state.selectedLayerIds.length} Layers` : 'Duplicate layer',
      shortcut: 'Ctrl+J',
      disabled: !activeLayer,
      onClick: () => {
        if (isMultiSelected) state.duplicateSelectedLayers();
        else if (activeLayer) state.duplicateLayer(activeLayer.id);
      },
    },
    {
      label: isMultiSelected ? `Delete ${state.selectedLayerIds.length} Layers` : 'Delete layer',
      shortcut: 'Del',
      disabled: state.layers.length <= 1,
      onClick: () => {
        if (isMultiSelected) state.deleteSelectedLayers();
        else if (activeLayer) state.deleteLayer(activeLayer.id);
      },
    },
    { divider: true },
    {
      label: isMultiSelected ? `Merge Selected (${state.selectedLayerIds.length})` : 'Merge down',
      shortcut: 'Ctrl+E',
      disabled: isMultiSelected
        ? state.selectedLayerIds.length < 2
        : state.layers.findIndex((l) => l.id === state.activeLayerId) <= 0,
      onClick: () => {
        if (isMultiSelected) state.mergeSelectedLayers();
        else if (activeLayer) state.mergeDown(activeLayer.id);
      },
    },
    {
      label: activeLayer?.locked ? 'Unlock layer' : 'Lock layer',
      disabled: !activeLayer,
      onClick: () => activeLayer && state.setLayerLocked(activeLayer.id, !activeLayer.locked),
    },
    { divider: true },
    {
      label: 'Clear layer content',
      disabled: !activeLayer || activeLayer.locked,
      onClick: () => {
        if (activeLayer && !activeLayer.locked) {
          activeLayer.clear();
          useEditorStore.setState({ layers: [...state.layers] });
          state.pushHistory('Clear layer');
        }
      },
    }
  );

  return menuItems;
}

/** Hand and zoom tool menu. */
export function viewNavigationMenuItems(): ContextMenuItem[] {
  return [
    {
      label: 'Fit to 100%',
      shortcut: 'Ctrl+1',
      onClick: () => zoomViewTo(1),
    },
    {
      label: 'Fit to window',
      shortcut: 'Ctrl+0',
      onClick: () => fitView(),
    },
    { divider: true },
    {
      label: 'Zoom in',
      shortcut: 'Ctrl++',
      onClick: () => zoomViewBy(1.25),
    },
    {
      label: 'Zoom out',
      shortcut: 'Ctrl+-',
      onClick: () => zoomViewBy(1 / 1.25),
    },
  ];
}

/** Menu for every other tool. */
export function defaultLayerMenuItems(state: EditorStore, activeLayer: ActiveLayer): ContextMenuItem[] {
  return [
    {
      label: 'Duplicate layer',
      shortcut: 'Ctrl+J',
      disabled: !activeLayer,
      onClick: () => activeLayer && state.duplicateLayer(activeLayer.id),
    },
    {
      label: 'Delete layer',
      shortcut: 'Del',
      disabled: state.layers.length <= 1,
      onClick: () => activeLayer && state.deleteLayer(activeLayer.id),
    },
    { divider: true },
    {
      label: 'Merge down',
      shortcut: 'Ctrl+E',
      disabled: state.layers.findIndex((l) => l.id === state.activeLayerId) <= 0,
      onClick: () => activeLayer && state.mergeDown(activeLayer.id),
    },
    {
      label: activeLayer?.locked ? 'Unlock layer' : 'Lock layer',
      disabled: !activeLayer,
      onClick: () => activeLayer && state.setLayerLocked(activeLayer.id, !activeLayer.locked),
    },
    { divider: true },
    {
      label: 'Clear layer content',
      disabled: !activeLayer || activeLayer.locked,
      onClick: () => {
        if (activeLayer && !activeLayer.locked) {
          activeLayer.clear();
          useEditorStore.setState({ layers: [...state.layers] });
          state.pushHistory('Clear layer');
        }
      },
    },
  ];
}

/** Opens the right-click menu that fits the current tool and state. */
export function openViewportContextMenu(
  state: EditorStore,
  position: { x: number; y: number },
  docPos: Point,
  showToast: ShowToast
): void {
  const { x, y } = position;
  const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
  const layerTitle = activeLayer ? `Layer: ${activeLayer.name}` : 'Canvas';

  if (state.transformState.active) {
    state.openContextMenu({ x, y, items: transformMenuItems(state, showToast) });
    return;
  }

  if (
    state.selectionMask.hasSelection() ||
    state.activeTool === 'marquee-rect' ||
    state.activeTool === 'marquee-ellipse' ||
    state.activeTool === 'lasso'
  ) {
    state.openContextMenu({ x, y, items: selectionMenuItems(state, activeLayer, showToast) });
    return;
  }

  if (state.activeTool === 'brush' || state.activeTool === 'eraser' || state.activeTool === 'clone-stamp' || state.activeTool === 'history-brush') {
    state.openContextMenu({ x, y, isBrushPicker: true, items: [] });
    return;
  }

  if (state.activeTool === 'move') {
    state.openContextMenu({ x, y, title: layerTitle, items: moveToolMenuItems(state, activeLayer, docPos) });
    return;
  }

  if (state.activeTool === 'hand' || state.activeTool === 'zoom') {
    state.openContextMenu({ x, y, title: 'View navigation', items: viewNavigationMenuItems() });
    return;
  }

  state.openContextMenu({ x, y, title: layerTitle, items: defaultLayerMenuItems(state, activeLayer) });
}
