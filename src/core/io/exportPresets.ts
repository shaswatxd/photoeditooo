/**
 * Social/print export presets.
 *
 * A preset is a target canvas size; the document is fitted inside it without
 * distortion (letterboxed rather than cropped), which is what "export this for
 * Instagram" usually means. The maths lives here so it can be tested without a
 * canvas.
 */

export interface ExportPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  /** Short note shown in the menu. */
  note?: string;
}

export const SOCIAL_PRESETS: ExportPreset[] = [
  { id: 'ig-post', label: 'Instagram Post', width: 1080, height: 1080, note: '1080 × 1080' },
  { id: 'ig-story', label: 'Instagram Story / Reel', width: 1080, height: 1920, note: '1080 × 1920' },
  { id: 'yt-thumb', label: 'YouTube Thumbnail', width: 1280, height: 720, note: '1280 × 720' },
  { id: 'x-banner', label: 'X / Twitter Banner', width: 1500, height: 500, note: '1500 × 500' },
];

export interface FitResult {
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
}

/** Fits a document inside a target box, centred, preserving aspect ratio. */
export function fitInside(docWidth: number, docHeight: number, preset: Pick<ExportPreset, 'width' | 'height'>): FitResult {
  const safeDocW = Math.max(1, Math.round(docWidth));
  const safeDocH = Math.max(1, Math.round(docHeight));
  const targetW = Math.max(1, Math.round(preset.width));
  const targetH = Math.max(1, Math.round(preset.height));

  const scale = Math.min(targetW / safeDocW, targetH / safeDocH);
  const width = Math.max(1, Math.min(targetW, Math.round(safeDocW * scale)));
  const height = Math.max(1, Math.min(targetH, Math.round(safeDocH * scale)));

  return {
    width,
    height,
    x: Math.round((targetW - width) / 2),
    y: Math.round((targetH - height) / 2),
    scale,
  };
}

/** Description used in the download filename: "instagram-post-1080x1080". */
export function presetSlug(preset: ExportPreset): string {
  return `${preset.id}-${preset.width}x${preset.height}`;
}
