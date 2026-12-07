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
  category?: 'instagram' | 'youtube' | 'twitter' | 'facebook' | 'linkedin' | 'tiktok';
}

export const SOCIAL_PRESETS: ExportPreset[] = [
  { id: 'ig-post', label: 'Instagram square post', width: 1080, height: 1080, note: '1:1 · 1080 × 1080', category: 'instagram' },
  { id: 'ig-story', label: 'Instagram story or reel', width: 1080, height: 1920, note: '9:16 · 1080 × 1920', category: 'instagram' },
  { id: 'yt-thumb', label: 'YouTube thumbnail', width: 1280, height: 720, note: '16:9 · 1280 × 720', category: 'youtube' },
  { id: 'x-banner', label: 'X (Twitter) header', width: 1500, height: 500, note: '3:1 · 1500 × 500', category: 'twitter' },
  { id: 'ig-portrait', label: 'Instagram portrait post', width: 1080, height: 1350, note: '4:5 · 1080 × 1350', category: 'instagram' },
  { id: 'yt-banner', label: 'YouTube banner', width: 2560, height: 1440, note: '16:9 · 2560 × 1440', category: 'youtube' },
  { id: 'x-post', label: 'X (Twitter) post', width: 1200, height: 675, note: '16:9 · 1200 × 675', category: 'twitter' },
  { id: 'fb-post', label: 'Facebook post', width: 1200, height: 630, note: '1.91:1 · 1200 × 630', category: 'facebook' },
  { id: 'linkedin-banner', label: 'LinkedIn banner', width: 1584, height: 396, note: '4:1 · 1584 × 396', category: 'linkedin' },
  { id: 'tiktok', label: 'TikTok or YouTube Shorts', width: 1080, height: 1920, note: '9:16 · 1080 × 1920', category: 'tiktok' },
];

export interface FitResult {
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
}

/** Fits a document inside a target box, centred, preserving aspect ratio (Letterbox). */
export function fitInside(
  docWidth: number,
  docHeight: number,
  preset: Pick<ExportPreset, 'width' | 'height'>
): FitResult {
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

/** Fits a document filling the target box completely (Center Crop), preserving aspect ratio without blank edges. */
export function fillCrop(
  docWidth: number,
  docHeight: number,
  preset: Pick<ExportPreset, 'width' | 'height'>
): FitResult {
  const safeDocW = Math.max(1, Math.round(docWidth));
  const safeDocH = Math.max(1, Math.round(docHeight));
  const targetW = Math.max(1, Math.round(preset.width));
  const targetH = Math.max(1, Math.round(preset.height));

  const scale = Math.max(targetW / safeDocW, targetH / safeDocH);
  const width = Math.max(1, Math.round(safeDocW * scale));
  const height = Math.max(1, Math.round(safeDocH * scale));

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
