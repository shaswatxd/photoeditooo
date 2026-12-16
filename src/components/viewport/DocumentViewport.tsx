import React, { useState, useRef, useEffect, useCallback } from 'react';
import { getBrushTip } from '../../utils/brushTip';
import { useEditorStore } from '../../store/useEditorStore';
import { DocumentTabs } from './DocumentTabs';
import { Rulers } from './Rulers';
import { CanvasRenderer } from './CanvasRenderer';
import { OverlayCanvas } from './OverlayCanvas';
import { InlineTextEditor } from './InlineTextEditor';
import { Point, Rect, ContextMenuItem, SelectionMode } from '../../types/editor';
import { BrushTool } from '../../core/tools/BrushTool';
import { EraserTool } from '../../core/tools/EraserTool';
import { PaintBucketTool } from '../../core/tools/PaintBucketTool';
import { EyedropperTool } from '../../core/tools/EyedropperTool';
import { ShapeTool, ShapeType } from '../../core/tools/ShapeTool';
import { TextTool } from '../../core/tools/TextTool';
import { TransformTool } from '../../core/tools/TransformTool';
import { CropTool } from '../../core/tools/CropTool';
import { CloneStampTool } from '../../core/tools/CloneStampTool';
import { MagicWandTool } from '../../core/tools/MagicWandTool';
import { runWithProgress } from '../../store/useProgressStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { retryRemovalWithAiNotified } from '../toolbar/aiRemoval';
import { canRunAiInpaint } from '../../core/ai/AiInpaint';
import { magicErase } from '../../core/tools/magicErase';
import { HealingBrushTool } from '../../core/tools/HealingBrushTool';
import { isConvexQuad, type Quad } from '../../core/transform/perspective';
import { warpGridBounds } from '../../core/transform/warpGrid';
import { PatchTool } from '../../core/tools/PatchTool';
import { DodgeBurnTool } from '../../core/tools/DodgeBurnTool';
import { GradientTool } from '../../core/tools/GradientTool';
import { BlurSharpenTool } from '../../core/tools/BlurSharpenTool';
import { PenTool } from '../../core/tools/PenTool';
import { QuickSelectionTool } from '../../core/tools/QuickSelectionTool';
import { SelectionMask } from '../../core/SelectionMask';
import { WelcomeScreen } from '../welcome/WelcomeScreen';
import { createCanvas } from '../../utils/canvasHelper';
import { TouchTapGesture, computePinchViewport } from '../../core/tools/TouchTapGesture';
import { fitView, followPreviewSheet, registerViewport, stopViewAnimation, targetViewZoom, wheelZoomFactor, zoomViewAt, zoomViewBy, zoomViewTo } from './viewAnimation';

interface DocumentViewportProps {
  onOpenFile?: () => void;
  onFileSelect?: (file: File) => void;
  onOpenUrl?: (url: string) => void;
}

/**
 * Stylus pressure for brush dynamics. Only `pointerType === 'pen'` supplies
 * real pen pressure; a mouse reports 0.5 and finger touch often reports low
 * contact values or synthetic 0.5, which would thin and fade normal finger
 * strokes. With no pen pressure the brush paints at full size and opacity.
 */
function stylusPressure(event: React.PointerEvent): number | undefined {
  if (event.pointerType !== 'pen') return undefined;
  const pressure = (event as React.PointerEvent & { pressure?: number }).pressure;
  if (typeof pressure !== 'number' || !Number.isFinite(pressure) || pressure <= 0) {
    return undefined;
  }
  return Math.min(1, pressure);
}

