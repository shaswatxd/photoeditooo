/**
 * Loads the production app and reports runtime console errors / warnings /
 * uncaught exceptions from the first render (no interaction).
 */
const CDP_PORT = process.env.CDP_PORT ?? '9223';
const PAGE = process.env.PAGE_URL ?? 'https://photoeditooo.vercel.app/';
const WAIT_MS = Number(process.env.WAIT_MS ?? 7000);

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
const events = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    events.push({
      kind: msg.params.type,
      text: msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300),
    });
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    events.push({ kind: 'exception', text: (d.exception?.description ?? d.text ?? '').slice(0, 300) });
  }
  if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(msg.params.entry.level)) {
    events.push({ kind: `log-${msg.params.entry.level}`, text: String(msg.params.entry.text).slice(0, 300) });
  }
});

const send = (method, params = {}) => {
  const messageId = id++;
  ws.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }));
};

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Page.navigate', { url: PAGE });
await new Promise((r) => setTimeout(r, WAIT_MS));

const summary = await send('Runtime.evaluate', {
  expression: `(() => {
    const store = window.__editorStore;
    const state = store ? store.getState() : null;
    return {
      storeReady: Boolean(store),
      welcomeVisible: Boolean(state && state.isWelcomeScreen),
      layersPanel: Boolean(document.body.innerText.includes('Layers')),
      toolsDock: document.querySelectorAll('button').length,
      badge: (document.body.innerText.match(/v2\\.[01] Pro/g) || []),
    };
  })()`,
  returnByValue: true,
  awaitPromise: true,
});

console.log('page:', JSON.stringify(summary.result?.value));
console.log('console events:', events.length);
for (const e of events.slice(0, 15)) console.log(`  [${e.kind}] ${e.text}`);
ws.close();
process.exit(0);
