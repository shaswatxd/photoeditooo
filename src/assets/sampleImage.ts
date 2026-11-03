import { Layer } from '../core/Layer';

export function createSampleProject(): Layer[] {
  const width = 1200;
  const height = 800;

  // 1. Background Layer (Clean deep neutral studio background)
  const bgLayer = new Layer({
    name: 'Background',
    width,
    height,
  });
  const bgCtx = bgLayer.ctx;
  const grad = bgCtx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#131418');
  grad.addColorStop(1, '#0b0c0e');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, width, height);

  // Subtle grid guidelines on background
  bgCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  bgCtx.lineWidth = 1;
  for (let x = 0; x < width; x += 80) {
    bgCtx.beginPath();
    bgCtx.moveTo(x, 0);
    bgCtx.lineTo(x, height);
    bgCtx.stroke();
  }
  for (let y = 0; y < height; y += 80) {
    bgCtx.beginPath();
    bgCtx.moveTo(0, y);
    bgCtx.lineTo(width, y);
    bgCtx.stroke();
  }

  // 2. Composition Art Layer
  const artLayer = new Layer({
    name: 'Vector Art',
    width,
    height,
  });
  const artCtx = artLayer.ctx;

  // Modernist circular lens ring
  artCtx.strokeStyle = '#3b82f6';
  artCtx.lineWidth = 4;
  artCtx.beginPath();
  artCtx.arc(600, 420, 140, 0, Math.PI * 2);
  artCtx.stroke();

  artCtx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
  artCtx.lineWidth = 1;
  artCtx.beginPath();
  artCtx.arc(600, 420, 180, 0, Math.PI * 2);
  artCtx.stroke();

  // Accent disc
  artCtx.fillStyle = 'rgba(59, 130, 246, 0.15)';
  artCtx.beginPath();
  artCtx.arc(600, 420, 70, 0, Math.PI * 2);
  artCtx.fill();

  // 3. Typography Layer
  const textLayer = new Layer({
    name: 'Text',
    width,
    height,
  });
  const textCtx = textLayer.ctx;
  textCtx.font = '600 48px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  textCtx.fillStyle = '#f3f4f6';
  textCtx.textAlign = 'center';
  textCtx.fillText('photoeditooo', 600, 240);

  textCtx.font = '400 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  textCtx.fillStyle = '#9ba0ab';
  textCtx.fillText('Online Image & Graphics Editor', 600, 275);

  return [bgLayer, artLayer, textLayer];
}
