import type { Color, LayerTextData } from 'ag-psd';
import { TextData } from '../../types/editor';

/**
 * Maps a Photoshop text layer onto the editor's editable text layer.
 *
 * The PSD stores a full typesetting engine description (per-run styles, kerning,
 * warp, paragraph rules). This app renders text with Canvas 2D, so the mapping
 * keeps what it can reproduce — content, font, size, colour, weight, alignment —
 * and reports the rest instead of pretending the result is identical.
 */

export interface PsdTextConversion {
  data: TextData | null;
  /** Set when the layer imported, but not pixel-for-pixel. */
  warning: string | null;
}

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
};

/** Photoshop ships names like "ArialMT" / "HelveticaNeue-Bold"; make them usable. */
function cleanFontName(name: string | undefined): string {
  if (!name) return 'Arial';
  const stripped = name
    .replace(/(MT|PSMT|PS)$/i, '')
    .replace(/[-_](?=[A-Z0-9])/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  return stripped || 'Arial';
}

function toHex(color: Color | undefined): string {
  if (!color) return '#ffffff';

  const value = color as unknown as Record<string, number | undefined>;
  let r = 255;
  let g = 255;
  let b = 255;

  if (typeof value.fr === 'number') {
    // Float RGB (0..1) — what a modern PSD writes for text fill.
    r = (value.fr ?? 1) * 255;
    g = (value.fg ?? 1) * 255;
    b = (value.fb ?? 1) * 255;
  } else if (typeof value.r === 'number') {
    r = value.r;
    g = value.g ?? 0;
    b = value.b ?? 0;
  } else if (typeof value.c === 'number') {
    // CMYK document: approximate so the text is not silently white.
    const k = 1 - (value.k ?? 0) / 100;
    r = 255 * (1 - (value.c ?? 0) / 100) * k;
    g = 255 * (1 - (value.m ?? 0) / 100) * k;
    b = 255 * (1 - (value.y ?? 0) / 100) * k;
  } else if (typeof value.k === 'number') {
    r = g = b = 255 * (1 - (value.k ?? 0) / 100);
  } else if (typeof value.l === 'number') {
    // Lab: luminance is close enough for a text fill preview.
    r = g = b = (value.l / 100) * 255;
  }

  const channel = (channelValue: number) =>
    Math.max(0, Math.min(255, Math.round(Number.isFinite(channelValue) ? channelValue : 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * Estimates the box a text block needs, for PSD text layers that carry no usable
 * bounds (a written-by-tool file can report 0×0 even though the text is fine).
 *
 * The measurement runs through Canvas when a DOM is available and falls back to
 * an average advance width in headless environments.
 */
export function measureTextBlock(data: TextData): { width: number; height: number } {
  const lines = (data.text || '').split('\n');
  const lineHeight = data.lineHeight ?? data.fontSize * 1.25;
  let widest = 0;

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `${data.italic ? 'italic ' : ''}${data.bold ? 'bold ' : ''}${data.fontSize}px ${
        data.fontFamily || 'Arial'
      }`;
      for (const line of lines) {
        widest = Math.max(widest, ctx.measureText(line).width);
      }
    }
  }

  if (!widest) {
    // Rough advance width for a proportional face.
    widest = Math.max(1, ...lines.map((line) => line.length)) * data.fontSize * 0.55;
  }

  const spacing = data.letterSpacing ?? 0;
  widest += Math.max(0, spacing) * Math.max(0, Math.max(1, ...lines.map((line) => line.length)) - 1);

  return {
    width: Math.max(2, Math.ceil(widest + data.fontSize * 0.4)),
    height: Math.max(2, Math.ceil(lines.length * lineHeight + data.fontSize * 0.5)),
  };
}

export function textDataFromPsd(text: LayerTextData | undefined): PsdTextConversion {
  const raw = text?.text;
  if (!raw || !raw.trim()) {
    return { data: null, warning: 'Text layer had no text content and was skipped.' };
  }

  const style = text?.style;
  const notes: string[] = [];

  // Photoshop separates paragraphs with \r and ends the string with one.
  const content = raw.replace(/\r\n?/g, '\n').replace(/\n+$/, '');

  const fontSize = clamp(style?.fontSize, 1, 4000, 32);
  const fontName = style?.font?.name;
  const weightFromName = /bold|black|heavy|semibold|demi/i.test(fontName ?? '');
  const italicFromName = /italic|oblique/i.test(fontName ?? '');

  const data: TextData = {
    text: content,
    fontSize: Math.round(fontSize * 100) / 100,
    fontFamily: cleanFontName(fontName),
    color: toHex(style?.fillColor),
    bold: style?.fauxBold ?? weightFromName,
    italic: style?.fauxItalic ?? italicFromName,
  };

  const justification = text?.paragraphStyle?.justification;
  if (justification === 'center' || justification === 'justify-center') data.align = 'center';
  else if (justification === 'right' || justification === 'justify-right') data.align = 'right';
  else if (justification) data.align = 'left';

  if (typeof style?.tracking === 'number' && style.tracking !== 0) {
    // Photoshop tracking is 1/1000 em.
    data.letterSpacing = Math.round((style.tracking / 1000) * fontSize * 100) / 100;
  }
  if (style?.autoLeading === false && typeof style.leading === 'number' && style.leading > 0) {
    data.lineHeight = Math.round(style.leading * 100) / 100;
  }

  if (text?.styleRuns && text.styleRuns.length > 1) {
    notes.push('mixed character styles were collapsed to the first style');
  }
  if (text?.paragraphStyleRuns && text.paragraphStyleRuns.length > 1) {
    notes.push('mixed paragraph styles were collapsed to the first paragraph');
  }
  const warp = text?.warp;
  const warped = Boolean(warp && ((warp.value ?? 0) !== 0 || (warp.values ?? []).some((v) => v !== 0)));
  if (warped) {
    notes.push('warped text was imported straight');
  }

  return {
    data,
    warning: notes.length > 0 ? `Text kept editable; ${notes.join('; ')}.` : null,
  };
}
