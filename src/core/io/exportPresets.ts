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
  /** Aspect ratio, shown under the name in the social media resizer. */
  note?: string;
  category?: SocialPlatform;
  /** Shown as a circle in the app (profile photos), so keep the subject inside the round guide. */
  round?: boolean;
}

export type SocialPlatform =
  | 'instagram'
  | 'youtube'
  | 'whatsapp'
  | 'twitter'
  | 'facebook'
  | 'linkedin'
  | 'tiktok'
  | 'pinterest';

export const SOCIAL_PRESETS: ExportPreset[] = [
  { id: 'ig-post', label: 'Instagram square post', width: 1080, height: 1080, note: '1:1', category: 'instagram' },
  { id: 'ig-story', label: 'Instagram story or reel', width: 1080, height: 1920, note: '9:16', category: 'instagram' },
  { id: 'yt-thumb', label: 'YouTube thumbnail', width: 1280, height: 720, note: '16:9', category: 'youtube' },
  { id: 'x-banner', label: 'X (Twitter) header', width: 1500, height: 500, note: '3:1', category: 'twitter' },
  { id: 'ig-portrait', label: 'Instagram portrait post', width: 1080, height: 1350, note: '4:5', category: 'instagram' },
  { id: 'yt-banner', label: 'YouTube banner', width: 2560, height: 1440, note: '16:9', category: 'youtube' },
  { id: 'x-post', label: 'X (Twitter) post', width: 1200, height: 675, note: '16:9', category: 'twitter' },
  { id: 'fb-post', label: 'Facebook post', width: 1200, height: 630, note: '1.91:1', category: 'facebook' },
  { id: 'linkedin-banner', label: 'LinkedIn banner', width: 1584, height: 396, note: '4:1', category: 'linkedin' },
  { id: 'tiktok', label: 'TikTok or YouTube Shorts', width: 1080, height: 1920, note: '9:16', category: 'tiktok' },
  { id: 'wa-dp', label: 'WhatsApp profile photo (DP)', width: 640, height: 640, note: '1:1, shown round', category: 'whatsapp', round: true },
  { id: 'wa-status', label: 'WhatsApp status', width: 1080, height: 1920, note: '9:16', category: 'whatsapp' },
  { id: 'ig-profile', label: 'Instagram profile photo', width: 320, height: 320, note: '1:1, shown round', category: 'instagram', round: true },
  { id: 'yt-profile', label: 'YouTube channel icon', width: 800, height: 800, note: '1:1, shown round', category: 'youtube', round: true },
  { id: 'fb-cover', label: 'Facebook page cover', width: 1640, height: 624, note: '2.63:1', category: 'facebook' },
  { id: 'linkedin-profile', label: 'LinkedIn profile photo', width: 400, height: 400, note: '1:1, shown round', category: 'linkedin', round: true },
  { id: 'pin', label: 'Pinterest pin', width: 1000, height: 1500, note: '2:3', category: 'pinterest' },
];

/** Tabs in the social media resizer, in the order they are shown. */
export const SOCIAL_PLATFORMS: { id: SocialPlatform; label: string }[] = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'twitter', label: 'X / Twitter' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'tiktok', label: 'Reels / TikTok' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'pinterest', label: 'Pinterest' },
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
