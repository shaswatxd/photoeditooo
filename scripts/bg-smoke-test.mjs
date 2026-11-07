/**
 * Headless smoke test for the AI background removal pipeline.
 * Loads the built app in Chrome, feeds it a portrait through the real file
 * input, runs "Remove BG" and reports mask statistics + writes a PNG preview.
 */
import { writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const PREVIEW_URL = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/';
const CDP_PORT = process.env.CDP_PORT ?? '9223';
const IMAGE_PATH = process.argv[2];
const OUT_PNG = process.argv[3] ?? '.zwork/probe/bg-result.png';

if (!IMAGE_PATH) {
  console.error('usage: node scripts/bg-smoke-test.mjs <image> [out.png]');
  process.exit(2);
}

async function cdpTargets() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      /* chrome not up yet */
    }
    await delay(250);
  }
  throw new Error('could not reach chrome devtools');
}

const target = await cdpTargets();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let nextId = 1;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});

function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression, { awaitPromise = true, timeout = 180000 } = {}) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    timeout,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? 'evaluation failed');
  }
  return result.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('DOM.enable');
await send('Page.navigate', { url: PREVIEW_URL });
await delay(2500);

// Feed the photo through the app's own file input.
const doc = await send('DOM.getDocument', { depth: -1 });
const input = await send('DOM.querySelector', {
  nodeId: doc.root.nodeId,
  selector: 'input[type="file"]',
});
if (!input.nodeId) throw new Error('file input not found');
await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [IMAGE_PATH] });

const loaded = await evaluate(`(async () => {
  const store = window.__editorStore;
  for (let i = 0; i < 120; i++) {
    const s = store.getState();
    if (s.hasDocument && s.layers.length) {
      return { width: s.document.width, height: s.document.height, layers: s.layers.length };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
})()`);
if (!loaded) throw new Error('document did not load');
console.log('loaded:', loaded);

const before = await evaluate(`(() => {
  const s = window.__editorStore.getState();
  const layer = s.layers.find((l) => l.id === s.activeLayerId) ?? s.layers[0];
  const d = layer.ctx.getImageData(0, 0, layer.width, layer.height).data;
  let opaque = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) opaque++;
  return { layer: layer.name, w: layer.width, h: layer.height, opaque, total: layer.width * layer.height };
})()`);
console.log('before:', before);

const mode = process.env.MODE === 'select' ? 'selectSubject' : 'removeBackground';
const t0 = Date.now();
const ok = await evaluate(
  `window.__editorStore.getState().${mode}()`,
  { timeout: 240000 }
);
console.log(`${mode} -> ${ok} in ${Date.now() - t0} ms`);

if (mode === 'selectSubject') {
  const selection = await evaluate(`(() => {
    const s = window.__editorStore.getState();
    const mask = s.selectionMask.getMaskData(s.document.width, s.document.height);
    let selected = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i] > 128) selected++;
    return { selected, total: mask.length, history: s.historyEntries.length };
  })()`);
  console.log('selection:', selection);
  console.log('selected share:', (selection.selected / selection.total * 100).toFixed(1) + '%');
  ws.close();
  process.exit(ok ? 0 : 1);
}

const after = await evaluate(`(() => {
  const s = window.__editorStore.getState();
  const layer = s.layers.find((l) => l.id === s.activeLayerId) ?? s.layers[0];
  const d = layer.ctx.getImageData(0, 0, layer.width, layer.height).data;
  let kept = 0, cut = 0, soft = 0;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i];
    if (a > 200) kept++;
    else if (a < 20) cut++;
    else soft++;
  }
  return { kept, cut, soft, history: s.historyEntries.length, dataUrl: layer.canvas.toDataURL('image/png') };
})()`);

const { dataUrl, ...stats } = after;
console.log('after:', stats);
console.log('kept share:', (stats.kept / before.total * 100).toFixed(1) + '%');
writeFileSync(OUT_PNG, Buffer.from(dataUrl.split(',')[1], 'base64'));
console.log('preview written to', OUT_PNG);

ws.close();
process.exit(ok ? 0 : 1);
