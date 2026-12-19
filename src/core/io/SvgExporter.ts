import { lineEndpoints } from '../shapeGeometry';
import { Layer } from '../Layer';
import { createCanvas, sanitizeFilename } from '../../utils/canvasHelper';

export interface SvgExportResult {
  svg: string;
  warnings: string[];
}

const BLEND_MODE_CSS: Record<string, string> = {
  'source-over': 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'hard-light': 'hard-light',
  'soft-light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

interface TreeNode {
  layer: Layer;
  children: TreeNode[];
}

/**
 * Exports the document as an SVG file.
 *
 * Vector content stays vector: shape layers become <rect>/<ellipse>, text layers
 * become <text>, layer masks become SVG <mask> elements. Raster layers are
 * embedded as PNG images, and clipped layers are pre-clipped so the result
 * matches the canvas.
 */
export class SvgExporter {
  /**
   * Canvas → data URL encoder. Overridable so the exporter can be tested in
   * headless environments (the canvas mock has no toDataURL).
   */
  public static encodeCanvas: (canvas: HTMLCanvasElement) => string = (canvas) => {
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  };

  /**
   * `width`/`height` are the document size (the SVG's coordinate space).
   * `output` sets the file's display size; the content scales to fill it.
   */
  public static exportToSvg(
    layers: Layer[],
    width: number,
    height: number,
    output?: { width: number; height: number }
  ): SvgExportResult {
    const warnings: string[] = [];
    let defsId = 0;
    const defs: string[] = [];

    const byId = new Map(layers.map((layer) => [layer.id, layer]));

    // Build the group tree (children keep document-absolute coordinates).
    const nodes = new Map<string, TreeNode>();
    const roots: TreeNode[] = [];

    for (const layer of layers) {
      if (!layer.visible) continue;
      const node: TreeNode = { layer, children: [] };
      nodes.set(layer.id, node);

      const parent = layer.groupId ? nodes.get(layer.groupId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }

    const isHiddenByParent = (layer: Layer): boolean => {
      const visited = new Set<string>([layer.id]);
      let groupId = layer.groupId;
      while (groupId) {
        if (visited.has(groupId)) break;
        visited.add(groupId);
        const parent = byId.get(groupId);
        if (!parent) break;
        if (!parent.visible) return true;
        groupId = parent.groupId;
      }
      return false;
    };

    const embeddedImage = (canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number, opacity: number): string => {
      const dataUrl = SvgExporter.encodeCanvas(canvas);
      if (!dataUrl) return '';
      const safeUrl = dataUrl.replace(/"/g, '&quot;');
      return `<image x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" opacity="${num(
        opacity
      )}" preserveAspectRatio="none" href="${safeUrl}"/>`;
    };

    const commonAttrs = (layer: Layer): string => {
      const attrs: string[] = [];
      if (layer.opacity < 1) attrs.push(`opacity="${num(layer.opacity)}"`);
      const blend = BLEND_MODE_CSS[layer.blendMode];
      if (blend && blend !== 'normal') {
        attrs.push(`style="mix-blend-mode:${blend}"`);
      } else if (!blend && layer.blendMode !== 'source-over') {
        warnings.push(
          `Blend mode "${layer.blendMode}" on "${layer.name}" has no SVG equivalent and was exported as normal.`
        );
      }
      return attrs.join(' ');
    };

    const renderLayer = (layer: Layer, baseLayer: Layer | null): string => {
      if (layer.isGroup || layer.type === 'group') return '';
      if (layer.type === 'adjustment') {
        warnings.push(
          `Adjustment layer "${layer.name}" cannot be expressed in SVG. Flatten or export PNG for an exact match.`
        );
        return '';
      }

      const maskId: string | null = (() => {
        if (!layer.maskCanvas || !layer.maskEnabled) return null;
        let maskDataUrl: string;
        try {
          maskDataUrl = SvgExporter.encodeCanvas(layer.maskCanvas);
        } catch {
          return null;
        }
        if (!maskDataUrl) return null;

        const id = `mask-${++defsId}`;
        defs.push(
          `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" style="mask-type:luminance">` +
            `<image x="${num(layer.x)}" y="${num(layer.y)}" width="${num(layer.width)}" height="${num(
              layer.height
            )}" preserveAspectRatio="none" href="${maskDataUrl.replace(/"/g, '&quot;')}"/>` +
            `</mask>`
        );
        return id;
      })();

      const wrap = (content: string): string => {
        if (!content) return '';
        const attrs = [commonAttrs(layer), maskId ? `mask="url(#${maskId})"` : '']
          .filter(Boolean)
          .join(' ');
        return `<g${attrs ? ` ${attrs}` : ''}>${content}</g>`;
      };

      // Clipped layers are pre-clipped against their base layer and embedded.
      if (layer.clippingMask && baseLayer) {
        const clipped = createCanvas(layer.width, layer.height);
        const ctx = clipped.getContext('2d');
        if (ctx) {
          ctx.drawImage(layer.canvas, 0, 0);
          ctx.globalCompositeOperation = 'destination-in';
          ctx.drawImage(baseLayer.canvas, layer.x - baseLayer.x, layer.y - baseLayer.y);
          return wrap(embeddedImage(clipped, layer.x, layer.y, layer.width, layer.height, 1));
        }
      }

      if (layer.type === 'shape' && layer.shapeData?.kind === 'line') {
        const { stroke, strokeWidth } = layer.shapeData;
        const ends = lineEndpoints(layer.shapeData, layer.width, layer.height);
        return wrap(
          `<line x1="${num(layer.x + ends.x1)}" y1="${num(layer.y + ends.y1)}" x2="${num(
            layer.x + ends.x2
          )}" y2="${num(layer.y + ends.y2)}" stroke="${
            stroke && stroke !== 'transparent' && strokeWidth > 0 ? escapeXml(stroke) : 'none'
          }" stroke-width="${num(strokeWidth)}" stroke-linecap="round" fill="none"/>`
        );
      }

      // Custom outlines are drawn by canvas code with no SVG twin, so they
      // fall through to the embedded-pixels path below.
      if (layer.type === 'shape' && layer.shapeData && layer.shapeData.kind !== 'custom') {
        const { kind, fill, stroke, strokeWidth, cornerRadius } = layer.shapeData;
        const inset = Math.max(0, (strokeWidth || 0) / 2);
        const x = layer.x + inset;
        const y = layer.y + inset;
        const w = Math.max(0, layer.width - inset * 2);
        const h = Math.max(0, layer.height - inset * 2);
        const paint = [
          `fill="${fill && fill !== 'transparent' ? escapeXml(fill) : 'none'}"`,
          strokeWidth > 0 && stroke && stroke !== 'transparent'
            ? `stroke="${escapeXml(stroke)}" stroke-width="${num(strokeWidth)}"`
            : 'stroke="none"',
        ].join(' ');

        if (kind === 'ellipse') {
          return wrap(
            `<ellipse cx="${num(x + w / 2)}" cy="${num(y + h / 2)}" rx="${num(w / 2)}" ry="${num(
              h / 2
            )}" ${paint}/>`
          );
        }

        const radius = Math.max(0, Math.min(cornerRadius ?? 0, Math.min(w, h) / 2));
        return wrap(
          `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${
            radius > 0 ? ` rx="${num(radius)}" ry="${num(radius)}"` : ''
          } ${paint}/>`
        );
      }

      if (layer.type === 'text' && layer.textData) {
        const td = layer.textData;
        if ((td.curve ?? 0) !== 0) {
          // Curved text has no direct SVG equivalent that matches precisely.
          warnings.push(`Curved text layer "${layer.name}" was embedded as an image.`);
          return wrap(embeddedImage(layer.canvas, layer.x, layer.y, layer.width, layer.height, 1));
        }

        const lines = (td.text || '').split('\n');
        const lineHeight = td.lineHeight || td.fontSize * 1.25;
        const align = td.align ?? 'left';
        const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
        const x = layer.x + (align === 'center' ? layer.width / 2 : align === 'right' ? layer.width : 0);
        const firstBaseline = layer.y + td.fontSize * 0.82;

        const tspans = lines
          .map(
            (line, index) =>
              `<tspan x="${num(x)}" y="${num(firstBaseline + index * lineHeight)}">${escapeXml(
                line
              )}</tspan>`
          )
          .join('');

        return wrap(
          `<text font-family="${escapeXml(td.fontFamily || 'Arial, sans-serif')}" font-size="${num(
            td.fontSize
          )}" fill="${escapeXml(td.color || '#000000')}" text-anchor="${anchor}"${
            td.bold ? ' font-weight="700"' : ''
          }${td.italic ? ' font-style="italic"' : ''} xml:space="preserve">${tspans}</text>`
        );
      }

      return wrap(embeddedImage(layer.canvas, layer.x, layer.y, layer.width, layer.height, 1));
    };

    let baseLayer: Layer | null = null;
    const renderTree = (node: TreeNode): string => {
      const { layer } = node;
      if (isHiddenByParent(layer)) return '';

      if (layer.isGroup || layer.type === 'group') {
        const children = node.children.map(renderTree).join('');
        if (!children) return '';
        if (layer.opacity < 1 || layer.blendMode !== 'source-over') {
          warnings.push(
            `Group "${layer.name}" has opacity/blend settings that the editor does not composite yet; SVG matches the editor.`
          );
        }
        return `<g id="${escapeXml(layer.id)}">${children}</g>`;
      }

      const output = renderLayer(layer, layer.clippingMask ? baseLayer : null);
      if (!layer.clippingMask && layer.type !== 'adjustment') baseLayer = layer;
      return output;
    };

    const body = roots.map(renderTree).join('\n  ');

    const svg =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" width="${output?.width ?? width}" height="${output?.height ?? height}" viewBox="0 0 ${width} ${height}">\n` +
      `  <title>PhotoEditooo export</title>\n` +
      (defs.length > 0 ? `  <defs>\n    ${defs.join('\n    ')}\n  </defs>\n` : '') +
      `  ${body}\n` +
      `</svg>\n`;

    return { svg, warnings };
  }

  public static exportToBlob(
    layers: Layer[],
    width: number,
    height: number,
    output?: { width: number; height: number }
  ): { blob: Blob; warnings: string[] } {
    const { svg, warnings } = this.exportToSvg(layers, width, height, output);
    return { blob: new Blob([svg], { type: 'image/svg+xml' }), warnings };
  }

  public static download(
    layers: Layer[],
    width: number,
    height: number,
    filename: string = 'export',
    output?: { width: number; height: number }
  ): string[] {
    const { blob, warnings } = this.exportToBlob(layers, width, height, output);
    const url = URL.createObjectURL(blob);
    const safeName = sanitizeFilename(filename, 'photoeditooo-export');
    const link = document.createElement('a');
    link.download = `${safeName}.svg`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return warnings;
  }
}
