import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const artifactsDir = 'C:\\Users\\Shaswatxd\\.gemini\\antigravity\\brain\\d53b28dd-f41c-4d06-8afb-ea8ef1d5e622';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(distDir, reqPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      fs.createReadStream(indexHtml).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  }
});

server.listen(4176, async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:4176', { waitUntil: 'networkidle0' });

    // Open Sample Artwork so document is loaded
    const sampleButtons = await page.$$('button');
    for (const btn of sampleButtons) {
      const text = await (await btn.getProperty('innerText')).jsonValue();
      if (text.includes('Sample Artwork')) {
        await btn.click();
        await new Promise((r) => setTimeout(r, 800));
        break;
      }
    }

    // Press 't' to activate text tool
    await page.keyboard.press('t');
    await new Promise((r) => setTimeout(r, 400));

    // Click "Edit Text..." in ToolOptionsBar
    const allBtns = await page.$$('button');
    for (const b of allBtns) {
      const txt = await (await b.getProperty('innerText')).jsonValue();
      if (txt.includes('Edit Text')) {
        await b.click();
        await new Promise((r) => setTimeout(r, 600));
        break;
      }
    }

    await page.screenshot({ path: path.join(artifactsDir, 'typography_modal_desktop.png') });
    console.log('Saved typography_modal_desktop.png');

    // Inside Typography modal, click the YouTube Bold preset!
    const presetBtns = await page.$$('button');
    for (const b of presetBtns) {
      const txt = await (await b.getProperty('innerText')).jsonValue();
      if (txt.includes('YouTube Bold')) {
        await b.click();
        await new Promise((r) => setTimeout(r, 600));
        break;
      }
    }
    await page.screenshot({ path: path.join(artifactsDir, 'typography_modal_youtube_preset.png') });
    console.log('Saved typography_modal_youtube_preset.png');

    // Click on the font picker trigger inside the modal to capture open font picker
    const modalFontPickerBtn = await page.$('.bg-pea-panel button[title*="Selected font:"]');
    if (modalFontPickerBtn) {
      await modalFontPickerBtn.click();
      await new Promise((r) => setTimeout(r, 600));
      await page.screenshot({ path: path.join(artifactsDir, 'font_picker_open.png') });
      console.log('Saved font_picker_open.png');
    }
  } catch (err) {
    console.error('Error during typography capture:', err);
  } finally {
    await browser.close();
    server.close();
  }
});
