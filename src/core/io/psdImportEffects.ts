import type { Color, LayerEffectShadow, LayerEffectsInfo, UnitsValue } from 'ag-psd';
import type { BlendMode, LayerStyles } from '../../types/editor';

/**
 * Photoshop layer effects read back as editor layer styles: the inverse of
 * `toPsdEffects`. Effects the editor can't draw are named so the importer can
 * tell the user, instead of silently dropping them.
 */

export interface ImportedEffects {
  styles: LayerStyles;
  /** Human-readable names of effects that were present but could not be imported. */
  unsupported: string[];
  /** Effects that were imported, but only approximately. */
  approximated: string[];
}

const clamp01 = (value: number | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;

const size = (value: UnitsValue | undefined, fallback = 0) =>
  value && Number.isFinite(value.value) ? Math.max(0, Math.min(250, value.value)) : fallback;

const hex2 = (n: number) =>
  Math.round(Math.max(0, Math.min(255, n)))
    .toString(16)
    .padStart(2, '0');

/** ag-psd reports colours in whatever model the file used; the editor stores #rrggbb. */
export function psdColorToHex(color: Color | undefined, fallback: string): string {
  if (!color) return fallback;
  const c = color as unknown as Record<string, number>;
  if ([c.r, c.g, c.b].every(Number.isFinite)) return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
  if ([c.fr, c.fg, c.fb].every(Number.isFinite)) {
    return `#${hex2(c.fr * 255)}${hex2(c.fg * 255)}${hex2(c.fb * 255)}`;
  }
  if (Number.isFinite(c.k) && Object.keys(c).filter((k) => k !== 'book').length === 1) {
    // ag-psd's grayscale `k` is ink coverage on a 0..255 scale.
    const v = 255 - c.k;
    return `#${hex2(v)}${hex2(v)}${hex2(v)}`;
  }
  if ([c.c, c.m, c.y, c.k].every(Number.isFinite)) {
    const k = 1 - c.k / 255;
    return `#${hex2(255 * (1 - c.c / 255) * k)}${hex2(255 * (1 - c.m / 255) * k)}${hex2(255 * (1 - c.y / 255) * k)}`;
  }
  return fallback;
}

/** An effect counts when Photoshop lists it and it hasn't been switched off. */
const isLive = (effect: { present?: boolean; enabled?: boolean } | undefined): boolean =>
  Boolean(effect) && effect!.present !== false && effect!.enabled !== false;

function fromShadow(
  shadow: LayerEffectShadow,
  globalAngle: number | undefined
): { color: string; blur: number; offsetX: number; offsetY: number; opacity: number } {
  const distance = size(shadow.distance);
  const angleDeg =
    shadow.useGlobalLight && Number.isFinite(globalAngle) ? globalAngle! : shadow.angle ?? 120;
  const rad = (angleDeg * Math.PI) / 180;
  // Light comes from `angle`; the shadow falls the other way. y grows downwards here.
  const round = (n: number) => Math.round(n * 100) / 100 || 0;
  return {
    color: psdColorToHex(shadow.color, '#000000'),
    blur: size(shadow.size),
    offsetX: round(-Math.cos(rad) * distance),
    offsetY: round(Math.sin(rad) * distance),
    opacity: clamp01(shadow.opacity, 0.75),
  };
}

export function fromPsdEffects(
  effects: LayerEffectsInfo | undefined,
  options: { globalAngle?: number; toBlendMode?: (mode?: string) => BlendMode } = {}
): ImportedEffects {
  const styles: LayerStyles = {};
  const unsupported: string[] = [];
  const approximated: string[] = [];
  if (!effects) return { styles, unsupported, approximated };

  // The fx eye in Photoshop hides every effect at once; keep them, but off.
  const masterOn = !effects.disabled;
  const extra = (list: unknown[] | undefined, label: string) => {
    const live = (list ?? []).filter((e) => isLive(e as { present?: boolean; enabled?: boolean }));
    if (live.length > 1) unsupported.push(`${live.length - 1} extra ${label}`);
  };

  const pick = <T extends { present?: boolean; enabled?: boolean }>(list: T[] | undefined) =>
    list?.find(isLive) ?? list?.find((e) => e.present !== false);

  const dropShadow = pick(effects.dropShadow);
  if (dropShadow) {
    styles.dropShadow = {
      enabled: masterOn && isLive(dropShadow),
      ...fromShadow(dropShadow, options.globalAngle),
    };
    extra(effects.dropShadow, 'drop shadow');
  }

  const innerShadow = pick(effects.innerShadow);
  if (innerShadow) {
    styles.innerShadow = {
      enabled: masterOn && isLive(innerShadow),
      ...fromShadow(innerShadow, options.globalAngle),
    };
    extra(effects.innerShadow, 'inner shadow');
  }

  const glow = effects.outerGlow;
  if (glow && glow.present !== false) {
    styles.outerGlow = {
      enabled: masterOn && isLive(glow),
      color: psdColorToHex(glow.color, '#ffff00'),
      blur: size(glow.size, 12),
      opacity: clamp01(glow.opacity, 0.8),
    };
    if (glow.gradient && !glow.color) approximated.push('outer glow gradient (solid colour used)');
  }

  const strokes = effects.stroke?.filter((s) => s.present !== false) ?? [];
  const stroke = strokes.find((s) => isLive(s) && (s.fillType ?? 'color') === 'color') ?? strokes[0];
  if (stroke) {
    const fillType = stroke.fillType ?? 'color';
    const color =
      fillType === 'color'
        ? psdColorToHex(stroke.color, '#000000')
        : fillType === 'gradient' && stroke.gradient?.type === 'solid' && stroke.gradient.colorStops[0]
          ? psdColorToHex(stroke.gradient.colorStops[0].color, '#000000')
          : null;
    if (color) {
      styles.stroke = {
        enabled: masterOn && isLive(stroke),
        color,
        size: size(stroke.size, 3),
        opacity: clamp01(stroke.opacity, 1),
      };
      if (fillType !== 'color') approximated.push('gradient stroke (first colour used)');
      if (stroke.position && stroke.position !== 'outside') {
        approximated.push(`${stroke.position} stroke (drawn outside)`);
      }
    } else {
      unsupported.push(`${fillType} stroke`);
    }
    extra(effects.stroke, 'stroke');
  }

  const fill = pick(effects.solidFill);
  if (fill) {
    styles.colorOverlay = {
      enabled: masterOn && isLive(fill),
      color: psdColorToHex(fill.color, '#ff0000'),
      opacity: clamp01(fill.opacity, 1),
    };
    const blend = options.toBlendMode?.(fill.blendMode);
    if (blend && blend !== 'source-over') styles.colorOverlay.blendMode = blend;
    extra(effects.solidFill, 'colour overlay');
  }

  const gradient = pick(effects.gradientOverlay);
  if (gradient) {
    const g = gradient.gradient;
    if (g && g.type === 'solid' && g.colorStops.length > 0) {
      const stops = [...g.colorStops].sort((a, b) => a.location - b.location);
      let colors = stops.map((s) => psdColorToHex(s.color, '#000000'));
      if (colors.length === 1) colors = [colors[0], colors[0]];
      if (gradient.reverse) colors.reverse();
      // Photoshop angles run counter-clockwise; canvas angles run clockwise (y down).
      let angle = -(gradient.angle ?? 90) % 360;
      if (angle < 0) angle += 360;
      styles.gradientOverlay = {
        enabled: masterOn && isLive(gradient),
        colors,
        angle: Math.round(angle * 100) / 100,
        opacity: clamp01(gradient.opacity, 1),
      };
      if (gradient.type && gradient.type !== 'linear') {
        approximated.push(`${gradient.type} gradient overlay (drawn linear)`);
      }
    } else {
      unsupported.push('noise gradient overlay');
    }
    extra(effects.gradientOverlay, 'gradient overlay');
  }

  if (isLive(effects.innerGlow)) unsupported.push('inner glow');
  if (isLive(effects.bevel)) unsupported.push('bevel and emboss');
  if (isLive(effects.satin)) unsupported.push('satin');
  if (isLive(effects.patternOverlay)) unsupported.push('pattern overlay');

  return { styles, unsupported, approximated };
}
