import type { BlendMode as AgBlendMode, LayerEffectsInfo, LayerTextData, RGB } from 'ag-psd';
import { LayerStyles, TextData } from '../../types/editor';

/** Editor text and layer styles expressed as live Photoshop text and layer effects. */

/** Photoshop lists an effect in the fx panel only when it is marked present. */
const LISTED = { enabled: true, present: true, showInDialog: true };
const px = (value: number) => ({ units: 'Pixels' as const, value: Math.max(0, value) });
const unit = (value: number | undefined, fallback: number) =>
  Math.max(0, Math.min(1, value ?? fallback));

/** Accepts the #rgb, #rrggbb and rgb()/rgba() strings the editor stores. */
function toRgb(color: string | undefined, fallback: string): RGB {
  const value = (color || fallback).trim();
  const rgb = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
  let hex = value.replace('#', '');
  if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
    return value === fallback ? { r: 0, g: 0, b: 0 } : toRgb(fallback, fallback);
  }
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

/** Photoshop stores a light angle and a distance; the shadow falls away from the light. */
function toShadow(
  style: { color: string; blur: number; offsetX: number; offsetY: number; opacity: number },
  blendMode: AgBlendMode
) {
  const x = style.offsetX ?? 0;
  const y = style.offsetY ?? 0;
  const distance = Math.hypot(x, y);
  return {
    ...LISTED,
    color: toRgb(style.color, '#000000'),
    opacity: unit(style.opacity, 0.75),
    size: px(style.blur ?? 0),
    distance: px(distance),
    angle: distance ? Math.round((Math.atan2(y, -x) * 180) / Math.PI) : 120,
    useGlobalLight: false,
    blendMode,
  };
}

const PSD_BLEND_MODE_MAP: Record<string, AgBlendMode> = {
  'source-over': 'normal',
  'color-dodge': 'color dodge',
  'color-burn': 'color burn',
  'linear-burn': 'linear burn',
  'linear-dodge': 'linear dodge',
  'darker-color': 'darker color',
  'lighter-color': 'lighter color',
  'hard-light': 'hard light',
  'soft-light': 'soft light',
  'vivid-light': 'vivid light',
  'linear-light': 'linear light',
  'pin-light': 'pin light',
  'hard-mix': 'hard mix',
};

function toPsdBlendMode(mode: string | undefined): AgBlendMode {
  if (!mode) return 'normal';
  return PSD_BLEND_MODE_MAP[mode] ?? (mode as AgBlendMode);
}

export function toPsdEffects(styles: LayerStyles | undefined): LayerEffectsInfo | undefined {
  if (!styles) return undefined;
  const effects: LayerEffectsInfo = {};
  const {
    dropShadow,
    innerShadow,
    outerGlow,
    innerGlow,
    satin,
    bevelEmboss,
    stroke,
    colorOverlay,
    gradientOverlay,
  } = styles;

  if (dropShadow?.enabled) effects.dropShadow = [toShadow(dropShadow, 'normal')];
  if (innerShadow?.enabled) effects.innerShadow = [toShadow(innerShadow, 'normal')];
  if (outerGlow?.enabled) {
    effects.outerGlow = {
      ...LISTED,
      color: toRgb(outerGlow.color, '#ffff00'),
      opacity: unit(outerGlow.opacity, 0.8),
      size: px(outerGlow.blur ?? 12),
      blendMode: 'normal',
    };
  }
  if (innerGlow?.enabled) {
    effects.innerGlow = {
      ...LISTED,
      color: toRgb(innerGlow.color, '#ffff99'),
      opacity: unit(innerGlow.opacity, 0.75),
      size: px(innerGlow.blur ?? 10),
      blendMode: 'screen',
      source: 'edge',
    };
  }
  if (satin?.enabled) {
    effects.satin = {
      ...LISTED,
      color: toRgb(satin.color, '#000000'),
      opacity: unit(satin.opacity, 0.45),
      size: px(satin.blur ?? 12),
      distance: px(satin.distance ?? 10),
      angle: satin.angle ?? 19,
      blendMode: 'multiply',
    };
  }
  if (bevelEmboss?.enabled) {
    effects.bevel = {
      ...LISTED,
      style: 'inner bevel',
      technique: 'smooth',
      strength: Math.max(0.01, Math.min(10, (bevelEmboss.depth ?? 100) / 100)),
      direction: 'up',
      size: px(bevelEmboss.size ?? 5),
      angle: bevelEmboss.angle ?? 120,
      useGlobalLight: false,
      highlightColor: toRgb(bevelEmboss.highlightColor, '#ffffff'),
      highlightOpacity: unit(bevelEmboss.highlightOpacity, 0.75),
      highlightBlendMode: 'screen',
      shadowColor: toRgb(bevelEmboss.shadowColor, '#000000'),
      shadowOpacity: unit(bevelEmboss.shadowOpacity, 0.6),
      shadowBlendMode: 'multiply',
    };
  }
  if (stroke?.enabled && stroke.size > 0) {
    effects.stroke = [
      {
        ...LISTED,
        position: 'outside',
        fillType: 'color',
        color: toRgb(stroke.color, '#ff0000'),
        opacity: unit(stroke.opacity, 1),
        size: px(stroke.size),
        blendMode: 'normal',
      },
    ];
  }
  if (colorOverlay?.enabled) {
    effects.solidFill = [
      {
        ...LISTED,
        color: toRgb(colorOverlay.color, '#ff0000'),
        opacity: unit(colorOverlay.opacity, 1),
        blendMode: toPsdBlendMode(colorOverlay.blendMode),
      },
    ];
  }
  if (gradientOverlay?.enabled) {
    const colors =
      gradientOverlay.colors?.length >= 2 ? gradientOverlay.colors : ['#3b82f6', '#9333ea'];
    // Canvas angles run clockwise (y down); Photoshop's run counter-clockwise.
    let angle = -(gradientOverlay.angle ?? 90) % 360;
    if (angle < -180) angle += 360;
    if (angle > 180) angle -= 360;
    effects.gradientOverlay = [
      {
        ...LISTED,
        opacity: unit(gradientOverlay.opacity, 1),
        blendMode: 'normal',
        type: 'linear',
        angle,
        scale: 1,
        align: true,
        gradient: {
          name: 'Gradient overlay',
          type: 'solid',
          colorStops: colors.map((color, i) => ({
            color: toRgb(color, '#000000'),
            location: i / (colors.length - 1),
            midpoint: 0.5,
          })),
          opacityStops: [
            { opacity: 1, location: 0, midpoint: 0.5 },
            { opacity: 1, location: 1, midpoint: 0.5 },
          ],
        },
      },
    ];
  }

  return Object.keys(effects).length > 0 ? effects : undefined;
}

