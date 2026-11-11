import { Layer } from '../core/Layer';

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
  hudCtx.fillText('REC • 60 FPS 4K HDR', 975, 89);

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

  // 5. Typography / Branding Layer
  const typographyLayer = new Layer({
    name: 'Headline & Branding',
    width,
    height,
    type: 'raster',
  });
  const tCtx = typographyLayer.ctx;

  // Main Title
  tCtx.textAlign = 'center';
  tCtx.font = '900 68px system-ui, -apple-system, sans-serif';
  tCtx.fillStyle = '#ffffff';
  tCtx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  tCtx.shadowBlur = 18;
  tCtx.shadowOffsetY = 4;
  tCtx.fillText('PHOTOEDITOOO', 600, 630);
  tCtx.shadowBlur = 0;

  // Subtitle Pill
  tCtx.font = '700 14px system-ui, -apple-system, sans-serif';
  tCtx.fillStyle = '#38bdf8';
  tCtx.fillText('STUDIO GRADE • HIGH-PERFORMANCE WEB WORKSTATION', 600, 670);

  // Pro Stamp Badge
  tCtx.font = '600 11px monospace';
  tCtx.fillStyle = '#94a3b8';
  tCtx.fillText('PSD • RAW • VECTOR • AI SELECT • 300 DPI EXPORT', 600, 700);

  return [bgLayer, sunLayer, mountainLayer, hudLayer, typographyLayer];
}
