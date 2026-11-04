const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ARTIFACT_DIR = path.resolve('C:/Users/Shaswatxd/.gemini/antigravity/brain/1f3d9ed6-3952-4367-9ba7-3a05fad01930');

(async () => {
  console.log('Launching browser to test Photopea parity features...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on('console', msg => console.log('PAGE LOG:', msg.text()));

  try {
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

    // 1. Open Sample Artwork Template
    console.log('Opening sample artwork...');
    const sampleBtn = page.locator('button:has-text("Sample Artwork Template")');
    if (await sampleBtn.isVisible()) {
      await sampleBtn.click();
    } else {
      await page.keyboard.press('Alt+H');
      await page.waitForTimeout(500);
      await page.locator('button:has-text("Sample Artwork Template")').click();
    }
    await page.waitForTimeout(1000);

    // 2. Screenshot Move Tool with Alignment & Transform controls
    console.log('Verifying Move Tool top options...');
    await page.keyboard.press('v');
    await page.waitForTimeout(500);

    const shot1Path = path.join(ARTIFACT_DIR, '16_move_tool_and_alignment_bar.png');
    await page.screenshot({ path: shot1Path });
    console.log('Saved:', shot1Path);

    // 3. Switch to Channels Tab
    console.log('Testing Channels Tab...');
    await page.locator('button:has-text("Channels")').click();
    await page.waitForTimeout(600);

    const shot2Path = path.join(ARTIFACT_DIR, '17_channels_tab_rgb_red_green_blue.png');
    await page.screenshot({ path: shot2Path });
    console.log('Saved:', shot2Path);

    // 4. Switch to Paths Tab
    console.log('Testing Paths Tab...');
    await page.locator('button:has-text("Paths")').click();
    await page.waitForTimeout(600);

    const shot3Path = path.join(ARTIFACT_DIR, '18_paths_tab_empty.png');
    await page.screenshot({ path: shot3Path });
    console.log('Saved:', shot3Path);

    // 5. Test Pen Tool (P)
    console.log('Testing Pen Tool...');
    await page.keyboard.press('p');
    await page.waitForTimeout(500);

    // Click 4 anchor points to create a bezier path
    const viewport = page.locator('div.relative.overflow-hidden.bg-pea-canvas').first();
    const box = await viewport.boundingBox();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.click(cx - 100, cy - 80);
      await page.waitForTimeout(150);
      await page.mouse.click(cx + 80, cy - 60);
      await page.waitForTimeout(150);
      await page.mouse.click(cx + 100, cy + 90);
      await page.waitForTimeout(150);
      await page.mouse.click(cx - 90, cy + 80);
      await page.waitForTimeout(150);
      // Close path
      await page.mouse.click(cx - 100, cy - 80);
      await page.waitForTimeout(500);
    }

    const shot4Path = path.join(ARTIFACT_DIR, '19_pen_tool_vector_curve.png');
    await page.screenshot({ path: shot4Path });
    console.log('Saved:', shot4Path);

    // 6. Convert Path to Selection
    console.log('Converting Path to Selection...');
    const selBtn = page.locator('button:has-text("Selection...")').first();
    if (await selBtn.isVisible()) {
      await selBtn.click();
      await page.waitForTimeout(600);
    }

    const shot5Path = path.join(ARTIFACT_DIR, '20_pen_path_to_selection_marching_ants.png');
    await page.screenshot({ path: shot5Path });
    console.log('Saved:', shot5Path);

    // 7. Right-Click on Selection -> Make Work Path (1:1 with user image!)
    console.log('Testing Make Work Path from selection context menu...');
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
      await page.waitForTimeout(500);

      const shot6Path = path.join(ARTIFACT_DIR, '21_selection_menu_make_work_path.png');
      await page.screenshot({ path: shot6Path });
      console.log('Saved:', shot6Path);

      // Click Make Work Path
      const makeWorkPathBtn = page.locator('button:has-text("Make Work Path")');
      if (await makeWorkPathBtn.isVisible()) {
        await makeWorkPathBtn.click();
        await page.waitForTimeout(600);
      }
    }

    // 8. Test Gradient Tool (G) with All Types & New Fill Layer
    console.log('Testing Gradient Tool options...');
    await page.keyboard.press('g');
    await page.waitForTimeout(500);

    // Click New Fill Layer
    const newFillBtn = page.locator('button:has-text("New Fill Layer")');
    if (await newFillBtn.isVisible()) {
      await newFillBtn.click();
      await page.waitForTimeout(600);
    }

    const shot7Path = path.join(ARTIFACT_DIR, '22_gradient_fill_layer_and_photopea_options.png');
    await page.screenshot({ path: shot7Path });
    console.log('Saved:', shot7Path);

    console.log('ALL VERIFICATION SCREENSHOTS SUCCESSFULLY CAPTURED!');
  } catch (err) {
    console.error('Error during verification:', err);
  } finally {
    await browser.close();
  }
})();
