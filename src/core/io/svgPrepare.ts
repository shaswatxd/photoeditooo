/** Preview colour given to single-colour online icons so they show on the dark panel. */
export const MONO_PREVIEW_COLOR = '#e2e8f0';

/** An SVG loaded as an image needs the namespace; inline preview does not. */
export function ensureSvgNamespace(svg: string): string {
  return svg.replace(/<svg\b[^>]*>/, (tag) =>
    /\sxmlns\s*=/.test(tag) ? tag : tag.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  );
}

/** Replaces the single colour of a monochrome icon. */
export function recolorMono(svg: string, color: string): string {
  return svg.split(MONO_PREVIEW_COLOR).join(color);
}

/**
 * Tints strokes and gradient stops. Artwork that has neither gets its first fill
 * colour replaced instead; other fills stay so text on a badge keeps contrast.
 */
export function applySvgTint(svg: string, enabled: boolean, color: string): string {
  if (!enabled) return svg;
  if (svg.includes(MONO_PREVIEW_COLOR)) return recolorMono(svg, color);

  const tinted = svg.replace(/(stroke|stop-color)="#[0-9a-fA-F]{3,8}"/g, `$1="${color}"`);
  if (tinted !== svg) return tinted;

  const main = svg.match(/fill="(#[0-9a-fA-F]{3,8})"/)?.[1];
  return main ? svg.split(`fill="${main}"`).join(`fill="${color}"`) : svg;
}

/**
 * Dark or light, whichever reads on the given RGBA pixels. Transparent pixels
 * count as white, the usual export and page background.
 */
export function contrastColor(rgba: Uint8ClampedArray): string {
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    const luma = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    total += luma * alpha + 255 * (1 - alpha);
  }
  return rgba.length && total / (rgba.length / 4) < 128 ? '#f8fafc' : '#1f2937';
}
