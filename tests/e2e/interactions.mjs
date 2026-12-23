#!/usr/bin/env node
/**
 * Checks that need a real browser: keyboard focus in dialogs, and recording
 * then replaying an action on real pixels.
 *
 * Usage: npm run build && npm run test:browser
 */
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { findBrowserExecutable, startDistServer } from './harness.mjs';

const TIMEOUT = 10000;

async function openEditor(browser, url, phone = false) {
  const page = await browser.newPage();
  page.setDefaultTimeout(TIMEOUT);
  await page.setViewport(
    phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 768 }
  );
  page.errors = [];
  page.on('pageerror', (err) => page.errors.push(err.message));
  await page.goto(url, { waitUntil: 'load' });
  await clickText(page, 'button', /sample/i);
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /^(Actions|Panels)$/.test(b.textContent.trim())));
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
    const now = await page.evaluate(() => {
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
  await new Promise((r) => setTimeout(r, 500));
}

const TESTS = {
  async 'phone: a dialog is a bottom sheet that closes when pulled down'(page) {
    await runCommand(page, 'image size');
    await page.waitForSelector('#image-size-width');
    await new Promise((r) => setTimeout(r, 500));
    const place = () =>
      page.evaluate(() => {
        const r = document.querySelector('[role="dialog"]').getBoundingClientRect();
        return { left: r.left, right: r.right, bottom: Math.round(r.bottom) };
      });
    const resting = { left: 0, right: 390, bottom: 844 };
    assert.deepEqual(await place(), resting);

    await pullSheet(page, 40);
    assert.deepEqual(await place(), resting, 'a short pull should spring back');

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
};

const { server, url } = await startDistServer();
const browser = await puppeteer.launch({
  executablePath: findBrowserExecutable(),
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
});
let results;
try {
  // Each test gets its own private window, so they can run side by side.
  results = await Promise.all(
    Object.entries(TESTS).map(async ([name, test]) => {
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
      }
    })
  );
} finally {
  await browser.close();
  server.close();
}
process.exitCode = results.every(Boolean) ? 0 : 1;
