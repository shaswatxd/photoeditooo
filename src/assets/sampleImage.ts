import { Layer } from '../core/Layer';
import type { TextData } from '../types/editor';

/**
 * Creates a rich, multi-layered realistic sample project for PhotoEditooo:
 * - Studio Cyberpunk / Cinematic Poster with real raster art, glowing neon accents,
 *   geometric tech overlays, badge stamps, and editable vector / typography layers.
 * - Ready for testing filters, adjustments, blend modes, select subject, and layer styles.
 */
export function createSampleProject(): Layer[] {
  const width = 1200;
  const height = 800;

  // 1. Background Layer: Atmospheric Cosmic / Cyber Studio Radial Gradient
  const bgLayer = new Layer({
    name: 'Studio Backdrop',
    width,
    height,
    type: 'raster',
  });
  const bgCtx = bgLayer.ctx;

  const bgGrad = bgCtx.createRadialGradient(600, 380, 50, 600, 400, 750);
  bgGrad.addColorStop(0, '#1c1b29');
  bgGrad.addColorStop(0.45, '#0e111a');
  bgGrad.addColorStop(1, '#05070a');
  bgCtx.fillStyle = bgGrad;
  bgCtx.fillRect(0, 0, width, height);

  // Subtle isometric blueprint dots
  bgCtx.fillStyle = 'rgba(56, 189, 248, 0.08)';
  for (let x = 40; x < width; x += 40) {
    for (let y = 40; y < height; y += 40) {
      bgCtx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  // 2. Horizon Sun / Planet Glow Layer
  const sunLayer = new Layer({
    name: 'Cyber Sun & Horizon',
    width,
    height,
    type: 'raster',
    opacity: 0.9,
  });
  const sunCtx = sunLayer.ctx;

  // Neon Horizon Sun with Synthwave Slices
  const sunGrad = sunCtx.createLinearGradient(600, 180, 600, 480);
  sunGrad.addColorStop(0, '#facc15');
  sunGrad.addColorStop(0.5, '#f97316');
  sunGrad.addColorStop(1, '#ec4899');

  sunCtx.save();
  sunCtx.beginPath();
  sunCtx.arc(600, 360, 150, 0, Math.PI * 2);
  sunCtx.clip();

  sunCtx.fillStyle = sunGrad;
  sunCtx.fillRect(400, 200, 400, 350);

  // Synthwave slice lines
  sunCtx.fillStyle = '#0e111a';
  const sliceHeights = [4, 6, 8, 11, 14, 18, 22];
  let curY = 370;
  for (const h of sliceHeights) {
    sunCtx.fillRect(400, curY, 400, h);
    curY += h + 8;
  }
  sunCtx.restore();

  // 3. Mountain Silhouette Ridge Layer
  const mountainLayer = new Layer({
    name: 'Mountain Silhouettes',
    width,
    height,
    type: 'raster',
  });
  const mCtx = mountainLayer.ctx;

  // Back Ridge
  mCtx.fillStyle = '#16192b';
  mCtx.beginPath();
  mCtx.moveTo(0, 520);
  mCtx.lineTo(160, 430);
  mCtx.lineTo(340, 490);
  mCtx.lineTo(520, 380);
  mCtx.lineTo(700, 470);
  mCtx.lineTo(920, 390);
  mCtx.lineTo(1080, 460);
  mCtx.lineTo(1200, 410);
  mCtx.lineTo(1200, 800);
  mCtx.lineTo(0, 800);
  mCtx.closePath();
  mCtx.fill();

  // Foreground Crisp Dark Ridge with neon rim light
  mCtx.fillStyle = '#090a10';
  mCtx.beginPath();
  mCtx.moveTo(0, 590);
  mCtx.lineTo(220, 480);
  mCtx.lineTo(440, 560);
  mCtx.lineTo(600, 460);
  mCtx.lineTo(800, 550);
  mCtx.lineTo(1020, 470);
  mCtx.lineTo(1200, 530);
  mCtx.lineTo(1200, 800);
  mCtx.lineTo(0, 800);
  mCtx.closePath();
  mCtx.fill();

  // Neon Cyan Edge Highlight on Foreground Ridge
  mCtx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  mCtx.lineWidth = 2.5;
  mCtx.beginPath();
  mCtx.moveTo(0, 590);
  mCtx.lineTo(220, 480);
  mCtx.lineTo(440, 560);
  mCtx.lineTo(600, 460);
  mCtx.lineTo(800, 550);
  mCtx.lineTo(1020, 470);
  mCtx.lineTo(1200, 530);
  mCtx.stroke();

  // 4. Vector Geometry & Cyber HUD Layer
  const hudLayer = new Layer({
    name: 'Vector Tech HUD',
    width,
    height,
    type: 'raster',
  });
  const hudCtx = hudLayer.ctx;

  // Outer Tech Frame
  hudCtx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  hudCtx.lineWidth = 1.5;
  hudCtx.strokeRect(50, 50, 1100, 700);

  // Corner brackets
  hudCtx.strokeStyle = '#38bdf8';
  hudCtx.lineWidth = 3.5;
  const bracketSize = 35;
  // Top-left
  hudCtx.beginPath();
  hudCtx.moveTo(42, 42 + bracketSize);
  hudCtx.lineTo(42, 42);
  hudCtx.lineTo(42 + bracketSize, 42);
  hudCtx.stroke();
  // Top-right
  hudCtx.beginPath();
  hudCtx.moveTo(1158 - bracketSize, 42);
  hudCtx.lineTo(1158, 42);
  hudCtx.lineTo(1158, 42 + bracketSize);
  hudCtx.stroke();
  // Bottom-left
  hudCtx.beginPath();
  hudCtx.moveTo(42, 758 - bracketSize);
  hudCtx.lineTo(42, 758);
  hudCtx.lineTo(42 + bracketSize, 758);
  hudCtx.stroke();
  // Bottom-right
  hudCtx.beginPath();
  hudCtx.moveTo(1158 - bracketSize, 758);
  hudCtx.lineTo(1158, 758);
  hudCtx.lineTo(1158, 758 - bracketSize);
  hudCtx.stroke();

  // Dimension Badge Top Right
  hudCtx.fillStyle = '#0f172a';
  hudCtx.fillRect(960, 68, 170, 32);
  hudCtx.strokeStyle = '#38bdf8';
  hudCtx.lineWidth = 1.5;
  hudCtx.strokeRect(960, 68, 170, 32);
  hudCtx.fillStyle = '#38bdf8';
  hudCtx.font = '700 12px monospace';
  hudCtx.fillText('1200 × 800 • RGB', 985, 89);

  // Central Reticle Ring
  hudCtx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  hudCtx.lineWidth = 1;
  hudCtx.beginPath();
  hudCtx.arc(600, 360, 210, 0, Math.PI * 2);
  hudCtx.stroke();

  if (typeof hudCtx.setLineDash === 'function') {
    hudCtx.setLineDash([8, 8]);
  }
  hudCtx.beginPath();
  hudCtx.arc(600, 360, 240, 0, Math.PI * 2);
  hudCtx.stroke();
  if (typeof hudCtx.setLineDash === 'function') {
    hudCtx.setLineDash([]);
  }

  // 5. Typography: real text layers, so the words stay editable with the Type tool.
  const textLayer = (name: string, top: number, boxHeight: number, textData: TextData): Layer => {
    const layer = new Layer({ name, width, height: boxHeight, type: 'text', textData });
    layer.y = top;
    layer.renderTextLayer();
    return layer;
  };
  const headline = textLayer('Headline', 566, 90, {
    text: 'PHOTOEDITOOO',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: 68,
    bold: true,
    color: '#ffffff',
    align: 'center',
    shadowColor: 'rgba(0, 0, 0, 0.8)',
    shadowBlur: 18,
    shadowOffsetY: 4,
  });
  const tagline = textLayer('Tagline', 656, 24, {
    text: 'BROWSER-BASED PHOTO EDITOR',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: 14,
    bold: true,
    color: '#38bdf8',
    align: 'center',
  });
  const features = textLayer('Feature List', 690, 20, {
    text: 'LAYERS • MASKS • PSD • SVG EXPORT',
    fontFamily: 'ui-monospace, monospace',
    fontSize: 11,
    color: '#94a3b8',
    align: 'center',
  });

  return [bgLayer, sunLayer, mountainLayer, hudLayer, headline, tagline, features];
}
