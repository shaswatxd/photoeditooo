import { Point } from '../../types/editor';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 32;

export interface ViewportCamera {
  zoom: number;
  panX: number;
  panY: number;
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

/**
 * Converts a point in viewport container pixels to document pixel coordinates.
 */
export function screenToDoc(
  screenX: number,
  screenY: number,
  viewportWidth: number,
  viewportHeight: number,
  docWidth: number,
  docHeight: number,
  camera: ViewportCamera
): Point {
  const centerX = viewportWidth / 2 + camera.panX;
  const centerY = viewportHeight / 2 + camera.panY;
  const docX = (screenX - centerX) / camera.zoom + docWidth / 2;
  const docY = (screenY - centerY) / camera.zoom + docHeight / 2;
  return { x: docX, y: docY };
}

/**
 * Converts a point in document pixel coordinates to viewport container pixels.
 */
export function docToScreen(
  docX: number,
  docY: number,
  viewportWidth: number,
  viewportHeight: number,
  docWidth: number,
  docHeight: number,
  camera: ViewportCamera
): Point {
  const centerX = viewportWidth / 2 + camera.panX;
  const centerY = viewportHeight / 2 + camera.panY;
  return {
    x: centerX + (docX - docWidth / 2) * camera.zoom,
    y: centerY + (docY - docHeight / 2) * camera.zoom,
  };
}

/**
 * Computes the zoom factor that fits a document inside a viewport with margin.
 */
export function computeFitZoom(
  viewportWidth: number,
  viewportHeight: number,
  docWidth: number,
  docHeight: number,
  paddingPx = 48
): number {
  const availW = Math.max(32, viewportWidth - paddingPx * 2);
  const availH = Math.max(32, viewportHeight - paddingPx * 2);
  const safeDocW = Math.max(1, docWidth);
  const safeDocH = Math.max(1, docHeight);
  return clampZoom(Math.min(availW / safeDocW, availH / safeDocH, 1));
}

/**
 * Computes the new camera after zooming around a fixed screen focal point.
 */
export function zoomAroundPoint(
  camera: ViewportCamera,
  nextZoomRaw: number,
  focalScreenX: number,
  focalScreenY: number,
  viewportWidth: number,
  viewportHeight: number
): ViewportCamera {
  const nextZoom = clampZoom(nextZoomRaw);
  const ratio = nextZoom / Math.max(MIN_ZOOM, camera.zoom);
  const dx = focalScreenX - (viewportWidth / 2 + camera.panX);
  const dy = focalScreenY - (viewportHeight / 2 + camera.panY);
  return {
    zoom: nextZoom,
    panX: camera.panX - dx * (ratio - 1),
    panY: camera.panY - dy * (ratio - 1),
  };
}
