/**
 * End-to-end check: copying an image *address* and pressing Ctrl+V must load
 * that image, even when the host blocks CORS (relay path).
 */
const CDP_PORT = process.env.CDP_PORT ?? '9223';
const PAGE = process.env.PAGE_URL ?? 'http://localhost:4176/';
const IMAGE_URL = process.env.IMAGE_URL ?? 'https://www.w3schools.com/images/lamp.jpg';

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

let id = 1;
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
  const messageId = id++;
  ws.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }));
};
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    timeout: 90000,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'failed');
  return result.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: PAGE });
await new Promise((r) => setTimeout(r, 2500));

const result = await evaluate(`(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 40 && !window.__editorStore; i++) await wait(100);
  if (!window.__editorStore) return { error: 'store not ready' };

  const transfer = new DataTransfer();
  transfer.setData('text/plain', ${JSON.stringify(IMAGE_URL)});
  window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));

  for (let i = 0; i < 120; i++) {
    const state = window.__editorStore.getState();
    if (state.hasDocument && state.layers.length) {
      return {
        loaded: true,
        width: state.document.width,
        height: state.document.height,
        layer: state.layers[0].name,
        toasts: document.body.innerText.includes('Loaded image from URL'),
      };
    }
    await wait(250);
  }
  return { loaded: false };
})()`);

console.log(JSON.stringify(result, null, 2));
const pass = result.loaded === true && result.width === 32 && result.height === 32;
console.log(pass ? 'PASTE URL CHECK: PASS' : 'PASTE URL CHECK: FAIL');
ws.close();
process.exit(pass ? 0 : 1);
