import { Layer } from '../core/Layer';

export function createSampleProject(): Layer[] {
  const width = 1200;
  const height = 800;

  // 1. Background Layer (Deep dark obsidian/indigo gradient)
  const bgLayer = new Layer({
    name: 'Background Ambient',
    width,
    height,
  });
  const bgCtx = bgLayer.ctx;
  const grad = bgCtx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#090a0f');
  grad.addColorStop(0.4, '#131127');
  grad.addColorStop(0.8, '#1e1145');
  grad.addColorStop(1, '#08090d');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, width, height);

  // 2. Cosmic Mountain & Glow Silhouette
  const artLayer = new Layer({
    name: 'Landscape Art',
    width,
    height,
    opacity: 0.95,
  });
  const artCtx = artLayer.ctx;

  // Glowing neon celestial orb
  const sunGrad = artCtx.createRadialGradient(600, 330, 20, 600, 330, 180);
  sunGrad.addColorStop(0, '#f43f5e');
  sunGrad.addColorStop(0.5, '#ec4899');
  sunGrad.addColorStop(0.8, '#8b5cf6');
  sunGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
  artCtx.fillStyle = sunGrad;
  artCtx.beginPath();
  artCtx.arc(600, 330, 180, 0, Math.PI * 2);
  artCtx.fill();

  // Mountain ridge 1 (back violet)
  artCtx.fillStyle = '#4c1d95';
  artCtx.beginPath();
  artCtx.moveTo(80, 620);
  artCtx.lineTo(380, 310);
  artCtx.lineTo(620, 540);
  artCtx.lineTo(870, 350);
  artCtx.lineTo(1120, 620);
  artCtx.lineTo(80, 620);
  artCtx.fill();

  // Mountain ridge 2 (mid indigo)
  artCtx.fillStyle = '#311042';
  artCtx.beginPath();
  artCtx.moveTo(0, 660);
  artCtx.lineTo(240, 410);
  artCtx.lineTo(540, 640);
  artCtx.lineTo(760, 460);
  artCtx.lineTo(1040, 690);
  artCtx.lineTo(1200, 640);
  artCtx.lineTo(1200, 800);
  artCtx.lineTo(0, 800);
  artCtx.fill();

  // Ground plane
  artCtx.fillStyle = '#090a0f';
  artCtx.fillRect(0, 660, width, 140);

  // 3. Typography Layer
  const textLayer = new Layer({
    name: 'Brand Typography',
    width,
    height,
    blendMode: 'screen',
  });
  const textCtx = textLayer.ctx;
  textCtx.font = '800 56px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  textCtx.fillStyle = '#818cf8';
  textCtx.textAlign = 'center';
  textCtx.fillText('photoeditooo', 600, 175);

  textCtx.font = '500 19px -apple-system, sans-serif';
  textCtx.fillStyle = '#c7d2fe';
  textCtx.fillText('Next-Gen Creative Photo & Vector Graphics Studio', 600, 215);

  return [bgLayer, artLayer, textLayer];
}
