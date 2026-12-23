#!/usr/bin/env node
/**
 * Automated visual regression suite for PhotoEditooo (desktop + mobile).
 *
 * Usage:
 *   npm run build && npm run test:visual           # compare against baselines
 *   npm run build && npm run test:visual:update    # create/update baselines
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { compareRgbaBuffers } from './visualDiff.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(ROOT, 'dist');
const BASELINE_DIR = path.join(__dirname, 'visual-baselines');
const DIFF_DIR = path.join(__dirname, 'visual-diffs');

const UPDATE_MODE = process.argv.includes('--update');
const thresholdArg = process.argv.find((a) => a.startsWith('--threshold='));
const MAX_DIFF_PERCENT = thresholdArg ? Number(thresholdArg.split('=')[1]) : 0.75;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge executable found. Set CHROME_PATH to run visual regression tests.');
}

function startDistServer() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html not found. Run `npm run build` first.');
  }
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url || '/').split('?')[0];
      // Vercel adds its analytics script on the live site only.
      if (reqUrl.startsWith('/_vercel/')) {
        res.writeHead(200, { 'Content-Type': 'text/javascript' });
        res.end();
        return;
      }
      let filePath = path.join(DIST_DIR, reqUrl === '/' ? 'index.html' : reqUrl);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function decodePngInPage(page, pngBuffer) {
  const b64 = pngBuffer.toString('base64');
  return page.evaluate(async (dataUrl) => {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    return { width: img.width, height: img.height, data: Array.from(data) };
  }, `data:image/png;base64,${b64}`);
}

const SCENARIOS = [
  { name: 'welcome-desktop', width: 1366, height: 768, openSample: false },
  { name: 'welcome-mobile', width: 390, height: 844, openSample: false },
  { name: 'editor-desktop', width: 1366, height: 768, openSample: true },
  { name: 'editor-mobile', width: 390, height: 844, openSample: true },
];

async function run() {
  fs.mkdirSync(BASELINE_DIR, { recursive: true });
  const executablePath = findBrowserExecutable();
  const { server, url } = await startDistServer();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  let failures = 0;

  try {
    for (const scenario of SCENARIOS) {
      const page = await browser.newPage();
      await page.setViewport({ width: scenario.width, height: scenario.height, deviceScaleFactor: 1 });
      const consoleErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      await page.goto(url, { waitUntil: 'networkidle0' });
      await page.evaluate(() => document.fonts.ready);

      if (scenario.openSample) {
        // Click "Try a sample photo" button on welcome screen
        await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const sampleBtn = buttons.find((b) => /sample/i.test(b.textContent || ''));
          if (sampleBtn) sampleBtn.click();
        });
        await page.waitForSelector('canvas', { timeout: 10000 });
        await new Promise((r) => setTimeout(r, 600));
      } else {
        await new Promise((r) => setTimeout(r, 300));
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      if (overflow) {
        console.error(`[FAIL] ${scenario.name}: horizontal overflow detected`);
        failures++;
      }
      if (consoleErrors.length > 0) {
        console.error(`[FAIL] ${scenario.name}: console errors:\n  ${consoleErrors.join('\n  ')}`);
        failures++;
      }

      const screenshot = Buffer.from(await page.screenshot({ type: 'png' }));
      const baselinePath = path.join(BASELINE_DIR, `${scenario.name}.png`);

      if (UPDATE_MODE || !fs.existsSync(baselinePath)) {
        fs.writeFileSync(baselinePath, screenshot);
        console.log(`[BASELINE] Saved ${scenario.name}.png (${scenario.width}x${scenario.height})`);
      } else {
        const baselineBuf = fs.readFileSync(baselinePath);
        const [baseDec, actDec] = await Promise.all([
          decodePngInPage(page, baselineBuf),
          decodePngInPage(page, screenshot),
        ]);
        const diff = compareRgbaBuffers(
          new Uint8ClampedArray(baseDec.data),
          new Uint8ClampedArray(actDec.data),
          baseDec.width,
          baseDec.height
        );
        if (diff.mismatchPercent > MAX_DIFF_PERCENT) {
          fs.mkdirSync(DIFF_DIR, { recursive: true });
          fs.writeFileSync(path.join(DIFF_DIR, `${scenario.name}.actual.png`), screenshot);
          console.error(
            `[FAIL] ${scenario.name}: ${diff.mismatchPercent.toFixed(3)}% pixels differ (limit ${MAX_DIFF_PERCENT}%)`
          );
          failures++;
        } else {
          console.log(
            `[PASS] ${scenario.name}: ${diff.mismatchPercent.toFixed(3)}% diff (0 console errors, no overflow)`
          );
        }
      }

      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures > 0) {
    console.error(`\nVisual regression failed with ${failures} issue(s).`);
    process.exit(1);
  }
  console.log('\nAll visual regression scenarios passed!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
