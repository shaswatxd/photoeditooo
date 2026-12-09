/**
 * Critical-path audit for the live editor.
 *
 * Drives the production build the way a user does: real mouse events on the
 * menu bar, the filter gallery dialog, exports (blobs captured in-page), plus
 * store-level checks for layers/blend modes/undo/redo.
 */
const CDP_PORT = process.env.CDP_PORT ?? '9223';
const PAGE = process.env.PAGE_URL ?? 'https://photoeditooo.vercel.app/';

const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('no devtools target');
}

const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let seq = 1;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === 'Page.javascriptDialogOpening') {
    send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined);
    return;
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
const send = (method, params = {}) => {
  const id = seq++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    timeout: 120000,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate failed');
  return result.result?.value;
}

/** Real mouse click on the first visible element whose trimmed text matches. */
async function mouseClickText(text, { exact = true } = {}) {
  const rect = await evaluate(`(() => {
    const want = ${JSON.stringify(text)};
    const nodes = Array.from(document.querySelectorAll('button, a, li, [role="menuitem"], [role="button"], span, div'));
    const hit = nodes.find((el) => {
      if (el.offsetParent === null) return false;
      const value = (el.textContent || '').trim();
      const ok = ${exact ? 'value === want' : 'value.includes(want)'};
      if (!ok) return false;
      const box = el.getBoundingClientRect();
      return box.width > 2 && box.height > 2;
    });
    if (!hit) return null;
    const box = hit.getBoundingClientRect();
    return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
  })()`);
  if (!rect) return false;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  return true;
}

async function canvasScreenshotHash() {
  const box = await evaluate(`(() => {
    const canvases = Array.from(document.querySelectorAll('canvas'))
      .map((c) => ({ c, r: c.getBoundingClientRect() }))
      .filter((item) => item.r.width > 200 && item.r.height > 150)
      .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
    if (!canvases.length) return null;
    const r = canvases[0].r;
    return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  })()`);
  if (!box) return null;
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 } });
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(Buffer.from(shot.data, 'base64')).digest('hex').slice(0, 12);
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: PAGE });
await sleep(3000);

// ---- instrumentation -------------------------------------------------------
await evaluate(`(() => {
  window.__auditBlobs = [];
  const originalCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (blob) => {
    if (blob instanceof Blob) window.__auditBlobs.push(blob);
    return originalCreate(blob);
  };
  HTMLAnchorElement.prototype.click = function () { /* downloads swallowed */ };
  return true;
})()`);

// ---- 1. sample project ----------------------------------------------------
const doc = await evaluate(`(async () => {
  const store = window.__editorStore;
  store.getState().loadSampleProject();
  for (let i = 0; i < 60; i++) {
    const s = store.getState();
    if (s.hasDocument && s.layers.length) {
      return { ok: true, width: s.document.width, height: s.document.height, layers: s.layers.length };
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return { ok: false };
})()`);
check('sample project loads', doc.ok === true, `${doc.width}x${doc.height}, ${doc.layers} layers`);

// ---- 2. layers ------------------------------------------------------------
const layerOps = await evaluate(`(() => {
  const store = window.__editorStore;
  const base = store.getState().layers.length;
  const created = store.getState().addLayer('Audit Layer');
  const afterAdd = store.getState().layers.length;
  store.getState().duplicateLayer(created.id);
  const afterDup = store.getState().layers.length;
  store.getState().setLayerOpacity(created.id, 0.42);
  const opacity = store.getState().layers.find((l) => l.id === created.id)?.opacity;
  store.getState().deleteLayer(created.id);
  return { base, afterAdd, afterDup, afterDelete: store.getState().layers.length, opacity };
})()`);
check('add layer', layerOps.afterAdd === layerOps.base + 1, `${layerOps.base} -> ${layerOps.afterAdd}`);
check('duplicate layer', layerOps.afterDup === layerOps.base + 2, `${layerOps.afterAdd} -> ${layerOps.afterDup}`);
check('layer opacity', Math.abs((layerOps.opacity ?? 0) - 0.42) < 0.01, `opacity=${layerOps.opacity}`);
check('delete layer', layerOps.afterDelete === layerOps.base + 1, `${layerOps.afterDup} -> ${layerOps.afterDelete}`);

