/**
 * Opens the browser for the tests in interactions.mjs. Chrome is driven by
 * Puppeteer. Firefox and WebKit (the engine of Safari) are driven by Playwright,
 * through a page that answers to the Puppeteer calls the tests use.
 */
import puppeteer from 'puppeteer-core';
import * as playwright from 'playwright-core';
import { findBrowserExecutable } from './harness.mjs';

export async function launchBrowser(name) {
  if (name === 'chrome') {
    return puppeteer.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });
  }
  if (name !== 'firefox' && name !== 'webkit') throw new Error(`BROWSER is "${name}"; use chrome, firefox or webkit.`);
  const browser = await playwright[name].launch();
  return {
    createBrowserContext: async () => contextLikePuppeteer(browser, name),
    close: () => browser.close(),
  };
}

/** Playwright sets phone or desktop when the window is made, so it is made with the first page's size. */
function contextLikePuppeteer(browser, name) {
  let context = null;
  const pages = [];
  const self = {
    async newPage() {
      const page = pageLikePuppeteer(self, async ({ width, height, isMobile = false, hasTouch = false }) => {
        // Firefox has touch, but no phone mode.
        context ??= await browser.newContext({
          viewport: { width, height },
          hasTouch,
          ...(name === 'webkit' ? { isMobile } : {}),
          // Files from the offline copy never reach a request listener.
          serviceWorkers: 'block',
        });
        return context.newPage();
      });
      pages.push(page);
      return page;
    },
    pages: async () => pages,
    close: async () => context?.close(),
  };
  return self;
}

/** Puppeteer hands over any number of arguments, Playwright one. */
const call = (fn, args) => (typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`);

function pageLikePuppeteer(context, open) {
  let page = null;
  let timeout = 30000;
  const early = [];
  const ready = () => {
    if (!page) throw new Error('Call setViewport first.');
    return page;
  };
  const listen = (event, handler) => {
    if (event !== 'request') return page.on(event, handler);
    // Puppeteer lets a request listener decide what happens to the request.
    return page.route('**/*', (route) =>
      handler({
        url: () => route.request().url(),
        abort: (reason) => route.abort(reason),
        continue: () => route.continue(),
      })
    );
  };
  const own = {
    browserContext: () => context,
    setDefaultTimeout: (ms) => {
      timeout = ms;
      page?.setDefaultTimeout(ms);
    },
    async setViewport(viewport) {
      page = await open(viewport);
      page.setDefaultTimeout(timeout);
      for (const [event, handler] of early) await listen(event, handler);
    },
    on: (event, handler) => (page ? void listen(event, handler) : void early.push([event, handler])),
    setRequestInterception: async () => {},
    evaluate: (fn, ...args) => ready().evaluate(call(fn, args)),
    evaluateHandle: (fn, ...args) => ready().evaluateHandle(call(fn, args)),
    waitForFunction: (fn, options, ...args) => ready().waitForFunction(call(fn, args), undefined, options),
    // Puppeteer waits for the element to exist, Playwright for it to be visible.
    waitForSelector: (selector, options) => ready().waitForSelector(selector, { state: 'attached', ...options }),
    waitForFileChooser: async () => {
      const chooser = await ready().waitForEvent('filechooser');
      return { accept: (files) => chooser.setFiles(files) };
    },
    select: (selector, value) => ready().selectOption(selector, value),
    touchscreen: fingerOn(ready),
  };
  return new Proxy(own, {
    get(target, key) {
      if (key in target || key === 'then') return target[key];
      const value = ready()[key];
      return typeof value === 'function' ? value.bind(page) : value;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

/** Playwright can only tap, so a dragging finger is sent as the pointer events a touch makes. */
function fingerOn(ready) {
  const send = (type, x, y) =>
    ready().evaluate(
      ([kind, clientX, clientY]) => {
        const at = kind === 'pointerdown' ? document.elementFromPoint(clientX, clientY) : window.__finger;
        window.__finger = at;
        at.dispatchEvent(
          new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX, clientY })
        );
      },
      [type, x, y]
    );
  let last = [0, 0];
  return {
    touchStart: (x, y) => send('pointerdown', ...(last = [x, y])),
    touchMove: (x, y) => send('pointermove', ...(last = [x, y])),
    touchEnd: () => send('pointerup', ...last),
  };
}
