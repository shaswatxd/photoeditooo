import { Layer } from '../core/Layer';

export function createSampleProject(): Layer[] {
  const width = 1200;
  const height = 800;

  // 1. Background Layer (Deep dark gradient)
  const bgLayer = new Layer({
    name: 'Background',
    width,
    height,
  });
  const bgCtx = bgLayer.ctx;
  const grad = bgCtx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e1b4b');
  grad.addColorStop(1, '#090d16');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, width, height);

  // 2. Mountain Silhouette Layer
  const artLayer = new Layer({
    name: 'Mountains Art',
    width,
    height,
    opacity: 0.9,
  });
  const artCtx = artLayer.ctx;

  // Draw stylized glowing neon sun
  const sunGrad = artCtx.createRadialGradient(600, 340, 20, 600, 340, 160);
  sunGrad.addColorStop(0, '#f43f5e');
  sunGrad.addColorStop(0.7, '#fb923c');
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  artCtx.fillStyle = sunGrad;
  artCtx.beginPath();
  artCtx.arc(600, 340, 160, 0, Math.PI * 2);
  artCtx.fill();

  // Mountain ridge 1 (back)
  artCtx.fillStyle = '#4338ca';
  artCtx.beginPath();
  artCtx.moveTo(100, 600);
  artCtx.lineTo(400, 320);
  artCtx.lineTo(650, 560);
  artCtx.lineTo(850, 380);
  artCtx.lineTo(1100, 600);
  artCtx.lineTo(100, 600);
  artCtx.fill();

  // Mountain ridge 2 (front)
  artCtx.fillStyle = '#1e1b4b';
  artCtx.beginPath();
  artCtx.moveTo(0, 650);
  artCtx.lineTo(250, 420);
  artCtx.lineTo(550, 650);
  artCtx.lineTo(750, 480);
  artCtx.lineTo(1050, 700);
  artCtx.lineTo(1200, 650);
  artCtx.lineTo(1200, 800);
  artCtx.lineTo(0, 800);
  artCtx.fill();

  // Ground plane
  artCtx.fillStyle = '#0f172a';
  artCtx.fillRect(0, 650, width, 150);

  // 3. Typography Layer
  const textLayer = new Layer({
    name: 'Photopea Title',
    width,
    height,
    blendMode: 'screen',
  });
  const textCtx = textLayer.ctx;
  textCtx.font = 'bold 54px -apple-system, sans-serif';
  textCtx.fillStyle = '#38bdf8';
  textCtx.textAlign = 'center';
  textCtx.fillText('PHOTOPEA CLONE', 600, 180);

  textCtx.font = '20px sans-serif';
  textCtx.fillStyle = '#94a3b8';
  textCtx.fillText('Online Photoshop-Style Photo & Graphics Editor', 600, 220);

  return [bgLayer, artLayer, textLayer];
}