// ---- 3. blend modes -------------------------------------------------------
const blend = await evaluate(`(() => {
  const store = window.__editorStore;
  const modes = ['source-over','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity'];
  const s = store.getState();
  // densest layer, so the blend actually has pixels to work with
  const scored = s.layers.map((layer) => {
    const d = layer.ctx.getImageData(0, 0, Math.min(layer.width, 200), Math.min(layer.height, 200)).data;
    let opaque = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) opaque++;
    return { layer, opaque };
  }).sort((a, b) => b.opaque - a.opaque);
  const target = scored[0].layer;
  const applied = [];
  for (const mode of modes) {
    try {
      store.getState().setLayerBlendMode(target.id, mode);
      const current = store.getState().layers.find((l) => l.id === target.id);
      if (current && current.blendMode === mode) applied.push(mode);
    } catch (error) {
      return { applied, error: String(error.message || error), layer: target.name };
    }
  }
  store.getState().setLayerBlendMode(target.id, 'source-over');
  return { applied, total: modes.length, layer: target.name };
})()`);
check('all 16 blend modes apply', blend.applied?.length === blend.total, `${blend.applied?.length}/${blend.total} on "${blend.layer}"`);

await sleep(800);
const shotNormal = await canvasScreenshotHash();
await evaluate(`(() => {
  const store = window.__editorStore;
  const s = store.getState();
  // Blending the bottom-most layer has nothing beneath it to blend with, so the
  // composite cannot change. Pick the most opaque layer that sits above it.
  const bottom = s.layers[0]; // layers are stored bottom-first
  const scored = s.layers.filter((layer) => layer !== bottom && layer.ctx).map((layer) => {
    const d = layer.ctx.getImageData(0, 0, layer.width, layer.height).data;
    let opaque = 0;
    for (let i = 3; i < d.length; i += 4 * 61) if (d[i] > 200) opaque++;
    return { layer, opaque };
  }).sort((a, b) => b.opaque - a.opaque);
  store.getState().setLayerBlendMode(scored[0].layer.id, 'multiply');
  return true;
})()`);
await sleep(800);
const shotMultiply = await canvasScreenshotHash();
check('blend mode changes composite', Boolean(shotNormal) && shotNormal !== shotMultiply, `${shotNormal} -> ${shotMultiply}`);

// ---- 4. filter gallery ----------------------------------------------------
const layerHash = (layerId) => evaluate(`(() => {
  const s = window.__editorStore.getState();
  const layer = s.layers.find((l) => l.id === ${JSON.stringify(layerId)}) || s.layers.find((l) => l.id === s.activeLayerId) || s.layers[0];
  const d = layer.ctx.getImageData(0, 0, layer.width, layer.height).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 997) sum = (sum + d[i] * (i % 31 + 1)) % 2147483647;
  return sum;
})()`);

// make sure the filter target is an unlocked raster layer
const filterTarget = await evaluate(`(() => {
  const store = window.__editorStore;
  const s = store.getState();
  const layer = s.layers.find((l) => !l.locked && l.type === 'raster' && !l.isGroup) || s.layers.find((l) => !l.locked);
  store.setState({ activeLayerId: layer.id });
  return { id: layer.id, name: layer.name, locked: layer.locked };
})()`);

const hashBeforeFilter = await layerHash(filterTarget.id);
await evaluate(`(() => { window.__editorStore.getState().openModal('filter-gallery'); return true; })()`);
await sleep(900);
const pickedFilter = await mouseClickText('Gaussian blur');
await sleep(500);
const appliedFilter = await mouseClickText('Apply filter');
await sleep(3000);
const hashAfterFilter = await layerHash(filterTarget.id);
check('filter gallery: pick filter', pickedFilter === true, `target layer ${filterTarget.name}`);
check('filter gallery: apply', appliedFilter === true, 'clicked "Apply Filter"');
check('filter modifies pixels', hashBeforeFilter !== hashAfterFilter, `${hashBeforeFilter} -> ${hashAfterFilter}`);

// close dialog if still open
await mouseClickText('Close');

// ---- 5. undo / redo -------------------------------------------------------
await evaluate(`(() => { window.__editorStore.getState().undo(); return true; })()`);
await sleep(800);
const hashAfterUndo = await layerHash(filterTarget.id);
await evaluate(`(() => { window.__editorStore.getState().redo(); return true; })()`);
await sleep(800);
const hashAfterRedo = await layerHash(filterTarget.id);
check('undo restores pixels', hashAfterUndo === hashBeforeFilter, `${hashAfterFilter} -> ${hashAfterUndo}`);
check('redo re-applies', hashAfterRedo === hashAfterFilter, `${hashAfterUndo} -> ${hashAfterRedo}`);

