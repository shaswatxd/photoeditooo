import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TARGET_URL = 'https://photoeditooo.vercel.app';
const OUT_DIR = path.resolve('C:\\Users\\Shaswatxd\\.gemini\\antigravity\\brain\\d53b28dd-f41c-4d06-8afb-ea8ef1d5e622');

async function runAudit() {
  console.log(`Starting headless Chrome audit using ${CHROME_PATH}`);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const report = {
    desktop: { ok: false, errors: [], consoleLogs: [] },
    ios: { ok: false, errors: [], consoleLogs: [] },
    android: { ok: false, errors: [], consoleLogs: [] },
  };

  try {
    // ----------------------------------------------------
    // TEST 1: DESKTOP CHROME (1920x1080)
    // ----------------------------------------------------
    console.log('\n--- 1. Testing Desktop Chrome (1920x1080) ---');
    const pageDesktop = await browser.newPage();
    await pageDesktop.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

    pageDesktop.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error') {
        report.desktop.errors.push(text);
      } else {
        report.desktop.consoleLogs.push(text);
      }
    });
    pageDesktop.on('pageerror', (err) => {
      report.desktop.errors.push(err.message);
    });

    console.log(`Navigating to ${TARGET_URL}...`);
    await pageDesktop.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 30000 });
    await pageDesktop.waitForSelector('#root', { timeout: 10000 });

    const title = await pageDesktop.title();
    console.log(`Page title: ${title}`);

    // Check Start Screen buttons
    const stockBtn = await pageDesktop.evaluateHandle(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.find((b) => b.textContent?.includes('Stock Photos'));
    });

    if (stockBtn) {
      console.log('Found Stock Photos button on WelcomeScreen. Clicking...');
      await stockBtn.click();
      await pageDesktop.waitForSelector('[role="dialog"][aria-label="Stock Photos Search"]', { timeout: 5000 });
      console.log('Stock Photos Modal opened successfully!');

      // Type in search box
      await pageDesktop.type('input[placeholder*="Search"]', 'neon');
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const screenshotStock = path.join(OUT_DIR, 'desktop_stock_modal.png');
      await pageDesktop.screenshot({ path: screenshotStock });
      console.log(`Saved screenshot: ${screenshotStock}`);

      // Close modal
      const closeBtn = await pageDesktop.$('button[aria-label="Close"]');
      if (closeBtn) await closeBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    // Load Sample Artwork to test multi-document tabs
    console.log('Loading Sample Artwork Template...');
    const sampleBtn = await pageDesktop.evaluateHandle(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.find((b) => b.textContent?.includes('Sample Artwork Template'));
    });
    if (sampleBtn) {
      await sampleBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    // Verify Document Tabs exist
    const tabsCount = await pageDesktop.evaluate(() => {
      const tabs = document.querySelectorAll('nav[aria-label="Open documents"] [role="tab"]');
      return tabs.length;
    });
    console.log(`Open Document Tabs count: ${tabsCount}`);

    // Click "+" new document button
    const plusBtn = await pageDesktop.$('button[aria-label="New Document"]');
    if (plusBtn) {
      console.log('Clicking "+" New Document tab button...');
      await plusBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 800));

      // Submit new document by clicking Create button
      const createBtn = await pageDesktop.evaluateHandle(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        return btns.find((b) => b.textContent?.trim() === 'Create' || b.textContent?.includes('Create'));
      });
      if (createBtn) {
        console.log('Found Create button. Submitting new document...');
        await createBtn.click();
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    const multiTabsCount = await pageDesktop.evaluate(() => {
      const tabs = document.querySelectorAll('nav[aria-label="Open documents"] [role="tab"]');
      return tabs.length;
    });
    console.log(`Multi-document tabs count after creating new document: ${multiTabsCount}`);

    const screenshotDesktop = path.join(OUT_DIR, 'desktop_multi_tabs.png');
    await pageDesktop.screenshot({ path: screenshotDesktop });
    console.log(`Saved screenshot: ${screenshotDesktop}`);

    report.desktop.ok = multiTabsCount >= 2 && report.desktop.errors.length === 0;
    await pageDesktop.close();

    // ----------------------------------------------------
    // TEST 2: iOS SAFARI (iPhone 14 Pro: 393x852)
    // ----------------------------------------------------
    console.log('\n--- 2. Testing iOS Safari (iPhone 14 Pro: 393x852) ---');
    const pageIOS = await browser.newPage();
    await pageIOS.setViewport({
      width: 393,
      height: 852,
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    await pageIOS.setUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
    );

    pageIOS.on('console', (msg) => {
      if (msg.type() === 'error') report.ios.errors.push(msg.text());
    });
    pageIOS.on('pageerror', (err) => {
      report.ios.errors.push(err.message);
    });

    await pageIOS.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 30000 });
    await pageIOS.waitForSelector('#root', { timeout: 10000 });

    // Check no horizontal scrollbar / overflow
    const iosOverflow = await pageIOS.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    console.log(`iOS viewport overflow: ${iosOverflow ? 'YES (BUG)' : 'NO (PERFECT)'}`);

    // Click Stock Photos on Mobile
    const mobileStockBtn = await pageIOS.evaluateHandle(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.find((b) => b.textContent?.includes('Stock Photos'));
    });
    if (mobileStockBtn) {
      await mobileStockBtn.click();
      await pageIOS.waitForSelector('[role="dialog"][aria-label="Stock Photos Search"]', { timeout: 5000 });
      console.log('Stock Photos modal opened on iOS viewport!');

      // Check mobile 2-col grid
      const gridCols = await pageIOS.evaluate(() => {
        const grid = document.querySelector('[role="dialog"] .grid');
        return grid ? window.getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
      });
      console.log(`Stock photo mobile grid column count: ${gridCols}`);

      const screenshotIOSStock = path.join(OUT_DIR, 'ios_stock_modal.png');
      await pageIOS.screenshot({ path: screenshotIOSStock });
      console.log(`Saved screenshot: ${screenshotIOSStock}`);

      const closeBtn = await pageIOS.$('button[aria-label="Close"]');
      if (closeBtn) await closeBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const screenshotIOS = path.join(OUT_DIR, 'ios_welcome_screen.png');
    await pageIOS.screenshot({ path: screenshotIOS });
    console.log(`Saved screenshot: ${screenshotIOS}`);

    report.ios.ok = !iosOverflow && report.ios.errors.length === 0;
    await pageIOS.close();

    // ----------------------------------------------------
    // TEST 3: ANDROID CHROME (Pixel 7: 412x915)
    // ----------------------------------------------------
    console.log('\n--- 3. Testing Android Chrome (Pixel 7: 412x915) ---');
    const pageAndroid = await browser.newPage();
    await pageAndroid.setViewport({
      width: 412,
      height: 915,
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
    });
    await pageAndroid.setUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
    );

    pageAndroid.on('console', (msg) => {
      if (msg.type() === 'error') report.android.errors.push(msg.text());
    });
    pageAndroid.on('pageerror', (err) => {
      report.android.errors.push(err.message);
    });

    await pageAndroid.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 30000 });
    await pageAndroid.waitForSelector('#root', { timeout: 10000 });

    const androidOverflow = await pageAndroid.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    console.log(`Android viewport overflow: ${androidOverflow ? 'YES (BUG)' : 'NO (PERFECT)'}`);

    // Load sample project on Android
    const androidSampleBtn = await pageAndroid.evaluateHandle(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.find((b) => b.textContent?.includes('Sample Artwork Template'));
    });
    if (androidSampleBtn) {
      await androidSampleBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    // Verify Document Tabs touch targets
    const touchTargetCheck = await pageAndroid.evaluate(() => {
      const tabs = document.querySelectorAll('nav[aria-label="Open documents"] [role="tab"]');
      const results = [];
      for (const t of tabs) {
        const rect = t.getBoundingClientRect();
        results.push({ height: rect.height, width: rect.width });
      }
      return results;
    });
    console.log('Android tab touch target dimensions:', JSON.stringify(touchTargetCheck));

    const screenshotAndroid = path.join(OUT_DIR, 'android_editor.png');
    await pageAndroid.screenshot({ path: screenshotAndroid });
    console.log(`Saved screenshot: ${screenshotAndroid}`);

    report.android.ok = !androidOverflow && report.android.errors.length === 0;
    await pageAndroid.close();

  } catch (err) {
    console.error('Audit failed with error:', err);
  } finally {
    await browser.close();
  }

  console.log('\n=== FINAL AUDIT RESULTS ===');
  console.log(JSON.stringify(report, null, 2));
}

runAudit();
