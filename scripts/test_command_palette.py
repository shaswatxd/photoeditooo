import os
from playwright.sync_api import sync_playwright

BRAIN_DIR = r"C:\Users\Shaswatxd\.gemini\antigravity\brain\1f3d9ed6-3952-4367-9ba7-3a05fad01930"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://localhost:3000/")
    page.wait_for_timeout(1000)

    # 1. Trigger Command Palette with Ctrl+K
    print("Pressing Ctrl+K to open Command Palette...")
    page.keyboard.press("Control+k")
    page.wait_for_timeout(600)
    shot_palette = os.path.join(BRAIN_DIR, "verify_command_palette_01.png")
    page.screenshot(path=shot_palette)
    print("Captured Command Palette:", shot_palette)

    # 2. Type "filter" to search commands
    print("Searching for 'filter'...")
    page.keyboard.type("filter")
    page.wait_for_timeout(400)
    shot_search = os.path.join(BRAIN_DIR, "verify_command_palette_02_search.png")
    page.screenshot(path=shot_search)
    print("Captured Command Palette search:", shot_search)

    # 3. Press Enter to launch Filter Gallery
    page.keyboard.press("Enter")
    page.wait_for_timeout(600)
    shot_action = os.path.join(BRAIN_DIR, "verify_command_palette_03_executed.png")
    page.screenshot(path=shot_action)
    print("Captured action executed:", shot_action)

    browser.close()
    print("Command Palette test completed successfully!")
