#!/usr/bin/env node
/**
 * Checks that need a real browser: keyboard focus in dialogs, and recording
 * then replaying an action on real pixels.
 *
 * Usage: npm run build && npm run test:browser
 * Set BROWSER to firefox or webkit (Safari's engine) to run them there. Once before that:
 * npx playwright-core install firefox webkit
 */
import assert from 'node:assert/strict';
import { startDistServer } from './harness.mjs';
import { launchBrowser } from './engines.mjs';

/** Only a failing check waits this long. WebKit without a graphics chip can be slow to open a photo. */
const TIMEOUT = 30000;

async function openEditor(browser, url, phone = false) {
  const page = await browser.newPage();
  page.setDefaultTimeout(TIMEOUT);
  await page.setViewport(
    phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 768 }
  );
  page.errors = [];
  page.on('pageerror', (err) => page.errors.push(err.message));
  await page.goto(url, { waitUntil: 'load' });
  await clickText(page, 'button', /^Bloom Portrait/);
  // The photo has to arrive first; the editor falls back to a drawn sample after 15 s.
  const started = Date.now();
  await page.waitForSelector('canvas.touch-none:not(.pointer-events-none)', { timeout: 25000 });
  if (process.env.TIMES) console.log(`sample open after ${Date.now() - started} ms`);
  return page;
}

async function clickText(page, selector, pattern) {
  await page.waitForFunction(
    (sel, src, flags) => {
      const re = new RegExp(src, flags);
      const el = [...document.querySelectorAll(sel)].find((e) => re.test(e.textContent.trim()) && !e.disabled);
      el?.click();
      return Boolean(el);
    },
    {},
    selector,
    pattern.source,
    pattern.flags
  );
}

async function press(page, ...keys) {
  for (const k of keys.slice(0, -1)) await page.keyboard.down(k);
  await page.keyboard.press(keys.at(-1));
  for (const k of keys.slice(0, -1).reverse()) await page.keyboard.up(k);
}

async function runCommand(page, title) {
  await press(page, 'Control', 'k');
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
}

/** A 16x16 copy of the photo canvas, once it has stopped changing. */
async function settledCanvas(page) {
  let last = null;
  for (let i = 0; i < 60; i++) {
    const now = await page.evaluate(async () => {
      // A slow browser may still have to draw the last change.
      for (let k = 0; k < 3; k++) await new Promise((r) => requestAnimationFrame(r));
      const canvas = document.querySelector('canvas.touch-none:not(.pointer-events-none)');
      const small = document.createElement('canvas');
      small.width = small.height = 16;
      const ctx = small.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 16, 16);
      return [...ctx.getImageData(0, 0, 16, 16).data].join();
    });
    if (now === last) return now;
    last = now;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('The canvas never settled');
}

/** Waits until dialogs have finished sliding in, back or out. */
async function settledDialogs(page) {
  await new Promise((r) => setTimeout(r, 500));
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-dialog-exit]') &&
      [...document.querySelectorAll('[role="dialog"]')].every((d) => d.getAnimations().every((a) => a.playState !== 'running'))
  );
}

/** Drags the header of the open dialog down by `distance` px with one finger. */
async function pullSheet(page, distance) {
  const header = await page.$('[role="dialog"] > :first-child');
  const box = await header.boundingBox();
  const x = box.x + box.width / 2;
  await page.touchscreen.touchStart(x, box.y + 20);
  for (let i = 1; i <= 8; i++) {
    await page.touchscreen.touchMove(x, box.y + 20 + (distance * i) / 8);
    await new Promise((r) => setTimeout(r, 30));
  }
  await page.touchscreen.touchEnd();
  await settledDialogs(page);
}

/** Screen point at a fraction of the photo as it is shown, and the color there. */
async function photoPoint(page, fx, fy) {
  return page.evaluate(
    (x, y) => {
      const r = document.querySelector('canvas.touch-none:not(.pointer-events-none)').getBoundingClientRect();
      return { x: r.left + r.width * x, y: r.top + r.height * y };
    },
    fx,
    fy
  );
}

async function colorAt(page, at) {
  await new Promise((r) => setTimeout(r, 200));
  return page.evaluate(async ({ x, y }) => {
    // A slow browser may still have to draw the last change.
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    const canvas = document.querySelector('canvas.touch-none:not(.pointer-events-none)');
    const r = canvas.getBoundingClientRect();
    const px = Math.round(((x - r.left) * canvas.width) / r.width);
    const py = Math.round(((y - r.top) * canvas.height) / r.height);
    return [...canvas.getContext('2d').getImageData(px, py, 1, 1).data].slice(0, 3);
  }, at);
}

