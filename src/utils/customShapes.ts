export interface CustomShapeDef {
  id: string;
  name: string;
  svgPath: string; // 24x24 viewBox path for crisp UI icon
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void;
}

export const CUSTOM_SHAPES: CustomShapeDef[] = [
  {
    id: 'heart',
    name: 'Heart',
    svgPath: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    draw: (ctx, x, y, w, h) => {
      const topCurveHeight = h * 0.3;
      ctx.moveTo(x + w / 2, y + h);
      ctx.bezierCurveTo(x, y + h * 0.6, x, y + topCurveHeight, x + w * 0.25, y);
      ctx.bezierCurveTo(x + w * 0.45, y, x + w / 2, y + topCurveHeight * 0.8, x + w / 2, y + topCurveHeight);
      ctx.bezierCurveTo(x + w / 2, y + topCurveHeight * 0.8, x + w * 0.55, y, x + w * 0.75, y);
      ctx.bezierCurveTo(x + w, y + topCurveHeight, x + w, y + h * 0.6, x + w / 2, y + h);
      ctx.closePath();
    },
  },
  {
    id: 'star-5',
    name: '5-Point Star',
    svgPath: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    draw: (ctx, x, y, w, h) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const spikes = 5;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.45;
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;

      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        let px = cx + Math.cos(rot) * outerR;
        let py = cy + Math.sin(rot) * outerR;
        ctx.lineTo(px, py);
        rot += step;

        px = cx + Math.cos(rot) * innerR;
        py = cy + Math.sin(rot) * innerR;
        ctx.lineTo(px, py);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerR);
      ctx.closePath();
    },
  },
  {
    id: 'star-8',
    name: '8-Point Star',
    svgPath: 'M12 2l2.4 5.6L20 8l-4 4.8 1.6 6.4L12 16.4 6.4 19.2 8 12.8 4 8l5.6-.4z',
    draw: (ctx, x, y, w, h) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const spikes = 8;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.5;
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;

      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        let px = cx + Math.cos(rot) * outerR;
        let py = cy + Math.sin(rot) * outerR;
        ctx.lineTo(px, py);
        rot += step;

        px = cx + Math.cos(rot) * innerR;
        py = cy + Math.sin(rot) * innerR;
        ctx.lineTo(px, py);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerR);
      ctx.closePath();
    },
  },
  {
    id: 'arrow-right',
    name: 'Arrow Right',
    svgPath: 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x, y + h * 0.35);
      ctx.lineTo(x + w * 0.6, y + h * 0.35);
      ctx.lineTo(x + w * 0.6, y + h * 0.1);
      ctx.lineTo(x + w, y + h * 0.5);
      ctx.lineTo(x + w * 0.6, y + h * 0.9);
      ctx.lineTo(x + w * 0.6, y + h * 0.65);
      ctx.lineTo(x, y + h * 0.65);
      ctx.closePath();
    },
  },
  {
    id: 'arrow-double',
    name: 'Double Arrow',
    svgPath: 'M6.5 12l4.5-4.5v3h6v-3l4.5 4.5-4.5 4.5v-3h-6v3z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x, y + h * 0.5);
      ctx.lineTo(x + w * 0.25, y + h * 0.15);
      ctx.lineTo(x + w * 0.25, y + h * 0.35);
      ctx.lineTo(x + w * 0.75, y + h * 0.35);
      ctx.lineTo(x + w * 0.75, y + h * 0.15);
      ctx.lineTo(x + w, y + h * 0.5);
      ctx.lineTo(x + w * 0.75, y + h * 0.85);
      ctx.lineTo(x + w * 0.75, y + h * 0.65);
      ctx.lineTo(x + w * 0.25, y + h * 0.65);
      ctx.lineTo(x + w * 0.25, y + h * 0.85);
      ctx.closePath();
    },
  },
  {
    id: 'speech-bubble',
    name: 'Speech Bubble',
    svgPath: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
    draw: (ctx, x, y, w, h) => {
      const r = Math.min(w, h) * 0.15;
      const bw = w;
      const bh = h * 0.75;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + bw - r, y);
      ctx.quadraticCurveTo(x + bw, y, x + bw, y + r);
      ctx.lineTo(x + bw, y + bh - r);
      ctx.quadraticCurveTo(x + bw, y + bh, x + bw - r, y + bh);
      ctx.lineTo(x + w * 0.45, y + bh);
      ctx.lineTo(x + w * 0.2, y + h); // Tail tip
      ctx.lineTo(x + w * 0.25, y + bh);
      ctx.lineTo(x + r, y + bh);
      ctx.quadraticCurveTo(x, y + bh, x, y + bh - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    },
  },
  {
    id: 'lightning',
    name: 'Lightning Bolt',
    svgPath: 'M7 2v11h3v9l7-12h-4l4-8z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w * 0.45, y);
      ctx.lineTo(x + w * 0.15, y + h * 0.55);
      ctx.lineTo(x + w * 0.48, y + h * 0.55);
      ctx.lineTo(x + w * 0.35, y + h);
      ctx.lineTo(x + w * 0.85, y + h * 0.42);
      ctx.lineTo(x + w * 0.52, y + h * 0.42);
      ctx.lineTo(x + w * 0.75, y);
      ctx.closePath();
    },
  },
  {
    id: 'checkmark',
    name: 'Checkmark',
    svgPath: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w * 0.38, y + h);
      ctx.lineTo(x, y + h * 0.6);
      ctx.lineTo(x + w * 0.15, y + h * 0.45);
      ctx.lineTo(x + w * 0.38, y + h * 0.7);
      ctx.lineTo(x + w * 0.85, y);
      ctx.lineTo(x + w, y + h * 0.15);
      ctx.closePath();
    },
  },
  {
    id: 'cross',
    name: 'Cross / X',
    svgPath: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    draw: (ctx, x, y, w, h) => {
      const t = Math.min(w, h) * 0.22;
      ctx.moveTo(x + t, y);
      ctx.lineTo(x + w / 2, y + h / 2 - t);
      ctx.lineTo(x + w - t, y);
      ctx.lineTo(x + w, y + t);
      ctx.lineTo(x + w / 2 + t, y + h / 2);
      ctx.lineTo(x + w, y + h - t);
      ctx.lineTo(x + w - t, y + h);
      ctx.lineTo(x + w / 2, y + h / 2 + t);
      ctx.lineTo(x + t, y + h);
      ctx.lineTo(x, y + h - t);
      ctx.lineTo(x + w / 2 - t, y + h / 2);
      ctx.lineTo(x, y + t);
      ctx.closePath();
    },
  },
  {
    id: 'moon',
    name: 'Crescent Moon',
    svgPath: 'M12.3 2a10 10 0 0 0-.19 14 10 10 0 0 0 9.89 2A10 10 0 1 1 12.3 2z',
    draw: (ctx, x, y, w, h) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) / 2;
      ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.bezierCurveTo(cx - r * 0.2, cy + r * 0.8, cx - r * 0.2, cy - r * 0.8, cx, cy - r);
      ctx.closePath();
    },
  },
  {
    id: 'cloud',
    name: 'Cloud',
    svgPath: 'M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w * 0.2, y + h * 0.8);
      ctx.bezierCurveTo(x, y + h * 0.8, x, y + h * 0.5, x + w * 0.2, y + h * 0.45);
      ctx.bezierCurveTo(x + w * 0.2, y + h * 0.1, x + w * 0.5, y + h * 0.1, x + w * 0.55, y + h * 0.35);
      ctx.bezierCurveTo(x + w * 0.7, y + h * 0.2, x + w * 0.9, y + h * 0.3, x + w * 0.88, y + h * 0.55);
      ctx.bezierCurveTo(x + w, y + h * 0.6, x + w, y + h * 0.8, x + w * 0.8, y + h * 0.8);
      ctx.closePath();
    },
  },
  {
    id: 'shield',
    name: 'Shield',
    svgPath: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h * 0.2);
      ctx.quadraticCurveTo(x + w, y + h * 0.6, x + w / 2, y + h);
      ctx.quadraticCurveTo(x, y + h * 0.6, x, y + h * 0.2);
      ctx.closePath();
    },
  },
  {
    id: 'triangle',
    name: 'Triangle',
    svgPath: 'M12 2L1 21h22L12 2z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    },
  },
  {
    id: 'diamond',
    name: 'Diamond',
    svgPath: 'M12 2L2 12l10 10 10-10L12 2z',
    draw: (ctx, x, y, w, h) => {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
    },
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    svgPath: 'M12 2l8.66 5v10L12 22l-8.66-5V7L12 2z',
    draw: (ctx, x, y, w, h) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      ctx.moveTo(cx + rx, cy);
      for (let i = 1; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        ctx.lineTo(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
      }
      ctx.closePath();
    },
  },
  {
    id: 'gear',
    name: 'Gear / Cog',
    svgPath: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    draw: (ctx, x, y, w, h) => {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.78;
      const teeth = 8;
      const step = Math.PI / teeth;

      ctx.moveTo(cx + outerR, cy);
      for (let i = 0; i < teeth; i++) {
        const a1 = i * 2 * step;
        const a2 = a1 + step * 0.6;
        const a3 = a1 + step;
        const a4 = a1 + step * 1.6;

        ctx.lineTo(cx + Math.cos(a1) * outerR, cy + Math.sin(a1) * outerR);
        ctx.lineTo(cx + Math.cos(a2) * outerR, cy + Math.sin(a2) * outerR);
        ctx.lineTo(cx + Math.cos(a3) * innerR, cy + Math.sin(a3) * innerR);
        ctx.lineTo(cx + Math.cos(a4) * innerR, cy + Math.sin(a4) * innerR);
      }
      ctx.closePath();
    },
  },
];

export function getCustomShape(shapeId?: string): CustomShapeDef {
  return CUSTOM_SHAPES.find((s) => s.id === shapeId) || CUSTOM_SHAPES[0];
}