/** Warped and curved text has no equivalent here, so it stays pixels. */
export function isPlainText(data: TextData): boolean {
  const warped = Boolean(data.warpStyle && data.warpStyle !== 'none');
  return Boolean(data.text?.trim()) && !warped && !data.curve;
}

/** Outline and shadow set on the text itself become layer effects, so retyping keeps them. */
export function textStylesAsEffects(data: TextData, styles: LayerStyles | undefined): LayerStyles {
  const result: LayerStyles = { ...styles };
  const hasShadow =
    data.shadowColor &&
    ((data.shadowBlur ?? 0) > 0 || data.shadowOffsetX || data.shadowOffsetY);
  if (hasShadow && !result.dropShadow?.enabled) {
    result.dropShadow = {
      enabled: true,
      color: data.shadowColor!,
      blur: data.shadowBlur ?? 0,
      offsetX: data.shadowOffsetX ?? 0,
      offsetY: data.shadowOffsetY ?? 0,
      opacity: 1,
    };
  }
  if ((data.strokeWidth ?? 0) > 0 && !result.stroke?.enabled) {
    // Canvas centres the outline on the glyph edge, so only half of it shows.
    result.stroke = {
      enabled: true,
      color: data.strokeColor || '#000000',
      size: data.strokeWidth! / 2,
      opacity: 1,
    };
  }
  return result;
}

/** Photoshop wants a PostScript-style name; the importer reverses this. */
function postScriptName(family: string | undefined): string {
  const first = (family || 'Arial').split(',')[0].replace(/["']/g, '').trim();
  if (/^arial$/i.test(first) || !first) return 'ArialMT';
  if (/^times new roman$/i.test(first)) return 'TimesNewRomanPSMT';
  return first.replace(/\s+/g, '');
}

export function toPsdText(
  data: TextData,
  box: { x: number; y: number; width: number }
): LayerTextData {
  const align = data.align ?? 'left';
  const anchorX =
    align === 'center' ? box.x + box.width / 2 : align === 'right' ? box.x + box.width : box.x;
  // The editor draws from the top of the line; Photoshop anchors point text on the baseline.
  const baselineY = box.y + data.fontSize * 0.8;

  return {
    text: data.text,
    transform: [1, 0, 0, 1, anchorX, baselineY],
    antiAlias: 'smooth',
    style: {
      font: { name: postScriptName(data.fontFamily) },
      fontSize: data.fontSize,
      fillColor: toRgb(data.color, '#ffffff'),
      fauxBold: Boolean(data.bold),
      fauxItalic: Boolean(data.italic),
      autoLeading: false,
      leading: data.lineHeight || data.fontSize * 1.25,
      tracking: data.letterSpacing ? Math.round((data.letterSpacing / data.fontSize) * 1000) : 0,
    },
    paragraphStyle: { justification: align },
  };
}
