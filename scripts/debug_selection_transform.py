import os
from playwright.sync_api import sync_playwright

BRAIN_DIR = r"C:\Users\Shaswatxd\.gemini\antigravity\brain\1f3d9ed6-3952-4367-9ba7-3a05fad01930"
CHILD_IMG = os.path.join(BRAIN_DIR, ".user_uploaded", "media_1793804846345_cdbb50c1.jpg")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://localhost:3000/")
    page.wait_for_timeout(1000)
    page.set_input_files('input[type="file"]', CHILD_IMG)
    page.wait_for_timeout(1500)
    
    # 1. Select Rectangular Marquee tool
    page.locator('button[title*="Marquee"]').first.click()
    page.wait_for_timeout(500)
    
    # Get document position for child's face
    # In document coords, layer is at (0, 0), child's face is around (50, 150) to (250, 350)
    # Use page.evaluate to set selection directly on the store or simulate exact doc coordinates
    page.evaluate('''() => {
      const store = window.__editorStore || window.useEditorStore?.getState?.();
      // Or get screenToDoc from viewport or set selection directly
    }''')
    
    # Let's drag across the child's face in the viewport:
    # From image, child's face in screen coords is around (270, 480)
    page.mouse.move(250, 420)
    page.mouse.down()
    page.mouse.move(340, 560)
    page.mouse.up()
    page.wait_for_timeout(500)
    
    shot_sel = os.path.join(BRAIN_DIR, "debug_transform_01_selected.png")
    page.screenshot(path=shot_sel)
    print("Selection made:", shot_sel)
    
    # Right-click to see context menu
    page.mouse.click(295, 490, button="right")
    page.wait_for_timeout(600)
    shot_menu = os.path.join(BRAIN_DIR, "debug_transform_02_menu.png")
    page.screenshot(path=shot_menu)
    print("Context menu:", shot_menu)

    # Click Free Transform from menu
    free_transform_item = page.locator('text="Free Transform"').first
    if free_transform_item.is_visible():
        free_transform_item.click()
    else:
        page.keyboard.press("Control+Alt+t")
    page.wait_for_timeout(800)
    shot_t1 = os.path.join(BRAIN_DIR, "debug_transform_03_started.png")
    page.screenshot(path=shot_t1)
    print("Transform started:", shot_t1)
    
    # 3. Drag inside transform box to move to the left
    page.mouse.move(295, 490)
    page.mouse.down()
    page.mouse.move(120, 490)
    page.mouse.up()
    page.wait_for_timeout(800)
    shot_t2 = os.path.join(BRAIN_DIR, "debug_transform_04_moved.png")
    page.screenshot(path=shot_t2)
    print("Transform moved:", shot_t2)
    
    browser.close()
