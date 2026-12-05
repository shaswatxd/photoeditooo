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
  // All-dark art has no contrast to preserve, so the whole of it takes the tint.
  if (isDarkArtwork(svg)) {
    return svg
      .replace(/((?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*)(#[0-9a-fA-F]{3,6}\b|black\b|currentColor\b)/g, `$1${color}`)
      .replace(/<svg\b(?![^>]*\sfill=)/, `<svg fill="${color}"`);
  }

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

/**
 * True when every colour in the artwork is dark, so it needs a light backing to
 * be seen on the dark panel. Artwork naming no colour at all renders black.
 */
export function isDarkArtwork(svg: string): boolean {
  const colors = [...svg.matchAll(/(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*([^"';\s>]+)/g)]
    .map((match) => match[1].toLowerCase())
    .filter((value) => value !== 'none');
  return colors.every((value) => {
    if (value === 'black' || value === 'currentcolor') return true;
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)?.[1];
    if (!hex) return false;
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 100;
  });
}
