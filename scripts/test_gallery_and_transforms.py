import os
import time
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

    # 1. Open Filter Gallery via shortcut Alt+Ctrl+F
    print("Testing Filter Gallery shortcut...")
    page.keyboard.press("Control+Alt+f")
    page.wait_for_timeout(1000)
    shot_gallery1 = os.path.join(BRAIN_DIR, "verify_filter_gallery_01.png")
    page.screenshot(path=shot_gallery1)
    print("Captured Filter Gallery modal:", shot_gallery1)

    # Click on "Pixelate / Mosaic" filter
    mosaic_btn = page.locator('button:has-text("Pixelate / Mosaic")')
    if mosaic_btn.is_visible():
        mosaic_btn.click()
        page.wait_for_timeout(500)
        shot_gallery2 = os.path.join(BRAIN_DIR, "verify_filter_gallery_02_mosaic.png")
        page.screenshot(path=shot_gallery2)
        print("Captured Mosaic preview:", shot_gallery2)

    # Click Apply Filter
    apply_btn = page.locator('button:has-text("Apply Filter")')
    if apply_btn.is_visible():
        apply_btn.click()
        page.wait_for_timeout(800)
        shot_applied = os.path.join(BRAIN_DIR, "verify_filter_gallery_03_applied.png")
        page.screenshot(path=shot_applied)
        print("Captured Applied filter on canvas:", shot_applied)

    # Undo to restore image
    page.keyboard.press("Control+z")
    page.wait_for_timeout(500)

    # 2. Test Menu Dropdowns with submenus: Edit > Transform
    print("Opening Edit menu to inspect Transform submenu...")
    edit_menu = page.locator('button:has-text("Edit")').first
    edit_menu.click()
    page.wait_for_timeout(400)
    
    # Hover over Transform
    transform_item = page.locator('button:has-text("Transform")').first
    if transform_item.is_visible():
        transform_item.hover()
        page.wait_for_timeout(400)
        shot_edit_sub = os.path.join(BRAIN_DIR, "verify_submenu_01_transform.png")
        page.screenshot(path=shot_edit_sub)
        print("Captured Transform submenu:", shot_edit_sub)

    # 3. Test Image > Image Rotation submenu
    print("Opening Image menu to inspect Image Rotation submenu...")
    image_menu = page.locator('button:has-text("Image")').first
    image_menu.click()
    page.wait_for_timeout(400)

    rotation_item = page.locator('button:has-text("Image Rotation")').first
    if rotation_item.is_visible():
        rotation_item.hover()
        page.wait_for_timeout(400)
        shot_img_sub = os.path.join(BRAIN_DIR, "verify_submenu_02_rotation.png")
        page.screenshot(path=shot_img_sub)
        print("Captured Image Rotation submenu:", shot_img_sub)

    browser.close()
    print("Verification completed successfully!")