// ---- 6. exports -----------------------------------------------------------
async function exportVia(label) {
  await evaluate(`(() => { window.__auditBlobs.length = 0; return true; })()`);
  const opened = await mouseClickText('File');
  await sleep(500);
  await mouseClickText('Quick export');
  await sleep(400);
  const clicked = await mouseClickText(label);
  await sleep(2600);
  const info = await evaluate(`(async () => {
    const blob = window.__auditBlobs[window.__auditBlobs.length - 1];
    if (!blob) return null;
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    return { size: blob.size, type: blob.type, head: Array.from(head) };
  })()`);
  return { opened, clicked, info };
}

const isPng = (b) => b?.head?.[0] === 0x89 && b?.head?.[1] === 0x50;
const isJpeg = (b) => b?.head?.[0] === 0xff && b?.head?.[1] === 0xd8;
const isWebp = (b) => b?.head?.[0] === 0x52 && b?.head?.[8] === 0x57;
const isSvg = (b) => Boolean(b?.type?.includes('svg')) || b?.head?.[0] === 0x3c;
const isPsd = (b) => b?.head?.[0] === 0x38 && b?.head?.[1] === 0x42;

const png = await exportVia('PNG');
check('export PNG', isPng(png.info), `${png.info?.size ?? 0} bytes (menu ${png.opened}, item ${png.clicked})`);
const jpeg = await exportVia('JPEG');
check('export JPEG', isJpeg(jpeg.info), `${jpeg.info?.size ?? 0} bytes`);
const webp = await exportVia('WebP');
check('export WEBP', isWebp(webp.info), `${webp.info?.size ?? 0} bytes`);
const svg = await exportVia('SVG, keeps shapes and text');
check('export SVG', isSvg(svg.info), `${svg.info?.size ?? 0} bytes`);
const psd = await exportVia('PSD, keeps layers');
check('export PSD', isPsd(psd.info), `${psd.info?.size ?? 0} bytes`);

// ---- 7. PSD round-trip ----------------------------------------------------
// Write the exported PSD back to disk, then feed it through the real file
// input so the import path (not a synthetic drop) is what gets tested.
const psdBase64 = await evaluate(`(async () => {
  const blob = window.__auditBlobs[window.__auditBlobs.length - 1];
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
})()`);

let roundTrip = { ok: false, reason: 'no psd blob' };
if (psdBase64) {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync('.zwork/probe', { recursive: true });
  const psdPath = '.zwork/probe/audit-roundtrip.psd';
  writeFileSync(psdPath, Buffer.from(psdBase64, 'base64'));

    const beforeDoc = await evaluate(`(() => {
    const s = window.__editorStore.getState();
    return { name: s.document.name, layers: s.layers.length };
  })()`);

  // Opening a file is guarded by the unsaved-changes dialog; this check is about
  // PSD parsing, so start from a clean document.
  await evaluate(`(() => { window.__editorStore.setState({ isDirty: false }); return true; })()`);

  const { resolve: resolvePath } = await import('node:path');

  const dom = await send('DOM.getDocument', { depth: -1 });
  const input = await send('DOM.querySelector', { nodeId: dom.root.nodeId, selector: 'input[type="file"]' });
  if (!input.nodeId) {
    roundTrip = { ok: false, reason: 'file input not found' };
  } else {
    await send('DOM.setFileInputFiles', {
      nodeId: input.nodeId,
      files: [resolvePath(psdPath)],
    });
    await sleep(6000);
    const afterDoc = await evaluate(`(() => {
      const s = window.__editorStore.getState();
      return { name: s.document.name, layers: s.layers.length, width: s.document.width, height: s.document.height };
    })()`);
    roundTrip = {
      ok: afterDoc.name !== beforeDoc.name || afterDoc.layers !== beforeDoc.layers,
      before: beforeDoc,
      after: afterDoc,
    };
  }
}
check('PSD re-imports', roundTrip.ok === true, JSON.stringify(roundTrip));

// ---- summary --------------------------------------------------------------
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} critical-path checks passed`);
if (failed.length) console.log('failures:', failed.map((f) => f.name).join(', '));
ws.close();
process.exit(failed.length ? 1 : 0);