/** Lets the page finish what a click or tap set off, such as selecting the number in a field. */
const afterPress = (page) => page.evaluate(() => new Promise((r) => setTimeout(r, 100)));

/** Sets a labelled field in the tool options bar. */
async function setOption(page, label, value) {
  // The bar's code can still be on its way after the photo opens.
  await page.waitForFunction(
    (text, v) => {
      const input = [...document.querySelectorAll('.tool-options-bar input')].find(
        (i) => i.getAttribute('aria-label') === text || i.closest('label')?.textContent.startsWith(text)
      );
      if (!input) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(v));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },
    {},
    label,
    value
  );
}

async function drag(page, points) {
  await page.mouse.move(points[0].x, points[0].y);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(p.x, p.y, { steps: 6 });
  await page.mouse.up();
}

/** Adds a white layer above everything, black as the paint color. */
async function whiteTopLayer(page) {
  await settledCanvas(page);
  await runCommand(page, 'new layer');
  await page.waitForFunction(() => document.activeElement?.tagName !== 'INPUT');
  await page.keyboard.press('d');
  await press(page, 'Control', 'Backspace');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas.touch-none:not(.pointer-events-none)');
    const middle = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
    return middle.every((v) => v === 255);
  });
}

const TESTS = {
  async 'a see-through stroke stays at its opacity, and the clone stamp copies by clicking Set source'(page) {
    await whiteTopLayer(page);
    const mid = await photoPoint(page, 0.5, 0.5);
    const at = (dx, dy = 0) => ({ x: mid.x + dx, y: mid.y + dy });
    assert.deepEqual(await colorAt(page, mid), [255, 255, 255]);

    await page.keyboard.press('b');
    await setOption(page, 'Size in pixels', 80);
    await setOption(page, 'Opacity', 0.5);
    // Back and forth over the same spot: used to add up to solid black.
    await drag(page, [at(-60), at(60), at(-60), at(60), at(-60)]);
    const [gray] = await colorAt(page, mid);
    assert.ok(Math.abs(gray - 128) <= 3, `50% black on white gave ${gray}`);

    await page.keyboard.press('s');
    await setOption(page, 'Opacity', 1);
    await clickText(page, 'button', /^Set source$/);
    await page.mouse.click(mid.x, mid.y);
    assert.deepEqual(await colorAt(page, at(0, 130)), [255, 255, 255]);
    await page.mouse.click(mid.x, mid.y + 130);
    const [copied] = await colorAt(page, at(0, 130));
    assert.ok(Math.abs(copied - gray) <= 2, `the copy is ${copied}, its source ${gray}`);

    await page.keyboard.press('e');
    await setOption(page, 'Size in pixels', 60);
    await press(page, 'Control', 'z');
    assert.deepEqual(await colorAt(page, at(0, 130)), [255, 255, 255], 'undo left the copy behind');
  },

  async 'the healing brush clears a mark even when the pointer moves fast'(page) {
    await whiteTopLayer(page);
    const mid = await photoPoint(page, 0.5, 0.5);
    await page.keyboard.press('b');
    await setOption(page, 'Size in pixels', 12);
    await drag(page, [{ x: mid.x - 70, y: mid.y }, { x: mid.x + 70, y: mid.y }]);
    assert.ok((await colorAt(page, mid))[0] < 20);
    await page.keyboard.press('j');
    await setOption(page, 'Size in pixels', 50);
    // Two samples only, far apart: the area between them must be healed too.
    await page.mouse.move(mid.x - 90, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x + 90, mid.y);
    await page.mouse.up();
    for (const dx of [-40, 0, 40]) {
      assert.ok((await colorAt(page, { x: mid.x + dx, y: mid.y }))[0] > 245, `a mark is left at ${dx}`);
    }
  },

  async 'the crop box is adjusted by its corner and edge, moved, and applied'(page) {
    await settledCanvas(page);
    const box = () => page.evaluate(() => window.__editorStore.getState().cropRect);
    const spot = (x, y) =>
      page.evaluate(
        (dx, dy) => {
          const { pan, zoom } = window.__editorStore.getState();
          const r = document.querySelector('canvas.touch-none:not(.pointer-events-none)').parentElement.getBoundingClientRect();
          return { x: r.left + pan.x + dx * zoom, y: r.top + pan.y + dy * zoom };
        },
        x,
        y
      );
    const near = (got, want) =>
      Object.keys(want).forEach((k) => assert.ok(Math.abs(got[k] - want[k]) <= 3, `${k} is ${got[k]}, not ${want[k]}`));
    await page.keyboard.press('c');
    const { width: w, height: h } = await box();
    await drag(page, [await spot(0, 0), await spot(200, 100)]);
    near(await box(), { x: 200, y: 100, width: w - 200, height: h - 100 });
    await drag(page, [await spot(w, h / 2), await spot(w - 300, h / 2)]);
    near(await box(), { x: 200, y: 100, width: w - 500, height: h - 100 });
    await drag(page, [await spot(w / 2, h / 2), await spot(w / 2 + 100, h / 2 - 50)]);
    near(await box(), { x: 300, y: 50, width: w - 500, height: h - 100 });
    await page.select('select[aria-label="Crop ratio"]', '1:1');
    await page.waitForFunction(() => {
      const { width, height } = window.__editorStore.getState().cropRect;
      return Math.abs(width - height) <= 1;
    });
    const kept = await box();
    await page.keyboard.press('Enter');
    await page.waitForFunction((a, b) => document.body.textContent.includes(`${a} × ${b} px`), {}, kept.width, kept.height);
  },

  async 'a selection is dragged and nudged to a new place, and a click clears it'(page) {
    await settledCanvas(page);
    const mid = await photoPoint(page, 0.5, 0.5);
    const at = (dx, dy = 0) => ({ x: mid.x + dx, y: mid.y + dy });
    const bounds = () => page.evaluate(() => window.__editorStore.getState().selectionMask.getBounds());
    const zoom = await page.evaluate(() => window.__editorStore.getState().zoom);
    await page.keyboard.press('m');
    await drag(page, [at(-50, -40), at(50, 40)]);
    const first = await bounds();
    await drag(page, [at(0), at(60, 30)]);
    const moved = await bounds();
    assert.ok(
      Math.abs(moved.x - first.x - 60 / zoom) <= 2 && Math.abs(moved.y - first.y - 30 / zoom) <= 2,
      `from ${JSON.stringify(first)} to ${JSON.stringify(moved)} at zoom ${zoom}`
    );
    assert.deepEqual([moved.width, moved.height], [first.width, first.height]);
    await press(page, 'Shift', 'ArrowLeft');
    assert.equal((await bounds()).x, moved.x - 10);
    await press(page, 'Control', 'z');
    await press(page, 'Control', 'z');
    assert.deepEqual(await bounds(), first, 'undo did not put the selection back');
    await page.mouse.click(mid.x - 200, mid.y);
    assert.equal(await bounds(), null);
  },

  async 'Quick selection grows past the brush, whichever layer is active'(page) {
    await settledCanvas(page);
    // Black square on white, then an empty layer on top, which is the active one.
    await whiteTopLayer(page);
    const mid = await photoPoint(page, 0.5, 0.5);
    await page.keyboard.press('m');
    await drag(page, [{ x: mid.x - 50, y: mid.y - 50 }, { x: mid.x + 50, y: mid.y + 50 }]);
    const square = await page.evaluate(() => window.__editorStore.getState().selectionMask.getBounds());
    await press(page, 'Alt', 'Backspace');
    await press(page, 'Control', 'd');
    await runCommand(page, 'new layer');
    await page.waitForFunction(() => document.activeElement?.tagName !== 'INPUT');
    await page.evaluate(() => window.__editorStore.getState().setActiveTool('quick-selection'));
    await setOption(page, 'Size in pixels', 60);
    await drag(page, [{ x: mid.x - 20, y: mid.y }, { x: mid.x + 20, y: mid.y }]);
    const picked = await page.evaluate(() => window.__editorStore.getState().selectionMask.getBounds());
    for (const k of ['x', 'y', 'width', 'height']) {
      assert.ok(Math.abs(picked[k] - square[k]) <= 3, `${k}: picked ${picked[k]}, square ${square[k]}`);
    }
  },

  async 'shortcuts still work after Window > Layers'(page) {
    await clickText(page, '[role="menubar"] button', /^Window$/);
    await clickText(page, '[role="menu"] button', /^Layers/);
    await page.keyboard.press('b');
    await page.waitForFunction(() => window.__editorStore.getState().activeTool === 'brush');
  },

  async 'number fields can be cleared, take a minus sign, and keep to their limits'(page) {
    await settledCanvas(page);
    const state = (read) => page.evaluate(`(${read})(window.__editorStore.getState())`);
    /** Clears the field one key at a time, then types; returns what it shows before and after leaving it. */
    const retype = async (label, scope, text) => {
      const field = await page.waitForFunction(
        (l, sc) =>
          [...document.querySelectorAll(`${sc} input[type=number]`)].find(
            (i) => i.offsetParent && (i.getAttribute('aria-label') ?? i.closest('label')?.textContent ?? '').trim().startsWith(l)
          ),
        {},
        label,
        scope
      );
      const shown = () => field.evaluate((e) => e.value);
      await field.focus();
      await page.keyboard.press('End');
      for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
      assert.equal(await shown(), '', `${label}: not empty after clearing`);
      await page.keyboard.type(text);
      const typed = await shown();
      await field.evaluate((e) => e.blur());
      return [typed, await shown()];
    };

    await page.evaluate(() => {
      const s = window.__editorStore.getState();
      s.selectLayer(s.layers.find((l) => l.name === 'Title').id);
    });
    await clickText(page, 'button', /^Info$/);
    const title = "(s) => s.layers.find((l) => l.name === 'Title')";
    assert.deepEqual(await retype('Size', 'body', '45'), ['45', '45']);
    assert.equal(await state(`(s) => (${title})(s).textData.fontSize`), 45);
    const steps = await state('(s) => s.historyEntries.length');
    assert.deepEqual(await retype('X', 'body', '-15'), ['-15', '-15']);
    assert.equal(await state('(s) => s.historyEntries.length'), steps + 1);

    await page.evaluate(() => window.__editorStore.getState().openModal('straighten'));
    assert.deepEqual(await retype('Angle in degrees', '[role="dialog"]', '-15'), ['-15', '-15']);
    assert.deepEqual(await retype('Angle in degrees', '[role="dialog"]', '90'), ['90', '45']);

    // Enter submits the form with the number just typed.
    await page.evaluate(() => window.__editorStore.getState().openModal('new-doc'));
    assert.deepEqual(await retype('Width', '[role="dialog"]', '640'), ['640', '640']);
    await retype('Height', '[role="dialog"]', '');
    await page.keyboard.press('Tab');
    const height = await page.evaluateHandle(() =>
      [...document.querySelectorAll('[role="dialog"] label')].find((l) => /^Height/.test(l.textContent)).querySelector('input')
    );
    await height.focus();
    await press(page, 'Control', 'a');
    await page.keyboard.type('480');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const { width, height: h } = window.__editorStore.getState().document;
      return width === 640 && h === 480;
    });
  },

  async 'a failed download of code loaded ahead does not reload the page'(first) {
    const page = await first.browserContext().newPage();
    const errors = [];
    let visits = 0;
    let blocked = 0;
    let tries = 0;
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('framenavigated', (frame) => frame === page.mainFrame() && visits++);
    await page.setViewport({ width: 1366, height: 768 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (/\/ToolOptionsBar-/.test(req.url()) && ++tries === 1) {
        blocked++;
        void req.abort('connectionreset');
      } else void req.continue();
    });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('[role="menubar"]'));
    for (let i = 0; i < 100 && !blocked; i++) await new Promise((r) => setTimeout(r, 100));
    // Longer than the 3 s after which the file is asked for again.
    await new Promise((r) => setTimeout(r, 4000));
    assert.deepEqual({ visits, blocked, errors }, { visits: 1, blocked: 1, errors: [] });
    await clickText(page, 'button', /^Bloom Portrait/);
    await page.waitForSelector('.tool-options-bar', { timeout: 25000 });
  },

  async 'closing the recovery dialog keeps the saved session'(first) {
    const page = await first.browserContext().newPage();
    const title = '#recovery-modal-title';
    const load = () => page.goto(url, { waitUntil: 'load' });
    const gone = () => page.waitForFunction((s) => !document.querySelector(s), { timeout: 5000 }, title);
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await load();
      await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const open = indexedDB.open('photoeditooo', 1);
            open.onupgradeneeded = () => open.result.createObjectStore('autosave');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const tx = open.result.transaction('autosave', 'readwrite');
              tx.objectStore('autosave').put(
                { version: 1, savedAt: Date.now(), name: 'kept-session', projectJson: '{}' },
                'current'
              );
              tx.oncomplete = () => {
                open.result.close();
                resolve();
              };
            };
          })
      );
      const closers = {
        'the close button': () => page.click('[role="dialog"] button[aria-label^="Close"]'),
        'a tap outside': () => page.mouse.click(8, 400),
        Escape: () => page.keyboard.press('Escape'),
      };
      for (const [name, close] of Object.entries(closers)) {
        await load();
        await page.waitForSelector(title, { timeout: 10000 }).catch(() => assert.fail(`not offered before ${name}`));
        await new Promise((r) => setTimeout(r, 300));
        await close();
        await gone();
      }
      await load();
      await page.waitForSelector(title, { timeout: 10000 }).catch(() => assert.fail('the session was deleted'));
      await clickText(page, 'button', /^Discard snapshot$/);
      await gone();
      await load();
      await new Promise((r) => setTimeout(r, 1500));
      assert.equal(await page.$(title), null, 'a discarded session is not offered again');
    } finally {
      await page.close();
    }
  },

  async 'phone: the start screen sorts templates and shows the credits'(first) {
    const page = await first.browserContext().newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#template-panel button');
    const cards = () => page.$$eval('#template-panel button', (all) => all.length);
    const everything = await cards();
    await clickText(page, '[role="tab"]', /^Profile$/);
    await page.waitForFunction((n) => document.querySelectorAll('#template-panel button').length < n, {}, everything);
    assert.equal(await cards(), 3);
    await clickText(page, '[role="tab"]', /^All$/);
    await page.waitForFunction((n) => document.querySelectorAll('#template-panel button').length === n, {}, everything);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      'the page is wider than the phone'
    );

    // The line between the two photos follows a tap.
    const compare = await (await page.$('input[aria-label^="Compare the photo"]')).boundingBox();
    await page.mouse.click(compare.x + compare.width * 0.8, compare.y + compare.height / 2);
    const split = await page.$eval('input[aria-label^="Compare the photo"]', (e) => Number(e.value));
    assert.ok(split > 70 && split < 90, `the line is at ${split}%`);

    await clickText(page, 'button', /^Credits and licences$/);
    await page.waitForFunction(() => /DINish/.test(document.querySelector('[role="dialog"]')?.textContent ?? ''));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));

    await clickText(page, '#template-panel button', /Profile Photo/);
    await page.waitForSelector('nav[aria-label="Editing sections"]', { timeout: 25000 });
  },

  async 'clicking into a number field and typing replaces the number'(page) {
    await settledCanvas(page);
    const field = '.tool-options-bar input[aria-label="Size in pixels"]';
    await page.keyboard.press('b');
    await setOption(page, 'Size in pixels', 100);
    const shown = () => page.$eval(field, (e) => e.value);
    // At the left, away from the arrows some browsers show in the field.
    const box = await (await page.$(field)).boundingBox();
    const click = () => page.mouse.click(box.x + 8, box.y + box.height / 2);
    await click();
    await afterPress(page);
    await page.keyboard.type('45');
    assert.equal(await shown(), '45');
    // Clicking again, while in the field, only moves the cursor.
    await click();
    await afterPress(page);
    await page.keyboard.type('7');
    assert.equal((await shown()).length, 3);
  },

  async 'phone: the panels open below the photo and fit the screen'(page) {
    await settledCanvas(page);
    await clickText(page, 'nav button', /^Layers$/);
    await page.waitForSelector('[role="dialog"][aria-label="Panels"]');
    await settledDialogs(page);
    const seen = await page.evaluate(() => {
      const { pan, zoom, document: doc } = window.__editorStore.getState();
      const view = document.querySelector('canvas.touch-none:not(.pointer-events-none)').parentElement.getBoundingClientRect();
      const sheet = document.querySelector('[role="dialog"]').getBoundingClientRect();
      const trash = document.querySelector('[role="dialog"] button[title="Delete layer"]').getBoundingClientRect();
      return { photo: view.top + pan.y + doc.height * zoom, sheet: sheet.top, trash: trash.right, wide: innerWidth };
    });
    assert.ok(seen.photo <= seen.sheet, `the photo ends at ${seen.photo}, the sheet starts at ${seen.sheet}`);
    assert.ok(seen.trash <= seen.wide, 'the delete button is off the screen');
    await pullSheet(page, 200);
    assert.equal(await page.$('[role="dialog"]'), null);
  },

  async 'phone: layer opacity and fill can be cleared and typed again'(page) {
    await settledCanvas(page);
    await clickText(page, 'nav button', /^Layers$/);
    await page.waitForSelector('[role="dialog"][aria-label="Panels"]');
    await settledDialogs(page);
    const layer = (key) =>
      page.evaluate((k) => {
        const { layers, activeLayerId, historyEntries } = window.__editorStore.getState();
        return { value: layers.find((l) => l.id === activeLayerId)[k], steps: historyEntries.length };
      }, key);
    for (const [name, key] of [['opacity', 'opacity'], ['fill', 'fillOpacity']]) {
      const field = `[role="dialog"] input[aria-label="Layer ${name} in percent"]`;
      const shown = () => page.$eval(field, (e) => e.value);
      const before = await layer(key);
      await page.tap(field);
      await afterPress(page);
      await page.keyboard.press('Enter');
      assert.deepEqual(await layer(key), before, `${name}: leaving the field unchanged added a history step`);

      await page.tap(field);
      await afterPress(page);
      await page.keyboard.press('Backspace');
      assert.equal(await shown(), '', `${name}: the field did not stay empty`);
      assert.equal((await layer(key)).value, before.value, `${name}: clearing the field changed the layer`);
      await page.keyboard.type('40');
      assert.equal(await shown(), '40');
      await page.keyboard.press('Enter');
      assert.deepEqual(await layer(key), { value: 0.4, steps: before.steps + 1 });
      assert.equal(await shown(), '40');
    }
  },

  async 'phone: sections show named actions, and photo actions work with a caption selected'(page) {
    const state = () =>
      page.evaluate(() => {
        const { layers, activeLayerId, activeTool, historyEntries } = window.__editorStore.getState();
        return { layer: layers.find((l) => l.id === activeLayerId).name, tool: activeTool, steps: historyEntries.length };
      });
    const actions = () => page.$$eval('[role="group"] button', (all) => all.map((b) => b.textContent.trim()));
    assert.equal(await page.$('[role="menubar"]'), null, 'the desktop menu bar is on the phone');
    assert.equal(await page.$('.tool-options-bar'), null, 'settings show before a tool is chosen');
    await settledCanvas(page);
    assert.equal((await state()).layer, 'Caption');

    // The row of looks makes the view smaller, so the photo is compared from here on.
    await clickText(page, 'nav button', /^Effects$/);
    await page.waitForSelector('[role="group"][aria-label="Looks"]');
    const before = await settledCanvas(page);
    await clickText(page, '[role="group"] button', /^Black & white$/);
    await page.waitForFunction(() => window.__editorStore.getState().historyEntries.length > 1);
    assert.equal((await state()).layer, 'Photo');
    assert.notEqual(await settledCanvas(page), before);
    await page.tap('button[aria-label="Undo"]');
    assert.equal(await settledCanvas(page), before);

    // A tool shows its settings, and Done or another section puts it away.
    await clickText(page, 'nav button', /^Draw$/);
    assert.ok((await actions()).includes('Brush'));
    await clickText(page, '[role="group"] button', /^Brush$/);
    await page.waitForSelector('.tool-options-bar');
    await clickText(page, '.tool-options-bar button', /^Done$/);
    await page.waitForFunction(() => !document.querySelector('.tool-options-bar'));
    await clickText(page, '[role="group"] button', /^Eraser$/);
    await clickText(page, 'nav button', /^Adjust$/);
    assert.equal((await state()).tool, 'move');

    // Add text makes a new one, also with a text selected.
    await page.evaluate(() => {
      const s = window.__editorStore.getState();
      s.selectLayer(s.layers.find((l) => l.name === 'Caption').id);
    });
    const count = () => page.evaluate(() => window.__editorStore.getState().layers.length);
    const layers = await count();
    await clickText(page, 'nav button', /^Add$/);
    await clickText(page, '[role="group"] button', /^Text$/);
    await page.waitForSelector('[role="dialog"] textarea');
    assert.equal(await count(), layers + 1);
    await clickText(page, '[role="dialog"] button', /^Cancel$/);
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));

    await clickText(page, 'header button', /^Save$/);
    await page.waitForSelector('[role="dialog"]');
  },

  async 'phone: a start tile opens the photo on its tool, and a look is one tap away'(first) {
    const page = await first.browserContext().newPage();
    page.setDefaultTimeout(TIMEOUT);
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: 'load' });
    const pick = async (label) => {
      await page.waitForSelector(`input[aria-label="${label}"]`);
      const [chooser] = await Promise.all([page.waitForFileChooser(), page.tap(`input[aria-label="${label}"]`)]);
      await chooser.accept(['public/stock/cherry-bowl.jpg']);
    };
    await pick('Remove object: choose a photo');
    await page.waitForFunction(() => window.__editorStore.getState().activeTool === 'remove-object');
    await page.waitForSelector('nav button[aria-pressed="true"]');
    assert.equal(await page.$eval('nav button[aria-pressed="true"]', (b) => b.textContent.trim()), 'AI');

    // The next photo, opened without a tile, starts with no tool.
    await page.tap('button[aria-label="Home"]');
    await pick('Open a photo');
    await page.waitForSelector('nav[aria-label="Editing sections"]');
    assert.equal(await page.evaluate(() => window.__editorStore.getState().activeTool), 'move');

    await clickText(page, 'nav button', /^Effects$/);
    await page.waitForSelector('[role="group"][aria-label="Looks"]');
    const whole = await page.evaluate(() => {
      const { pan, zoom, document: doc } = window.__editorStore.getState();
      const view = document.querySelector('canvas.touch-none:not(.pointer-events-none)').parentElement;
      return pan.y >= 0 && pan.y + doc.height * zoom <= view.clientHeight;
    });
    assert.ok(whole, 'the row of looks covers the photo');
    const before = await settledCanvas(page);
    await clickText(page, '[role="group"][aria-label="Looks"] button', /^Noir$/);
    await page.waitForSelector('[role="dialog"][aria-label="Looks"] button[aria-pressed="true"]');
    await clickText(page, '[role="dialog"] button', /^Apply look$/);
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.notEqual(await settledCanvas(page), before, 'the look changed nothing');
    await page.tap('button[aria-label="Undo"]');
    assert.equal(await settledCanvas(page), before);
    await page.close();
  },

  async 'phone: a saved look is offered first and opens with its settings'(first) {
    const page = await first.browserContext().newPage();
    page.setDefaultTimeout(TIMEOUT);
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => {
      const edit = { kind: 'adjustments', adjustments: { contrast: 40, saturation: -30 } };
      const look = { id: 'look-1', name: 'Rainy day', steps: [{ type: 'edit-pixels', edit, label: 'Rainy day' }] };
      localStorage.setItem('photoeditooo-actions-v1', JSON.stringify([look]));
    });
    await page.reload({ waitUntil: 'load' });
    await clickText(page, 'button', /^Bloom Portrait/);
    await page.waitForSelector('nav[aria-label="Editing sections"]');
    await clickText(page, 'nav button', /^Effects$/);
    await page.waitForSelector('[role="group"][aria-label="Looks"] button');
    assert.equal(await page.$eval('[role="group"][aria-label="Looks"] button', (b) => b.textContent.trim()), 'Rainy day');
    await clickText(page, '[role="group"][aria-label="Looks"] button', /^Rainy day$/);
    await page.waitForSelector('[role="dialog"] input[aria-label="Contrast"]');
    assert.equal(await page.$eval('[role="dialog"] input[aria-label="Contrast"]', (e) => e.value), '40');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await page.close();
  },

  async 'phone: an added photo leaves the open one in view, and Done keeps it'(page) {
    await settledCanvas(page);
    // An added photo leaves the open one in view, and Done keeps it.
    const count = () => page.evaluate(() => window.__editorStore.getState().layers.length);
    const layers = await count();
    await clickText(page, 'nav button', /^Add$/);
    const [chooser] = await Promise.all([page.waitForFileChooser(), clickText(page, '[role="group"] button', /^Photo$/)]);
    await chooser.accept(['public/stock/cherry-bowl.jpg']);
    await page.waitForFunction((n) => window.__editorStore.getState().transformState.active && window.__editorStore.getState().layers.length > n, {}, layers);
    const added = await page.evaluate(() => {
      const { layers, document: doc } = window.__editorStore.getState();
      const top = layers.at(-1);
      return { share: top.width / doc.width, middle: Math.abs(top.x * 2 + top.width - doc.width) };
    });
    assert.ok(added.share < 0.7 && added.middle <= 2, JSON.stringify(added));
    await clickText(page, '.tool-options-bar button', /^Done$/);
    await page.waitForFunction(() => !document.querySelector('.tool-options-bar'));
  },

  async 'phone: a dialog is a bottom sheet that closes when pulled down'(page) {
    await runCommand(page, 'image size');
    await page.waitForSelector('#image-size-width');
    await settledDialogs(page);
    /** Waits for the sheet to lie along the bottom of the screen; says where it is if it never does. */
    const rests = async (when) => {
      const place = () =>
        page.evaluate(() => {
          const r = document.querySelector('[role="dialog"]')?.getBoundingClientRect();
          return r && { left: r.left, right: r.right, bottom: Math.round(r.bottom) };
        });
      const resting = { left: 0, right: 390, bottom: 844 };
      for (let i = 0; i < 50 && (await place())?.bottom !== resting.bottom; i++) await new Promise((r) => setTimeout(r, 100));
      assert.deepEqual(await place(), resting, when);
    };
    await rests('the sheet should open at the bottom');

    await pullSheet(page, 40);
    await rests('a short pull should spring back');

    await pullSheet(page, 200);
    const left = await page.evaluate(() => document.querySelectorAll('[role="dialog"], [data-dialog-exit]').length);
    assert.equal(left, 0, 'the sheet, or its closing picture, is still on the page');
  },

  async 'Gaussian blur from the gallery softens the photo and undoes cleanly'(page) {
    await clickText(page, 'span', /^Photo$/);
    const original = await settledCanvas(page);
    await runCommand(page, 'gaussian blur');
    await page.waitForSelector('[role="dialog"] input[aria-valuetext="5 px"]');
    await page.focus('[role="dialog"] input[aria-valuetext="5 px"]');
    await page.keyboard.press('End');
    await page.waitForSelector('[role="dialog"] input[aria-valuetext="100 px"]');
    await clickText(page, 'button', /^Apply filter$/);
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.notEqual(await settledCanvas(page), original, 'the blur did not change the photo');
    await press(page, 'Control', 'z');
    assert.equal(await settledCanvas(page), original);
  },

  async 'typing a whole number in Image size keeps the cursor in the field'(page) {
    await runCommand(page, 'image size');
    await page.waitForSelector('#image-size-width');
    await page.click('#image-size-width');
    await press(page, 'Control', 'a');
    await page.keyboard.type('640', { delay: 40 });
    const field = await page.evaluate(() => ({
      value: document.querySelector('#image-size-width').value,
      focused: document.activeElement?.id,
    }));
    assert.deepEqual(field, { value: '640', focused: 'image-size-width' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#image-size-width'));
  },

  async 'a recorded filter plays back with the same result'(page) {
    // The sample opens with a small caption layer selected.
    await clickText(page, 'span', /^Photo$/);
    const original = await settledCanvas(page);
    await clickText(page, 'button', /^Actions$/);
    await clickText(page, 'button', /^Record$/);
    await page.waitForFunction(() => document.activeElement?.matches('[role="dialog"] input'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /Recording .*\(0\)/.test(document.body.textContent));
    await page.evaluate(() => document.activeElement?.blur());

    await press(page, 'Control', 'i');
    await page.waitForFunction(() => /Recording .*\(1\)/.test(document.body.textContent));
    await runCommand(page, 'black and white (desat');
    await page.waitForFunction(() => /Recording .*\(2\)/.test(document.body.textContent));
    const edited = await settledCanvas(page);
    assert.notEqual(edited, original, 'the edits did not change the photo');

    await clickText(page, 'button', /^Stop$/);
    await page.waitForSelector('button[aria-label="Play Action 1"]');
    await page.evaluate(() => document.activeElement?.blur());
    await press(page, 'Control', 'z');
    await press(page, 'Control', 'z');
    assert.equal(await settledCanvas(page), original, 'undo did not restore the photo');

    await page.click('button[aria-label="Play Action 1"]');
    await page.waitForFunction(() => /Played "Action 1" \(2 steps\)/.test(document.body.textContent));
    assert.equal(await settledCanvas(page), edited, 'playing the action gave a different photo');
  },

  'Levels previews while it is changed, cancels cleanly, and applies as one undo step': async (page) => {
    await whiteTopLayer(page);
    const original = await settledCanvas(page);
    const darken = async () => {
      await page.evaluate(() => document.activeElement?.blur());
      await press(page, 'Control', 'l');
      // Output white: the only handle that changes a white layer.
      await page.waitForSelector('[role="dialog"][aria-label="Levels"] [role="slider"]');
      const handle = (await page.$$('[role="dialog"][aria-label="Levels"] [role="slider"]')).at(-1);
      await handle.focus();
      for (let i = 0; i < 8; i++) await press(page, 'Shift', 'ArrowLeft');
    };
    await darken();
    assert.notEqual(await settledCanvas(page), original, 'the preview did not show');
    await page.keyboard.press('Escape');
    await settledDialogs(page);
    assert.equal(await settledCanvas(page), original, 'Cancel did not bring the photo back');

    await darken();
    // Straight away, before the full-size preview has finished.
    await clickText(page, '[role="dialog"] button', /^Apply$/);
    await page.waitForFunction(() => !document.querySelector('[role="dialog"][aria-label="Levels"]'));
    assert.notEqual(await settledCanvas(page), original, 'Apply changed nothing');
    await page.evaluate(() => document.activeElement?.blur());
    await press(page, 'Control', 'z');
    assert.equal(await settledCanvas(page), original, 'undo did not restore the photo');
  },
};

const { server, url } = await startDistServer();
const browser = await launchBrowser(process.env.BROWSER || 'chrome');
let results;

async function runTest(name, test) {
  const context = await browser.createBrowserContext();
  try {
    const page = await openEditor(context, url, name.startsWith('phone:'));
    await test(page);
    assert.deepEqual(page.errors, [], 'errors on the page');
    console.log(`[PASS] ${name}`);
    return true;
  } catch (err) {
    console.error(`[FAIL] ${name}\n  ${err.stack}`);
    if (process.env.SHOT_DIR) await (await context.pages())[0].screenshot({ path: `${process.env.SHOT_DIR}/${name.slice(0, 12)}.png` });
    return false;
  } finally {
    await context.close();
  }
}

try {
  // Each test gets its own private window. A few run side by side; all at once is
  // more than the computer can draw, and pages then time out while opening.
  const queue = Object.entries(TESTS).filter(([name]) => name.includes(process.env.ONLY ?? ''));
  results = [];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) results.push(await runTest(...next));
  };
  await Promise.all(Array.from({ length: 4 }, worker));
} finally {
  await browser.close();
  server.close();
}
process.exitCode = results.every(Boolean) ? 0 : 1;