export const DocumentViewport: React.FC<DocumentViewportProps> = ({ onOpenFile, onFileSelect, onOpenUrl }) => {
  const store = useEditorStore();
  const containerRef = useRef<HTMLDivElement>(null);

  const [cursorPos, setCursorPos] = useState<Point | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<Point>({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // In-progress interactive tool states
  const [dragSelectionRect, setDragSelectionRect] = useState<Rect | null>(null);
  const [lassoPoints, setLassoPoints] = useState<Point[]>([]);
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  const [startPoint, setStartPoint] = useState<Point | null>(null);
  const [isToolActive, setIsToolActive] = useState(false);
  const [gradientLine, setGradientLine] = useState<{ start: Point; end: Point } | null>(null);
  const [inlineTextLayerId, setInlineTextLayerId] = useState<string | null>(null);

  // Multi-touch gestures for mobile / tablet pinch-to-zoom & two-finger pan
  const activeTouchPointersRef = useRef<Map<number, Point>>(new Map());
  const touchStartDistRef = useRef<number | null>(null);
  const touchStartZoomRef = useRef<number>(1);
  const touchStartCenterRef = useRef<Point>({ x: 0, y: 0 });
  const touchStartPanRef = useRef<Point>({ x: 0, y: 0 });
  const pinchBlockedSingleTouchRef = useRef<boolean>(false);
  const activeStrokePointerIdRef = useRef<number | null>(null);
  // Two-finger tap = undo, three-finger tap = redo.
  const touchTapRef = useRef(new TouchTapGesture());

  const anchorPinchFromActiveTouches = (zoomOverride?: number, panOverride?: Point) => {
    if (activeTouchPointersRef.current.size < 2) {
      touchStartDistRef.current = null;
      return;
    }
    const points = Array.from(activeTouchPointersRef.current.values());
    const p1 = points[0];
    const p2 = points[1];
    touchStartDistRef.current = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const currentState = useEditorStore.getState();
    touchStartZoomRef.current = zoomOverride ?? currentState.zoom;
    touchStartCenterRef.current = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    touchStartPanRef.current = panOverride ? { ...panOverride } : { ...currentState.pan };
  };

  // Tool instances
  const toolsRef = useRef({
    brush: new BrushTool(),
    eraser: new EraserTool(),
    bucket: new PaintBucketTool(),
    gradient: new GradientTool(),
    eyedropper: new EyedropperTool(),
    shape: new ShapeTool(),
    text: new TextTool(),
    transform: new TransformTool(),
    crop: new CropTool(),
    clone: new CloneStampTool(),
    patch: new PatchTool(),
    magicWand: new MagicWandTool(),
    healing: new HealingBrushTool(),
    dodgeBurn: new DodgeBurnTool(),
    blurSharpen: new BlurSharpenTool(),
    pen: new PenTool(),
    quickSelection: new QuickSelectionTool(),
  });

  const preStrokeSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const preStrokeTargetRef = useRef<'layer' | 'mask'>('layer');

  /**
   * Rolls the active layer back to its pre-stroke pixels. Used when a stroke is
   * cancelled, and when a second finger lands mid-stroke: the first finger's
   * dab was never meant as paint and would otherwise stay on the layer without
   * a history entry.
   */
  const discardInProgressStroke = () => {
    const { layers, activeLayerId } = useEditorStore.getState();
    const currentActiveLayer = layers.find((l) => l.id === activeLayerId);
    if (preStrokeSnapshotRef.current && currentActiveLayer) {
      const restoreCtx =
        preStrokeTargetRef.current === 'mask' ? currentActiveLayer.maskCtx : currentActiveLayer.ctx;
      if (restoreCtx) {
        restoreCtx.clearRect(0, 0, currentActiveLayer.width, currentActiveLayer.height);
        restoreCtx.drawImage(preStrokeSnapshotRef.current, 0, 0);
      }
      currentActiveLayer.clearDirtyRegion();
      try {
        preStrokeSnapshotRef.current.width = 0;
        preStrokeSnapshotRef.current.height = 0;
      } catch {}
      preStrokeSnapshotRef.current = null;
      useEditorStore.setState({ layers: [...layers] });
    }
  };

  /**
   * Commits a painting step. The pre-stroke snapshot travels with the call so
   * history can store the stroke's bounding box instead of a full layer copy.
   */
  const pushPaintHistory = (label: string) => {
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    useEditorStore.getState().pushHistory(label, {
      beforeCanvas: preStrokeSnapshotRef.current,
      beforeTarget: preStrokeTargetRef.current,
    });
  };

  // Zoom controls elsewhere (menus, keys, status bar) zoom around this view's middle.
  // The view only exists once a photo is open, so register it again then.
  useEffect(() => {
    registerViewport(containerRef.current);
    return () => registerViewport(null);
  }, [store.hasDocument, store.isWelcomeScreen]);

  // Phones: move the photo above a live-preview sheet while it is open.
  const modalOpen = useEditorStore((state) => state.modalOpen);
  useEffect(() => {
    followPreviewSheet(modalOpen);
  }, [modalOpen]);

  // Auto-fit document on screen when document changes or loads
  const lastFittedDocIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!store.hasDocument || !containerRef.current) return;
    if (lastFittedDocIdRef.current === store.document.id) return;

    const timer = setTimeout(() => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 50 && rect.height > 50) {
          useEditorStore.getState().fitToScreen(rect.width, rect.height);
          lastFittedDocIdRef.current = useEditorStore.getState().document.id;
        }
      }
    }, 40);

    return () => clearTimeout(timer);
  }, [store.document.id, store.hasDocument]);

  // Free Transform / Perspective / Warp interactive drag state
  type TransformHandle =
    | 'nw'
    | 'n'
    | 'ne'
    | 'e'
    | 'se'
    | 's'
    | 'sw'
    | 'w'
    | 'rotate'
    | 'move'
    | 'p0'
    | 'p1'
    | 'p2'
    | 'p3'
    | `w:${number}`
    | null;
  const [transformHandle, setTransformHandle] = useState<TransformHandle>(null);
  const [hoveredHandle, setHoveredHandle] = useState<TransformHandle>(null);
  const [transformDragStart, setTransformDragStart] = useState<{
    startPos: Point;
    startTransform: typeof store.transformState;
  } | null>(null);

  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [splitHover, setSplitHover] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  // Track space key for panning and Enter key for crop
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        setIsSpacePressed(true);
      }
      if (e.key === 'Enter' && useEditorStore.getState().activeTool === 'crop') {
        const state = useEditorStore.getState();
        const r = state.cropRect || { x: 0, y: 0, width: state.document.width, height: state.document.height };
        state.executeCrop(r);
      }
      if (e.key === 'Enter' && useEditorStore.getState().activeTool === 'lasso') {
        setLassoPoints((pts) => {
          if (pts.length >= 3) {
            const state = useEditorStore.getState();
            const draft = new SelectionMask();
            draft.setLasso(pts);
            state.selectionMask.combine(
              draft,
              state.toolOptions.selectionMode ?? 'new',
              state.document.width,
              state.document.height
            );
            state.commitSelection('Polygonal lasso');
          }
          return [];
        });
      }
      if (e.key === 'Escape' && useEditorStore.getState().activeTool === 'lasso') {
        setLassoPoints([]);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Initialize crop rect to document bounds if crop tool is active
  useEffect(() => {
    if (store.activeTool === 'crop') {
      const initialCrop = { x: 0, y: 0, width: store.document.width, height: store.document.height };
      setCropRect(initialCrop);
      useEditorStore.getState().setCropRect(initialCrop);
    } else {
      setCropRect(null);
    }
  }, [store.activeTool, store.document.width, store.document.height]);

  // Center document on initial load
  useEffect(() => {
    if (containerRef.current) {
      const state = useEditorStore.getState();
      const rect = containerRef.current.getBoundingClientRect();
      const cx = (rect.width - state.document.width * state.zoom) / 2;
      const cy = (rect.height - state.document.height * state.zoom) / 2;
      state.setPan({ x: Math.max(20, Math.round(cx)), y: Math.max(20, Math.round(cy)) });
    }
  }, []);

  // Convert client (screen) coordinates to document space
  const screenToDoc = useCallback(
    (clientX: number, clientY: number): Point => {
      if (!containerRef.current) return { x: 0, y: 0 };
      const bounds = containerRef.current.getBoundingClientRect();
      const screenX = clientX - bounds.left;
      const screenY = clientY - bounds.top;

      return {
        x: (screenX - store.pan.x) / store.zoom,
        y: (screenY - store.pan.y) / store.zoom,
      };
    },
    [store.pan, store.zoom]
  );

  // Free Transform / Perspective / Warp Handle Hit Testing
  const getTransformHitHandle = useCallback(
    (docPos: Point): TransformHandle => {
      const ts = store.transformState;
      if (!ts.active) return null;

      const tol = 14 / store.zoom;

      if (ts.mode === 'perspective' && ts.quad) {
        for (let i = 0; i < 4; i++) {
          if (Math.hypot(docPos.x - ts.quad[i].x, docPos.y - ts.quad[i].y) <= tol) {
            return `p${i}` as 'p0' | 'p1' | 'p2' | 'p3';
          }
        }
        // Point-in-convex-quad test for dragging whole perspective quad
        let sign = 0;
        let inside = true;
        for (let i = 0; i < 4; i++) {
          const a = ts.quad[i];
          const b = ts.quad[(i + 1) % 4];
          const cross = (b.x - a.x) * (docPos.y - a.y) - (b.y - a.y) * (docPos.x - a.x);
          if (Math.abs(cross) > 1e-6) {
            if (sign === 0) sign = Math.sign(cross);
            else if (Math.sign(cross) !== sign) {
              inside = false;
              break;
            }
          }
        }
        return inside ? 'move' : null;
      }

      if (ts.mode === 'warp' && ts.warpGrid) {
        let bestIdx = -1;
        let bestDist = tol;
        for (let i = 0; i < ts.warpGrid.points.length; i++) {
          const pt = ts.warpGrid.points[i];
          const d = Math.hypot(docPos.x - pt.x, docPos.y - pt.y);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) return `w:${bestIdx}`;

        const bounds = warpGridBounds(ts.warpGrid, 2);
        if (
          docPos.x >= bounds.x &&
          docPos.x <= bounds.x + bounds.width &&
          docPos.y >= bounds.y &&
          docPos.y <= bounds.y + bounds.height
        ) {
          return 'move';
        }
        return null;
      }

      const tw = ts.width * ts.scaleX;
      const th = ts.height * ts.scaleY;
      const cx = ts.x + tw / 2;
      const cy = ts.y + th / 2;
      const w2 = Math.abs(tw) / 2;
      const h2 = Math.abs(th) / 2;

      // Rotate docPos backwards to aligned box coordinates
      const dx = docPos.x - cx;
      const dy = docPos.y - cy;
      const cos = Math.cos(-ts.rotation);
      const sin = Math.sin(-ts.rotation);
      const unrotX = dx * cos - dy * sin;
      const unrotY = dx * sin + dy * cos;

      const rotDist = 24 / store.zoom;

      // Check rotation pin
      if (Math.hypot(unrotX, unrotY - (-h2 - rotDist)) <= 14 / store.zoom) {
        return 'rotate';
      }

      // Check 8 handles
      if (Math.hypot(unrotX - (-w2), unrotY - (-h2)) <= tol) return 'nw';
      if (Math.hypot(unrotX - 0, unrotY - (-h2)) <= tol) return 'n';
      if (Math.hypot(unrotX - w2, unrotY - (-h2)) <= tol) return 'ne';
      if (Math.hypot(unrotX - w2, unrotY - 0) <= tol) return 'e';
      if (Math.hypot(unrotX - w2, unrotY - h2) <= tol) return 'se';
      if (Math.hypot(unrotX - 0, unrotY - h2) <= tol) return 's';
      if (Math.hypot(unrotX - (-w2), unrotY - h2) <= tol) return 'sw';
      if (Math.hypot(unrotX - (-w2), unrotY - 0) <= tol) return 'w';

      // Check inside bounding box
      if (Math.abs(unrotX) <= w2 && Math.abs(unrotY) <= h2) {
        return 'move';
      }

      return null;
    },
    [store.transformState, store.zoom]
  );

  // Mouse wheel zoom centered at cursor
  // Wheel / trackpad zoom. Attached natively and not passive: React's onWheel
  // is passive, so preventDefault was ignored and a pinch or Ctrl+wheel also
  // zoomed the whole page.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const bounds = el.getBoundingClientRect();
      // Eases toward the new zoom with the point under the pointer held still;
      // quick turns add up instead of each restarting from where the view is.
      zoomViewAt(targetViewZoom() * wheelZoomFactor(e.deltaY, e.deltaMode), {
        x: e.clientX - bounds.left,
        y: e.clientY - bounds.top,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [store.hasDocument, store.isWelcomeScreen]);

  const activeLayer = store.layers.find((l) => l.id === store.activeLayerId);

  // Handle pointer down
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Grabbing the view (pan, pinch, any tool) ends a zoom that is still easing.
    stopViewAnimation();
    // Pointer capture guarantees drag events continue outside canvas element
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore fallback
    }

    // Touch only: Track multi-touch for pinch-to-zoom
    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      touchTapRef.current.down(e.pointerId, e.clientX, e.clientY, e.timeStamp);

      if (activeTouchPointersRef.current.size >= 2) {
        pinchBlockedSingleTouchRef.current = true;
        activeStrokePointerIdRef.current = null;
        // The snapshot ref, unlike isToolActive state, is current even when both
        // fingers land within the same frame.
        if (preStrokeSnapshotRef.current) {
          discardInProgressStroke();
          const t = toolsRef.current;
          [t.brush, t.eraser, t.shape, t.clone, t.healing, t.dodgeBurn, t.blurSharpen].forEach((tool) =>
            tool.reset?.()
          );
        }
        setIsPanning(false);
        setIsToolActive(false);
        setStartPoint(null);
        setDragSelectionRect(null);
        setLassoPoints([]);
        anchorPinchFromActiveTouches(store.zoom, store.pan);
        return;
      }

      if (pinchBlockedSingleTouchRef.current) {
        return;
      }
    }

    activeStrokePointerIdRef.current = e.pointerId;

    // Middle click or Spacebar drag initiates pan
    if (e.button === 1 || isSpacePressed || store.activeTool === 'hand') {
      setIsPanning(true);
      setPanStart({ x: e.clientX - store.pan.x, y: e.clientY - store.pan.y });
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return; // Only process left click for tools

    const docPos = screenToDoc(e.clientX, e.clientY);
    setStartPoint(docPos);
    setIsToolActive(true);

    // Before / After Split Slider drag
    if (store.beforeAfterMode === 'split') {
      const splitX = store.document.width * store.beforeAfterSplit;
      const hitDist = Math.abs(docPos.x - splitX) * store.zoom;
      if (hitDist <= 14) {
        setIsDraggingSplit(true);
        return;
      }
    }

    // Free Transform Handle Drag
    if (store.transformState.active) {
      const hit = getTransformHitHandle(docPos);
      if (hit) {
        setTransformHandle(hit);
        setTransformDragStart({
          startPos: docPos,
          startTransform: { ...store.transformState },
        });
        return;
      }
      return;
    }

    // Zoom tool click on canvas (Left Click zooms in, Alt+Click zooms out)
    if (store.activeTool === 'zoom') {
      const zoomFactor = e.altKey ? 0.8 : 1.25;
      const newZoom = Math.max(0.05, Math.min(15, store.zoom * zoomFactor));
      if (containerRef.current) {
        const bounds = containerRef.current.getBoundingClientRect();
        const screenX = e.clientX - bounds.left;
        const screenY = e.clientY - bounds.top;
        const newPanX = screenX - docPos.x * newZoom;
        const newPanY = screenY - docPos.y * newZoom;
        store.setZoom(newZoom);
        store.setPan({ x: newPanX, y: newPanY });
      }
      return;
    }

    // Eyedropper tool - samples true visible composite color across layers
    if (store.activeTool === 'eyedropper') {
      const hex = toolsRef.current.eyedropper.sampleColor(docPos.x, docPos.y, store.layers);
      store.setForegroundColor(hex);
      return;
    }

    if (!activeLayer) return;
    const selectedMovableLayers =
      store.activeTool === 'move' && store.selectedLayerIds.length > 1
        ? store.layers.filter(
            (l) => store.selectedLayerIds.includes(l.id) && !l.locked && !l.lockPosition
          )
        : [];
    const primaryMoveLayer =
      selectedMovableLayers.find((l) => l.id === activeLayer.id) ?? selectedMovableLayers[0] ?? activeLayer;

    if (activeLayer.locked && selectedMovableLayers.length === 0) {
      if (store.activeTool === 'move') {
        // If background layer is locked, dragging with Move tool pans the viewport
        setIsPanning(true);
        setPanStart({ x: e.clientX - store.pan.x, y: e.clientY - store.pan.y });
        return;
      }
      // A refused edit must not leave the tool armed: pointer-up would record
      // an empty history step for an edit that never happened.
      setIsToolActive(false);
      showToast('Cannot modify locked layer');
      return;
    }

    if (primaryMoveLayer.lockPosition && store.activeTool === 'move') {
      setIsToolActive(false);
      showToast('Layer position is locked');
      return;
    }

    if (
      activeLayer.lockPixels &&
      ['brush', 'eraser', 'clone-stamp', 'healing', 'dodge', 'burn', 'sponge', 'blur', 'sharpen', 'smudge', 'gradient', 'paint-bucket'].includes(
        store.activeTool
      )
    ) {
      setIsToolActive(false);
      showToast('Layer image pixels are locked');
      return;
    }

    // Pen Tool - vector path drawing & anchor placement
    if (store.activeTool === 'pen') {
      const activePath = store.paths.find((p) => p.id === store.activePathId);
      if (activePath) {
        toolsRef.current.pen.anchors = [...activePath.anchors];
        toolsRef.current.pen.closed = activePath.closed;
      }
      toolsRef.current.pen.onPointerDown(docPos.x, docPos.y, activeLayer);
      store.updateActivePathAnchors(toolsRef.current.pen.anchors, toolsRef.current.pen.closed);
      return;
    }

    if (
      ['brush', 'eraser', 'clone-stamp', 'healing', 'dodge', 'burn', 'sponge', 'blur', 'sharpen', 'smudge', 'shape-rect', 'shape-ellipse', 'shape-line'].includes(
        store.activeTool
      )
    ) {
      // Snapshot whichever buffer the tool will paint into, so a cancelled
      // stroke rolls back the mask as well as the pixels.
      const paintsMask = activeLayer.editingTarget === 'mask' && !!activeLayer.maskCtx;
      const source = paintsMask ? activeLayer.maskCanvas! : activeLayer.canvas;
      const backup = createCanvas(activeLayer.width, activeLayer.height);
      const bCtx = backup.getContext('2d');
      if (bCtx) {
        bCtx.drawImage(source, 0, 0);
      }
      preStrokeSnapshotRef.current = backup;
      preStrokeTargetRef.current = paintsMask ? 'mask' : 'layer';
    }

    // Magic Wand tool
    if (store.activeTool === 'remove-object') {
      if (activeLayer.type !== 'raster') {
        showToast('Remove object works on image layers. Select the photo layer first.');
        setIsToolActive(false);
        return;
      }
      if (activeLayer.lockPixels) {
        showToast('This layer has locked pixels. Unlock it in the Layers panel first.');
        setIsToolActive(false);
        return;
      }
      setLassoPoints([docPos]);
      return;
    }

    if (store.activeTool === 'magic-eraser') {
      if (activeLayer.type !== 'raster') {
        showToast('The magic eraser works on image layers. Convert text or shapes to pixels first.');
        return;
      }
      if (activeLayer.lockPixels || activeLayer.lockTransparent) {
        showToast('This layer has locked pixels or transparency. Unlock it in the Layers panel first.');
        return;
      }
      const lw = activeLayer.width;
      const lh = activeLayer.height;
      const lx = Math.floor(docPos.x - activeLayer.x);
      const ly = Math.floor(docPos.y - activeLayer.y);
      const img = activeLayer.ctx.getImageData(0, 0, lw, lh);
      // With a selection, only pixels inside it may be erased (mask is in document space).
      let allowed: Uint8Array | undefined;
      if (store.selectionMask.hasSelection()) {
        const docMask = store.selectionMask.getMaskData(store.document.width, store.document.height);
        allowed = new Uint8Array(lw * lh);
        for (let y = 0; y < lh; y++) {
          const dy = y + activeLayer.y;
          if (dy < 0 || dy >= store.document.height) continue;
          for (let x = 0; x < lw; x++) {
            const dx = x + activeLayer.x;
            if (dx >= 0 && dx < store.document.width) allowed[y * lw + x] = docMask[dy * store.document.width + dx];
          }
        }
      }
      const erased = magicErase(
        img.data,
        lw,
        lh,
        lx,
        ly,
        {
          tolerance: store.toolOptions.magicEraserTolerance ?? 25,
          contiguous: store.toolOptions.magicEraserContiguous ?? true,
          smooth: store.toolOptions.magicEraserSmooth ?? true,
        },
        allowed
      );
      if (erased === 0) {
        showToast('Nothing to erase there. Click a visible part of this layer.');
        return;
      }
      activeLayer.ctx.putImageData(img, 0, 0);
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...store.layers] });
      store.pushHistory('Magic eraser');
      return;
    }

    if (store.activeTool === 'magic-wand') {
      toolsRef.current.magicWand.options = {
        tolerance: store.toolOptions.wandTolerance ?? 32,
        contiguous: store.toolOptions.wandContiguous ?? true,
      };
      const draft = new SelectionMask();
      const selBox = toolsRef.current.magicWand.select(
        docPos.x,
        docPos.y,
        activeLayer,
        draft
      );
      if (selBox) {
        store.selectionMask.combine(
          draft,
          resolveSelectionMode(e),
          store.document.width,
          store.document.height
        );
        store.commitSelection('Magic wand');
        showToast(`Selected ${selBox.width}×${selBox.height}px region (Press Del to clear)`);
      } else {
        showToast('No matching color region found');
      }
      return;
    }

    // Spot Healing Brush
    if (store.activeTool === 'healing') {
      toolsRef.current.healing.options = { size: store.toolOptions.healingSize ?? 25 };
      toolsRef.current.healing.onPointerDown(docPos.x, docPos.y, activeLayer);
      return;
    }

    // Quick Selection tool
    if (store.activeTool === 'quick-selection') {
      toolsRef.current.quickSelection.quickSelectDown(
        docPos,
        activeLayer,
        {
          ...store.toolOptions,
          selectionMode: resolveSelectionMode(e),
        },
        store.selectionMask,
        store.document.width,
        store.document.height
      );
      useEditorStore.setState({ selectionMask: store.selectionMask });
      return;
    }

    // Dodge, Burn & Sponge Tools
    if (store.activeTool === 'dodge' || store.activeTool === 'burn' || store.activeTool === 'sponge') {
      toolsRef.current.dodgeBurn.options = {
        mode: store.activeTool,
        spongeMode: store.toolOptions.spongeMode ?? 'desaturate',
        range: store.toolOptions.dodgeBurnRange ?? 'midtones',
        exposure:
          store.activeTool === 'sponge'
            ? store.toolOptions.spongeFlow ?? 0.5
            : store.toolOptions.dodgeBurnExposure ?? 0.5,
        size: store.toolOptions.brushSize,
      };
      toolsRef.current.dodgeBurn.setSelectionMask(store.selectionMask);
      toolsRef.current.dodgeBurn.onPointerDown(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
      return;
    }

    // Blur, Sharpen & Smudge tools
    if (store.activeTool === 'blur' || store.activeTool === 'sharpen' || store.activeTool === 'smudge') {
      toolsRef.current.blurSharpen.options = {
        mode: store.activeTool,
        size: store.toolOptions.blurSharpenSize ?? 30,
        strength: store.toolOptions.blurSharpenStrength ?? 0.5,
      };
      toolsRef.current.blurSharpen.setSelectionMask(store.selectionMask);
      toolsRef.current.blurSharpen.onPointerDown(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
      return;
    }

    // Gradient tool
    if (store.activeTool === 'gradient') {
      toolsRef.current.gradient.options = {
        type: store.toolOptions.gradientType || 'linear',
        opacity: store.toolOptions.gradientOpacity ?? 1.0,
        reverse: store.toolOptions.gradientReverse ?? false,
        blendMode: store.toolOptions.gradientBlendMode || 'source-over',
        stops: [
          { offset: 0, color: store.foregroundColor },
          { offset: 1, color: store.backgroundColor },
        ],
      };
      toolsRef.current.gradient.setSelectionMask(store.selectionMask);
      toolsRef.current.gradient.onPointerDown(docPos.x, docPos.y, activeLayer);
      setGradientLine({ start: docPos, end: docPos });
      return;
    }

    // Paint Bucket tool
    if (store.activeTool === 'paint-bucket') {
      toolsRef.current.bucket.options = {
        color: store.foregroundColor,
        tolerance: store.toolOptions.tolerance,
      };
      toolsRef.current.bucket.setSelectionMask(store.selectionMask);
      toolsRef.current.bucket.fill(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
      store.pushHistory('Paint bucket');
      return;
    }

    // Text tool - creates or edits an editable typography text layer inline on canvas
    if (store.activeTool === 'text') {
      if (activeLayer && activeLayer.type === 'text') {
        setInlineTextLayerId(activeLayer.id);
      } else {
        store.addTextLayer(
          'PhotoEditooo',
          Math.round(docPos.x),
          Math.round(docPos.y)
        );
        const createdId = useEditorStore.getState().activeLayerId;
        if (createdId) setInlineTextLayerId(createdId);
      }
      return;
    }

    // Quick Mask Mode Direct Drawing
    if (store.quickMaskMode && store.quickMaskCanvas) {
      if (store.activeTool === 'brush' || store.activeTool === 'eraser') {
        const mctx = store.quickMaskCanvas.getContext('2d');
        if (mctx) {
          const size = store.activeTool === 'eraser' ? store.toolOptions.eraserSize : store.toolOptions.brushSize;
          const isErase = store.activeTool === 'eraser' || store.foregroundColor === '#ffffff';
          mctx.save();
          mctx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';
          mctx.fillStyle = 'rgba(239, 68, 68, 1)';
          mctx.beginPath();
          mctx.arc(docPos.x, docPos.y, Math.max(1, size / 2), 0, Math.PI * 2);
          mctx.fill();
          mctx.restore();
          useEditorStore.setState({ quickMaskCanvas: store.quickMaskCanvas });
        }
        return;
      }
    }

    // Brush tool - immediate dot render on click
    if (store.activeTool === 'brush') {
      toolsRef.current.brush.options = {
        size: store.toolOptions.brushSize,
        color: store.foregroundColor,
        opacity: store.toolOptions.brushOpacity,
        hardness: store.toolOptions.brushHardness,
        spacing: store.toolOptions.brushSpacing ?? 0.25,
        flow: store.toolOptions.brushFlow ?? 1,
        smoothing: store.toolOptions.brushSmoothing ?? 0,
        pressureSize: store.toolOptions.brushPressureSize ?? true,
        symmetry: store.toolOptions.brushSymmetry ?? 'off',
        preset: store.toolOptions.brushPreset ?? 'round',
        tip: getBrushTip(),
        texture:
          (store.toolOptions.brushTexture ?? 'none') === 'none'
            ? null
            : {
                kind: store.toolOptions.brushTexture as 'paper' | 'canvas' | 'grain' | 'concrete',
                depth: store.toolOptions.brushTextureDepth ?? 0.6,
                // Brush grain reads best a little coarser than the overlay textures.
                scale: store.toolOptions.brushTexture === 'grain' ? 1.5 : 1,
              },
        docWidth: store.document.width,
        docHeight: store.document.height,
      };
      toolsRef.current.brush.setSelectionMask(store.selectionMask);
      toolsRef.current.brush.onPointerDown(
        docPos.x,
        docPos.y,
        activeLayer,
        stylusPressure(e)
      );
      useEditorStore.setState({ layers: [...store.layers] });
      return;
    }

    // Eraser tool - immediate erase dot render on click
    if (store.activeTool === 'eraser') {
      toolsRef.current.eraser.options = {
        size: store.toolOptions.eraserSize,
        opacity: 1.0,
        hardness: 1.0,
      };
      toolsRef.current.eraser.setSelectionMask(store.selectionMask);
      toolsRef.current.eraser.onPointerDown(
        docPos.x,
        docPos.y,
        activeLayer,
        stylusPressure(e)
      );
      useEditorStore.setState({ layers: [...store.layers] });
      return;
    }

    // Clone Stamp tool
    if (store.activeTool === 'clone-stamp') {
      // Neither branch paints, so neither may leave a stroke open: pointer-up
      // would otherwise record an empty "Clone Stamp" history step.
      if (e.altKey) {
        toolsRef.current.clone.setSource(docPos.x, docPos.y);
        discardInProgressStroke();
        setIsToolActive(false);
        showToast(`Clone stamp source set to (${Math.round(docPos.x)}, ${Math.round(docPos.y)})`);
        return;
      }
      if (!toolsRef.current.clone.hasSource()) {
        discardInProgressStroke();
        setIsToolActive(false);
        showToast('Hold Alt and click to set a clone stamp source point first.');
        return;
      }
      toolsRef.current.clone.options = {
        size: store.toolOptions.brushSize,
        opacity: store.toolOptions.brushOpacity,
        hardness: Math.round((store.toolOptions.brushHardness ?? 0.8) * 100),
        aligned: store.toolOptions.cloneAligned ?? true,
        sample: store.toolOptions.cloneSample ?? 'current',
      };
      toolsRef.current.clone.setSelectionMask(store.selectionMask);
      toolsRef.current.clone.onPointerDown(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
      return;
    }

    // Patch Tool
    if (store.activeTool === 'patch') {
      if (!store.selectionMask.hasSelection()) {
        showToast('Make a selection with Lasso or Marquee first, then drag to patch.');
        return;
      }
      toolsRef.current.patch.options = {
        feather: store.toolOptions.patchFeather ?? 3,
        mode: store.toolOptions.patchMode ?? 'source',
      };
      const started = toolsRef.current.patch.startPatch(docPos.x, docPos.y, activeLayer, store.selectionMask);
      if (!started) {
        showToast('Click and drag inside the selection to patch.');
      }
      return;
    }

    // Transform / Move Tool
    if (store.activeTool === 'move') {
      const selectedSet = new Set(
        store.selectedLayerIds.length > 1 ? store.selectedLayerIds : [activeLayer.id]
      );
      const movableSelected = store.layers.filter(
        (l) => selectedSet.has(l.id) && !l.locked && !l.lockPosition
      );
      const primaryLayer =
        movableSelected.find((l) => l.id === activeLayer.id) ?? movableSelected[0] ?? activeLayer;
      const siblingLayers = store.layers
        .filter((l) => !selectedSet.has(l.id) && l.visible)
        .map((l) => ({ x: l.x, y: l.y, width: l.width, height: l.height }));

      toolsRef.current.transform.snapOptions = {
        enabled: store.snapToGuides,
        docWidth: store.document.width,
        docHeight: store.document.height,
        guides: store.guides,
        siblingLayers,
      };
      toolsRef.current.transform.setAdditionalLayers(movableSelected);
      toolsRef.current.transform.onPointerDown(docPos.x, docPos.y, primaryLayer);
      return;
    }

    // Lasso Tool (supports freehand, polygonal, and magnetic edge-snap)
    if (store.activeTool === 'lasso') {
      const mode = store.toolOptions.lassoMode ?? 'freehand';
      if (mode === 'polygonal') {
        if (lassoPoints.length >= 3) {
          const first = lassoPoints[0];
          const distToFirst = Math.hypot(docPos.x - first.x, docPos.y - first.y) * store.zoom;
          if (distToFirst <= 12 || e.detail >= 2) {
            const draft = new SelectionMask();
            draft.setLasso(lassoPoints);
            store.selectionMask.combine(
              draft,
              resolveSelectionMode(e),
              store.document.width,
              store.document.height
            );
            store.commitSelection('Polygonal lasso');
            setLassoPoints([]);
            setIsToolActive(false);
            return;
          }
        }
        setLassoPoints((prev) => [...prev, docPos]);
        return;
      }
      setLassoPoints([docPos]);
      return;
    }
  };

  // Handle pointer move
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Multi-touch gestures (Pinch-to-zoom & two-finger pan on touch)
    if (e.pointerType === 'touch' && activeTouchPointersRef.current.has(e.pointerId)) {
      activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      touchTapRef.current.move(e.pointerId, e.clientX, e.clientY);

      if (activeTouchPointersRef.current.size >= 2 && touchStartDistRef.current !== null && containerRef.current) {
        const points = Array.from(activeTouchPointersRef.current.values());
        const p1 = points[0];
        const p2 = points[1];
        const currentDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const bounds = containerRef.current.getBoundingClientRect();
        const next = computePinchViewport({
          startDist: touchStartDistRef.current,
          currentDist,
          startZoom: touchStartZoomRef.current,
          startPan: touchStartPanRef.current,
          startCenterLocal: {
            x: touchStartCenterRef.current.x - bounds.left,
            y: touchStartCenterRef.current.y - bounds.top,
          },
          currentCenterLocal: {
            x: (p1.x + p2.x) / 2 - bounds.left,
            y: (p1.y + p2.y) / 2 - bounds.top,
          },
        });

        store.setZoom(next.zoom);
        store.setPan(next.pan);
        return;
      }

      if (pinchBlockedSingleTouchRef.current) {
        return;
      }
    }

    if (
      activeStrokePointerIdRef.current !== null &&
      e.pointerId !== activeStrokePointerIdRef.current &&
      (isToolActive || isPanning || transformHandle)
    ) {
      return;
    }

    const docPos = screenToDoc(e.clientX, e.clientY);
    setCursorPos(docPos);

    if (isPanning) {
      store.setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
      return;
    }

    // Before / After Split Slider Dragging & Hover
    if (store.beforeAfterMode === 'split') {
      if (isDraggingSplit) {
        const newSplit = Math.max(0.02, Math.min(0.98, docPos.x / store.document.width));
        store.setBeforeAfterSplit(newSplit);
        return;
      }
      const splitX = store.document.width * store.beforeAfterSplit;
      setSplitHover(Math.abs(docPos.x - splitX) * store.zoom <= 14);
    } else if (splitHover) {
      setSplitHover(false);
    }

    // Free Transform Live Handle Dragging
    if (store.transformState.active) {
      if (!transformHandle) {
        setHoveredHandle(getTransformHitHandle(docPos));
      }
      if (transformHandle && transformDragStart) {
        const { startPos, startTransform: st } = transformDragStart;
        const dx = docPos.x - startPos.x;
        const dy = docPos.y - startPos.y;

        if (st.mode === 'perspective' && st.quad) {
          if (transformHandle === 'move') {
            const movedQuad = st.quad.map((p) => ({
              x: p.x + dx,
              y: p.y + dy,
            })) as Quad;
            store.updateTransform({ quad: movedQuad });
          } else if (transformHandle.startsWith('p')) {
            const idx = Number(transformHandle.slice(1));
            const nextQuad = st.quad.map((p) => ({ ...p })) as Quad;
            nextQuad[idx] = {
              x: st.quad[idx].x + dx,
              y: st.quad[idx].y + dy,
            };
            // Shift = symmetric perspective taper along the dominant drag axis
            if (e.shiftKey) {
              if (Math.abs(dx) >= Math.abs(dy)) {
                const pairH = [1, 0, 3, 2][idx];
                nextQuad[pairH] = {
                  x: st.quad[pairH].x - dx,
                  y: st.quad[pairH].y + dy,
                };
              } else {
                const pairV = [3, 2, 1, 0][idx];
                nextQuad[pairV] = {
                  x: st.quad[pairV].x + dx,
                  y: st.quad[pairV].y - dy,
                };
              }
            }
            if (isConvexQuad(nextQuad)) {
              store.updateTransform({ quad: nextQuad });
            }
          }
          return;
        }

        if (st.mode === 'warp' && st.warpGrid) {
          if (transformHandle === 'move') {
            store.updateTransform({
              warpGrid: {
                cols: st.warpGrid.cols,
                rows: st.warpGrid.rows,
                points: st.warpGrid.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
              },
            });
          } else if (transformHandle.startsWith('w:')) {
            const idx = Number(transformHandle.slice(2));
            const nextPoints = st.warpGrid.points.map((p) => ({ ...p }));
            if (idx >= 0 && idx < nextPoints.length) {
              nextPoints[idx] = {
                x: st.warpGrid.points[idx].x + dx,
                y: st.warpGrid.points[idx].y + dy,
              };
              store.updateTransform({
                warpGrid: {
                  cols: st.warpGrid.cols,
                  rows: st.warpGrid.rows,
                  points: nextPoints,
                },
                warpPreset: 'none',
              });
            }
          }
          return;
        }

        if (transformHandle === 'move') {
          store.updateTransform({
            x: Math.round(st.x + dx),
            y: Math.round(st.y + dy),
          });
        } else if (transformHandle === 'rotate') {
          const cx = st.x + (st.width * st.scaleX) / 2;
          const cy = st.y + (st.height * st.scaleY) / 2;
          const startAngle = Math.atan2(startPos.y - cy, startPos.x - cx);
          const curAngle = Math.atan2(docPos.y - cy, docPos.x - cx);
          let newRot = st.rotation + (curAngle - startAngle);
          if (e.shiftKey) {
            const deg = (newRot * 180) / Math.PI;
            const snapped = Math.round(deg / 15) * 15;
            newRot = (snapped * Math.PI) / 180;
          }
          store.updateTransform({ rotation: newRot });
        } else {
          // Unrotate delta into box-aligned coordinates
          const cos = Math.cos(-st.rotation);
          const sin = Math.sin(-st.rotation);
          const ldx = dx * cos - dy * sin;
          const ldy = dx * sin + dy * cos;

          const w0 = st.width * st.scaleX;
          const h0 = st.height * st.scaleY;
          let newW = w0;
          let newH = h0;
          let newX = st.x;
          let newY = st.y;

          if (transformHandle === 'se') {
            newW = Math.max(8, w0 + ldx);
            newH = Math.max(8, h0 + ldy);
          } else if (transformHandle === 'e') {
            newW = Math.max(8, w0 + ldx);
          } else if (transformHandle === 's') {
            newH = Math.max(8, h0 + ldy);
          } else if (transformHandle === 'nw') {
            newW = Math.max(8, w0 - ldx);
            newH = Math.max(8, h0 - ldy);
            newX = st.x + (w0 - newW);
            newY = st.y + (h0 - newH);
          } else if (transformHandle === 'w') {
            newW = Math.max(8, w0 - ldx);
            newX = st.x + (w0 - newW);
          } else if (transformHandle === 'n') {
            newH = Math.max(8, h0 - ldy);
            newY = st.y + (h0 - newH);
          } else if (transformHandle === 'ne') {
            newW = Math.max(8, w0 + ldx);
            newH = Math.max(8, h0 - ldy);
            newY = st.y + (h0 - newH);
          } else if (transformHandle === 'sw') {
            newW = Math.max(8, w0 - ldx);
            newH = Math.max(8, h0 + ldy);
            newX = st.x + (w0 - newW);
          }

          if (
            e.shiftKey &&
            (transformHandle === 'se' ||
              transformHandle === 'nw' ||
              transformHandle === 'ne' ||
              transformHandle === 'sw')
          ) {
            const aspect = st.width / st.height;
            newH = newW / aspect;
            if (transformHandle === 'nw' || transformHandle === 'ne') {
              newY = st.y + (h0 - newH);
            }
          }

          store.updateTransform({
            x: Math.round(newX),
            y: Math.round(newY),
            scaleX: newW / st.width,
            scaleY: newH / st.height,
          });
        }
      }
      return;
    }

    if (!isToolActive || !startPoint || !activeLayer) return;

    if (store.quickMaskMode && store.quickMaskCanvas && (store.activeTool === 'brush' || store.activeTool === 'eraser')) {
      const mctx = store.quickMaskCanvas.getContext('2d');
      if (mctx) {
        const size = store.activeTool === 'eraser' ? store.toolOptions.eraserSize : store.toolOptions.brushSize;
        const isErase = store.activeTool === 'eraser' || store.foregroundColor === '#ffffff';
        mctx.save();
        mctx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';
        mctx.strokeStyle = 'rgba(239, 68, 68, 1)';
        mctx.lineWidth = Math.max(1, size);
        mctx.lineCap = 'round';
        mctx.lineJoin = 'round';
        mctx.beginPath();
        mctx.moveTo(startPoint.x, startPoint.y);
        mctx.lineTo(docPos.x, docPos.y);
        mctx.stroke();
        mctx.restore();
        setStartPoint(docPos);
        useEditorStore.setState({ quickMaskCanvas: store.quickMaskCanvas });
      }
      return;
    }

    if (store.activeTool === 'brush') {
      toolsRef.current.brush.onPointerMove(docPos.x, docPos.y, activeLayer, stylusPressure(e));
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'eraser') {
      toolsRef.current.eraser.onPointerMove(docPos.x, docPos.y, activeLayer, stylusPressure(e));
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'healing') {
      toolsRef.current.healing.onPointerMove(docPos.x, docPos.y, activeLayer);
    } else if (store.activeTool === 'quick-selection') {
      toolsRef.current.quickSelection.quickSelectMove(
        docPos,
        activeLayer,
        {
          ...store.toolOptions,
          selectionMode: resolveSelectionMode(e),
        },
        store.selectionMask
      );
      useEditorStore.setState({ selectionMask: store.selectionMask });
    } else if (store.activeTool === 'dodge' || store.activeTool === 'burn' || store.activeTool === 'sponge') {
      toolsRef.current.dodgeBurn.onPointerMove(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'blur' || store.activeTool === 'sharpen' || store.activeTool === 'smudge') {
      toolsRef.current.blurSharpen.onPointerMove(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'clone-stamp') {
      toolsRef.current.clone.onPointerMove(docPos.x, docPos.y, activeLayer);
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'patch') {
      toolsRef.current.patch.onPointerMove(docPos.x, docPos.y, activeLayer);
    } else if (store.activeTool === 'move') {
      const selectedSet = new Set(
        store.selectedLayerIds.length > 1 ? store.selectedLayerIds : [activeLayer.id]
      );
      const movableSelected = store.layers.filter(
        (l) => selectedSet.has(l.id) && !l.locked && !l.lockPosition
      );
      const primaryLayer =
        movableSelected.find((l) => l.id === activeLayer.id) ?? movableSelected[0] ?? activeLayer;
      toolsRef.current.transform.onPointerMove(docPos.x, docPos.y, primaryLayer);
      store.setActiveSmartGuides(toolsRef.current.transform.activeGuides);
      useEditorStore.setState({ layers: [...store.layers] });
    } else if (store.activeTool === 'gradient') {
      toolsRef.current.gradient.onPointerMove(docPos.x, docPos.y, activeLayer);
      setGradientLine({ start: startPoint, end: docPos });
    } else if (store.activeTool === 'pen') {
      toolsRef.current.pen.onPointerMove(docPos.x, docPos.y, activeLayer);
      store.updateActivePathAnchors(toolsRef.current.pen.anchors, toolsRef.current.pen.closed);
    } else if (store.activeTool === 'marquee-rect' || store.activeTool === 'marquee-ellipse') {
      setDragSelectionRect({
        x: Math.min(startPoint.x, docPos.x),
        y: Math.min(startPoint.y, docPos.y),
        width: Math.abs(docPos.x - startPoint.x),
        height: Math.abs(docPos.y - startPoint.y),
      });
    } else if (store.activeTool === 'lasso') {
      const mode = store.toolOptions.lassoMode ?? 'freehand';
      if (mode === 'polygonal') {
        // Polygonal lasso adds vertices on click; rubber-band line uses cursorPos
        return;
      }
      if (mode === 'magnetic') {
        // Fast O(1) 9x9 local Sobel gradient snap around cursorPos on activeLayer
        let snapPt = docPos;
        const lx = Math.round(docPos.x - activeLayer.x);
        const ly = Math.round(docPos.y - activeLayer.y);
        const r = 4;
        if (
          lx >= r + 1 &&
          ly >= r + 1 &&
          lx < activeLayer.width - r - 1 &&
          ly < activeLayer.height - r - 1
        ) {
          try {
            const winSize = r * 2 + 3;
            const img = activeLayer.ctx.getImageData(lx - r - 1, ly - r - 1, winSize, winSize).data;
            let bestGrad = -1;
            let bestDx = 0;
            let bestDy = 0;
            const lum = (px: number, py: number) => {
              const idx = (py * winSize + px) * 4;
              return img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114;
            };
            for (let dy = -r; dy <= r; dy++) {
              for (let dx = -r; dx <= r; dx++) {
                const cx = dx + r + 1;
                const cy = dy + r + 1;
                const gx = Math.abs(lum(cx + 1, cy) - lum(cx - 1, cy));
                const gy = Math.abs(lum(cx, cy + 1) - lum(cx, cy - 1));
                const g = gx + gy;
                if (g > bestGrad && g > 18) {
                  bestGrad = g;
                  bestDx = dx;
                  bestDy = dy;
                }
              }
            }
            if (bestGrad > 18) {
              snapPt = { x: docPos.x + bestDx, y: docPos.y + bestDy };
            }
          } catch {}
        }
        setLassoPoints((prev) => [...prev, snapPt]);
        return;
      }
      setLassoPoints((prev) => [...prev, docPos]);
    } else if (store.activeTool === 'remove-object') {
      setLassoPoints((prev) => [...prev, docPos]);
    } else if (store.activeTool === 'crop') {
      let rawW = Math.abs(docPos.x - startPoint.x);
      let rawH = Math.abs(docPos.y - startPoint.y);

      // Enforce aspect ratio preset if chosen
      const aspect = store.toolOptions.cropAspect;
      if (aspect === '1:1') {
        const side = Math.max(rawW, rawH);
        rawW = side;
        rawH = side;
      } else if (aspect === '16:9') {
        rawH = rawW * (9 / 16);
      } else if (aspect === '4:3') {
        rawH = rawW * (3 / 4);
      }

      const crX = docPos.x >= startPoint.x ? startPoint.x : startPoint.x - rawW;
      const crY = docPos.y >= startPoint.y ? startPoint.y : startPoint.y - rawH;

      const cr: Rect = {
        x: crX,
        y: crY,
        width: Math.max(1, rawW),
        height: Math.max(1, rawH),
      };
      setCropRect(cr);
      store.setCropRect(cr);
    } else if (store.activeTool.startsWith('shape-')) {
      setDragSelectionRect({
        x: Math.min(startPoint.x, docPos.x),
        y: Math.min(startPoint.y, docPos.y),
        width: Math.abs(docPos.x - startPoint.x),
        height: Math.abs(docPos.y - startPoint.y),
      });
    }
  };

  // Handle pointer up
  const resolveSelectionMode = (e: React.PointerEvent): SelectionMode => {
    if (e.shiftKey && e.altKey) return 'intersect';
    if (e.shiftKey) return 'add';
    if (e.altKey) return 'subtract';
    return store.toolOptions.selectionMode ?? 'new';
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (e.pointerType === 'touch') {
      const tap = touchTapRef.current.up(e.pointerId, e.timeStamp);
      if (tap === 'undo') store.undo();
      else if (tap === 'redo') store.redo();

      activeTouchPointersRef.current.delete(e.pointerId);
      setCursorPos(null);

      if (activeTouchPointersRef.current.size >= 2) {
        anchorPinchFromActiveTouches();
        return;
      }
      touchStartDistRef.current = null;
      if (pinchBlockedSingleTouchRef.current) {
        if (activeTouchPointersRef.current.size === 0) {
          pinchBlockedSingleTouchRef.current = false;
        }
        setTransformHandle(null);
        setTransformDragStart(null);
        setIsDraggingSplit(false);
        setIsPanning(false);
        setIsToolActive(false);
        setStartPoint(null);
        return;
      }
    }

    if (activeStrokePointerIdRef.current === e.pointerId) {
      activeStrokePointerIdRef.current = null;
    }

    if (transformHandle) {
      setTransformHandle(null);
      setTransformDragStart(null);
    }

    if (isDraggingSplit) {
      setIsDraggingSplit(false);
      return;
    }

    if (isPanning) {
      setIsPanning(false);
      setGradientLine(null);
      return;
    }

    if (!isToolActive || !activeLayer) {
      setIsToolActive(false);
      setGradientLine(null);
      return;
    }

    if (store.quickMaskMode && store.quickMaskCanvas && (store.activeTool === 'brush' || store.activeTool === 'eraser')) {
      setIsToolActive(false);
      setStartPoint(null);
      return;
    }

    setIsToolActive(false);
    const docPos = screenToDoc(e.clientX, e.clientY);

    if (store.activeTool === 'brush') {
      toolsRef.current.brush.onPointerUp(activeLayer);
      pushPaintHistory('Brush tool');
    } else if (store.activeTool === 'eraser') {
      toolsRef.current.eraser.onPointerUp(activeLayer);
      pushPaintHistory('Eraser tool');
    } else if (store.activeTool === 'healing') {
      toolsRef.current.healing.onPointerUp(activeLayer);
      pushPaintHistory('Spot healing brush');
    } else if (store.activeTool === 'quick-selection') {
      toolsRef.current.quickSelection.quickSelectUp(
        docPos,
        activeLayer,
        store.toolOptions,
        store.selectionMask
      );
      useEditorStore.setState({ selectionMask: store.selectionMask });
      store.pushHistory('Quick selection');
    } else if (store.activeTool === 'dodge' || store.activeTool === 'burn' || store.activeTool === 'sponge') {
      toolsRef.current.dodgeBurn.onPointerUp(activeLayer);
      const label =
        store.activeTool === 'dodge'
          ? 'Dodge Tool'
          : store.activeTool === 'burn'
          ? 'Burn Tool'
          : 'Sponge Tool';
      pushPaintHistory(label);
    } else if (store.activeTool === 'blur' || store.activeTool === 'sharpen' || store.activeTool === 'smudge') {
      toolsRef.current.blurSharpen.onPointerUp(activeLayer);
      const label =
        store.activeTool === 'blur'
          ? 'Blur Tool'
          : store.activeTool === 'sharpen'
          ? 'Sharpen Tool'
          : 'Smudge Tool';
      pushPaintHistory(label);
    } else if (store.activeTool === 'clone-stamp') {
      toolsRef.current.clone.onPointerUp(activeLayer);
      pushPaintHistory('Clone stamp');
    } else if (store.activeTool === 'patch') {
      const committed = toolsRef.current.patch.commitPatch(activeLayer, store.selectionMask, store.document.width, store.document.height);
      if (committed) {
        useEditorStore.setState({ layers: [...store.layers] });
        store.pushHistory('Patch tool');
      }
    } else if (store.activeTool === 'move') {
      toolsRef.current.transform.onPointerUp(activeLayer);
      store.setActiveSmartGuides([]);
      useEditorStore.setState({ layers: [...store.layers] });
      store.pushHistory(store.selectedLayerIds.length > 1 ? 'Move Layers' : 'Move Layer');
    } else if (store.activeTool === 'gradient' && startPoint) {
      toolsRef.current.gradient.render(startPoint, docPos, activeLayer, [
        { offset: 0, color: store.foregroundColor },
        { offset: 1, color: store.backgroundColor },
      ]);
      toolsRef.current.gradient.reset();
      setGradientLine(null);
      useEditorStore.setState({ layers: [...store.layers] });
      store.pushHistory('Gradient tool');
    } else if (store.activeTool === 'pen') {
      toolsRef.current.pen.onPointerUp(activeLayer);
      store.updateActivePathAnchors(toolsRef.current.pen.anchors, toolsRef.current.pen.closed);
    } else if (store.activeTool === 'marquee-rect' && dragSelectionRect) {
      const draft = new SelectionMask();
      draft.setRect(
        dragSelectionRect.x,
        dragSelectionRect.y,
        dragSelectionRect.width,
        dragSelectionRect.height
      );
      store.selectionMask.combine(
        draft,
        resolveSelectionMode(e),
        store.document.width,
        store.document.height
      );
      store.commitSelection('Rectangular marquee');
      setDragSelectionRect(null);
    } else if (store.activeTool === 'marquee-ellipse' && dragSelectionRect) {
      const draft = new SelectionMask();
      draft.setEllipse(
        dragSelectionRect.x,
        dragSelectionRect.y,
        dragSelectionRect.width,
        dragSelectionRect.height
      );
      store.selectionMask.combine(
        draft,
        resolveSelectionMode(e),
        store.document.width,
        store.document.height
      );
      store.commitSelection('Elliptical marquee');
      setDragSelectionRect(null);
    } else if (
      store.activeTool === 'remove-object' &&
      lassoPoints.length >= (store.toolOptions.removeObjectMode === 'brush' ? 1 : 3)
    ) {
      const points = lassoPoints;
      setLassoPoints([]);
      const brush = store.toolOptions.removeObjectMode === 'brush';
      const shape = {
        expand: store.toolOptions.removeObjectExpand ?? 4,
        ...(brush ? { strokeRadius: (store.toolOptions.brushSize || 40) / 2 } : {}),
      };
      // With "Use AI" on, the texture fill is only a quick preview: AI redoes it at
      // once, and the undo history gets one step for the whole removal.
      const withAi = useSettingsStore.getState().aiRemoveObject && canRunAiInpaint();
      void (async () => {
        const removal = await runWithProgress(
          { label: 'Remove object', detail: 'Finding matching texture…', percent: 25, completeDetail: 'Object removed' },
          async ({ reportAndYield }) => {
            await reportAndYield(40, 'Filling the area…');
            if (useEditorStore.getState().removeObjectArea(points, { ...shape, deferHistory: withAi })) {
              return useEditorStore.getState().lastRemoval;
            }
            showToast(brush ? 'Nothing was removed. Paint over this layer.' : 'Nothing was removed. Draw the loop over this layer.');
            return null;
          }
        );
        if (removal && withAi && !(await retryRemovalWithAiNotified(removal))) {
          useEditorStore.getState().commitRemovalHistory(removal);
        }
      })();
    } else if (store.activeTool === 'remove-object') {
      setLassoPoints([]);
    } else if (store.activeTool === 'lasso' && (store.toolOptions.lassoMode ?? 'freehand') !== 'polygonal' && lassoPoints.length >= 3) {
      const draft = new SelectionMask();
      draft.setLasso(lassoPoints);
      store.selectionMask.combine(
        draft,
        resolveSelectionMode(e),
        store.document.width,
        store.document.height
      );
      store.commitSelection('Lasso');
      setLassoPoints([]);
    } else if (store.activeTool.startsWith('shape-') && (dragSelectionRect || startPoint)) {
      const shapeType: ShapeType =
        store.activeTool === 'shape-ellipse'
          ? 'ellipse'
          : store.activeTool === 'shape-line'
          ? 'line'
          : store.activeTool === 'shape-custom'
          ? 'custom'
          : 'rect';

      toolsRef.current.shape.options = {
        type: shapeType,
        customShapeId: store.toolOptions.customShapeId,
        fillColor: store.toolOptions.shapeFillColor,
        strokeColor: store.toolOptions.shapeStrokeColor,
        strokeWidth: Math.max(1, store.toolOptions.shapeStrokeWidth),
      };
      toolsRef.current.shape.setSelectionMask(store.selectionMask);

      const label =
        shapeType === 'line'
          ? 'Line'
          : shapeType === 'ellipse'
          ? 'Ellipse'
          : shapeType === 'custom'
          ? `Custom Shape (${store.toolOptions.customShapeId || 'Shape'})`
          : 'Rectangle';

      // Every shape can be created as an editable vector layer; painting
      // pixels onto the active layer is the opt-out.
      const wantsVector = store.toolOptions.vectorShapes !== false;
      const lineVector =
        wantsVector &&
        shapeType === 'line' &&
        !!startPoint &&
        Math.hypot(docPos.x - startPoint.x, docPos.y - startPoint.y) >= 2;
      const boxVector =
        wantsVector &&
        shapeType !== 'line' &&
        !!dragSelectionRect &&
        Math.abs(dragSelectionRect.width) >= 2 &&
        Math.abs(dragSelectionRect.height) >= 2;

      if (lineVector && startPoint) {
        store.addShapeLayer({
          kind: 'line',
          x: startPoint.x,
          y: startPoint.y,
          width: docPos.x - startPoint.x,
          height: docPos.y - startPoint.y,
          stroke: store.toolOptions.shapeStrokeColor,
          strokeWidth: Math.max(1, store.toolOptions.shapeStrokeWidth),
        });
      } else if (boxVector && dragSelectionRect) {
        store.addShapeLayer({
          kind: shapeType,
          x: dragSelectionRect.x,
          y: dragSelectionRect.y,
          width: dragSelectionRect.width,
          height: dragSelectionRect.height,
          fill: store.toolOptions.shapeFillColor,
          stroke: store.toolOptions.shapeStrokeColor,
          strokeWidth: store.toolOptions.shapeStrokeWidth,
          cornerRadius: shapeType === 'rect' ? store.toolOptions.shapeCornerRadius ?? 0 : 0,
          customShapeId: shapeType === 'custom' ? store.toolOptions.customShapeId : undefined,
        });
      } else {
        if (shapeType === 'line' && startPoint) {
          toolsRef.current.shape.drawShape(
            startPoint.x,
            startPoint.y,
            docPos.x - startPoint.x,
            docPos.y - startPoint.y,
            activeLayer
          );
        } else if (dragSelectionRect) {
          toolsRef.current.shape.drawShape(
            dragSelectionRect.x,
            dragSelectionRect.y,
            dragSelectionRect.width,
            dragSelectionRect.height,
            activeLayer
          );
        }
        store.pushHistory(`Draw ${label}`);
        useEditorStore.setState({ layers: [...store.layers] });
      }

      setDragSelectionRect(null);
    }

    if (preStrokeSnapshotRef.current) {
      try {
        preStrokeSnapshotRef.current.width = 0;
        preStrokeSnapshotRef.current.height = 0;
      } catch {}
      preStrokeSnapshotRef.current = null;
    }

    setStartPoint(null);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) return;
    } catch {}
    setIsPanning(false);
    setCursorPos(null);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    // 1. If active layer was partially drawn on during this stroke, restore clean pre-stroke state
    discardInProgressStroke();

    // 2. Reset tool internal stroke states
    Object.values(toolsRef.current).forEach((tool) => {
      if (typeof tool.reset === 'function') {
        tool.reset();
      }
    });

    // 3. Reset in-progress interaction states
    activeTouchPointersRef.current.clear();
    touchStartDistRef.current = null;
    pinchBlockedSingleTouchRef.current = false;
    activeStrokePointerIdRef.current = null;
    touchTapRef.current.cancel();
    setIsPanning(false);
    setIsToolActive(false);
    setCursorPos(null);
    setStartPoint(null);
    setDragSelectionRect(null);
    setLassoPoints([]);
    setCropRect(null);
    store.setCropRect(null);
    setTransformHandle(null);
    setTransformDragStart(null);
  };

  const handleCanvasContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (activeTouchPointersRef.current.size > 0 || pinchBlockedSingleTouchRef.current || isToolActive) {
      return;
    }

    const docPos = screenToDoc(e.clientX, e.clientY);
    const state = useEditorStore.getState();
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);

    // 0. Free Transform Active Context Menu
    if (state.transformState.active) {
      state.openContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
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
        ],
      });
      return;
    }

    // 1. Active Selection Context Menu (Deselect, Inverse, Modify, Layer Via Copy/Cut, Transform, Fill, Stroke)
    if (
      state.selectionMask.hasSelection() ||
      state.activeTool === 'marquee-rect' ||
      state.activeTool === 'marquee-ellipse' ||
      state.activeTool === 'lasso'
    ) {
      const hasSel = state.selectionMask.hasSelection();
      state.openContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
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
            shortcut: 'Ctrl+Alt+T',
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
        ],
      });
      return;
    }

    // 1. Brush / Eraser / Clone Stamp -> Quick Brush Dynamics Picker
    if (state.activeTool === 'brush' || state.activeTool === 'eraser' || state.activeTool === 'clone-stamp') {
      state.openContextMenu({
        x: e.clientX,
        y: e.clientY,
        isBrushPicker: true,
        items: [],
      });
      return;
    }

    // 2. Move Tool -> Layer Hit Testing under cursor + layer actions
    if (state.activeTool === 'move') {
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
          label: isMultiSelected
            ? `Duplicate ${state.selectedLayerIds.length} Layers`
            : 'Duplicate layer',
          shortcut: 'Ctrl+J',
          disabled: !activeLayer,
          onClick: () => {
            if (isMultiSelected) state.duplicateSelectedLayers();
            else if (activeLayer) state.duplicateLayer(activeLayer.id);
          },
        },
        {
          label: isMultiSelected
            ? `Delete ${state.selectedLayerIds.length} Layers`
            : 'Delete layer',
          shortcut: 'Del',
          disabled: state.layers.length <= 1,
          onClick: () => {
            if (isMultiSelected) state.deleteSelectedLayers();
            else if (activeLayer) state.deleteLayer(activeLayer.id);
          },
        },
        { divider: true },
        {
          label: isMultiSelected
            ? `Merge Selected (${state.selectedLayerIds.length})`
            : 'Merge down',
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

      state.openContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: activeLayer ? `Layer: ${activeLayer.name}` : 'Canvas',
        items: menuItems,
      });
      return;
    }

    // 3. Hand / Zoom Tool
    if (state.activeTool === 'hand' || state.activeTool === 'zoom') {
      state.openContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: 'View navigation',
        items: [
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
        ],
      });
      return;
    }

    // 5. Default Context Menu
    state.openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: activeLayer ? `Layer: ${activeLayer.name}` : 'Canvas',
      items: [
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
      ],
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-pea-darkest relative overflow-hidden select-none">
      {store.hasDocument && <DocumentTabs />}

      {!store.hasDocument || store.isWelcomeScreen ? (
        <WelcomeScreen onOpenFile={onOpenFile} onFileSelect={onFileSelect} onOpenUrl={onOpenUrl} />
      ) : (
        <>
          {/* Floating toast notification banner */}
          {toastMessage && (
            <div className="absolute top-8 left-1/2 transform -translate-x-1/2 z-50 bg-pea-darker border border-pea-border text-pea-bright text-xs px-3.5 py-1.5 rounded-xs shadow-lg flex items-center space-x-2 animate-fade-in pointer-events-none">
              <div className="w-1.5 h-1.5 rounded-full bg-pea-accent" />
              <span>{toastMessage}</span>
            </div>
          )}

          <div
            ref={containerRef}
            onContextMenu={handleCanvasContextMenu}
            onDoubleClick={() => {
              const active = store.layers.find((l) => l.id === store.activeLayerId);
              if (active && active.type === 'text' && !active.locked) {
                setInlineTextLayerId(active.id);
              }
            }}
            className={`flex-1 relative overflow-hidden bg-pea-panel touch-none ${
              splitHover || isDraggingSplit
                ? 'cursor-ew-resize'
                : store.transformState.active
                ? (transformHandle || hoveredHandle) === 'rotate'
                  ? 'cursor-alias'
                  : (transformHandle || hoveredHandle) === 'nw' || (transformHandle || hoveredHandle) === 'se'
                  ? 'cursor-nwse-resize'
                  : (transformHandle || hoveredHandle) === 'ne' || (transformHandle || hoveredHandle) === 'sw'
                  ? 'cursor-nesw-resize'
                  : (transformHandle || hoveredHandle) === 'n' || (transformHandle || hoveredHandle) === 's'
                  ? 'cursor-ns-resize'
                  : (transformHandle || hoveredHandle) === 'e' || (transformHandle || hoveredHandle) === 'w'
                  ? 'cursor-ew-resize'
                  : (transformHandle || hoveredHandle) === 'move'
                  ? 'cursor-move'
                  : (transformHandle || hoveredHandle)?.startsWith('p') ||
                    (transformHandle || hoveredHandle)?.startsWith('w:')
                  ? transformHandle
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-default'
                : isSpacePressed || store.activeTool === 'hand'
                ? 'cursor-grab active:cursor-grabbing'
                : store.activeTool === 'zoom'
                ? 'cursor-zoom-in'
                : store.activeTool === 'move'
                ? 'cursor-move'
                : store.activeTool === 'text'
                ? 'cursor-text'
                : 'cursor-crosshair'
            }`}
          >
            {/* Rulers */}
            {store.rulerVisible && (
              <Rulers
                width={store.document.width}
                height={store.document.height}
                zoom={store.zoom}
                panX={store.pan.x}
                panY={store.pan.y}
              />
            )}

            {/* Viewport Canvas Layer */}
            <CanvasRenderer
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              onPointerCancel={handlePointerCancel}
              onContextMenu={handleCanvasContextMenu}
            />

            {/* Scratch Overlay Layer */}
            <OverlayCanvas
              cursorPos={cursorPos}
              cropRect={cropRect}
              dragSelectionRect={dragSelectionRect}
              lassoPoints={lassoPoints}
              startPoint={startPoint}
              gradientLine={gradientLine}
            />

            {/* Live On-Canvas Inline Text Editor */}
            {inlineTextLayerId && (
              <InlineTextEditor
                layerId={inlineTextLayerId}
                viewportWidth={containerRef.current?.clientWidth || 1024}
                viewportHeight={containerRef.current?.clientHeight || 768}
                onClose={() => setInlineTextLayerId(null)}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};
