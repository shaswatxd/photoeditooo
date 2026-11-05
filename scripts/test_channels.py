import time
import os
from playwright.sync_api import sync_playwright

BRAIN_DIR = r"C:\Users\Shaswatxd\.gemini\antigravity\brain\1f3d9ed6-3952-4367-9ba7-3a05fad01930"
CHILD_IMG = os.path.join(BRAIN_DIR, ".user_uploaded", "media_1793804846345_cdbb50c1.jpg")

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()

        print("1. Opening photoeditooo...")
        page.goto("http://localhost:3000/", wait_until="networkidle")
        time.sleep(1.0)

        print("2. Uploading child image...")
        page.set_input_files('input[type="file"]', CHILD_IMG)
        time.sleep(1.5)

        print("3. Switching to Channels tab in Right Sidebar...")
        channels_tab = page.locator('button:has-text("Channels")')
        channels_tab.click()
        time.sleep(0.8)

        # 1. Full RGB Composite
        shot1 = os.path.join(BRAIN_DIR, "verify_channels_01_rgb.png")
        page.screenshot(path=shot1)
        print(f"Captured RGB composite: {shot1}")

        # 2. Solo Blue Channel via Row Click
        print("4. Clicking Blue channel row...")
        page.locator('[data-testid="channel-row-blue"]').click()
        time.sleep(0.8)
        shot2 = os.path.join(BRAIN_DIR, "verify_channels_02_blue.png")
        page.screenshot(path=shot2)
        print(f"Captured Blue channel: {shot2}")

        # 3. Solo Red Channel via Row Click
        print("5. Clicking Red channel row...")
        page.locator('[data-testid="channel-row-red"]').click()
        time.sleep(0.8)
        shot3 = os.path.join(BRAIN_DIR, "verify_channels_03_red.png")
        page.screenshot(path=shot3)
        print(f"Captured Red channel: {shot3}")

        # 4. Solo Green Channel via Row Click
        print("6. Clicking Green channel row...")
        page.locator('[data-testid="channel-row-green"]').click()
        time.sleep(0.8)
        shot4 = os.path.join(BRAIN_DIR, "verify_channels_04_green.png")
        page.screenshot(path=shot4)
        print(f"Captured Green channel: {shot4}")

        # 5. Hotkey Ctrl+2 -> return to RGB
        print("7. Testing Ctrl+2 shortcut to return to RGB...")
        page.keyboard.press("Control+2")
        time.sleep(0.8)
        shot5 = os.path.join(BRAIN_DIR, "verify_channels_05_rgb_restored.png")
        page.screenshot(path=shot5)
        print(f"Captured Restored RGB composite via Ctrl+2: {shot5}")

        # 6. Hotkey Ctrl+5 -> Blue channel via keyboard shortcut
        print("8. Testing Ctrl+5 shortcut to switch to Blue channel...")
        page.keyboard.press("Control+5")
        time.sleep(0.8)
        shot6 = os.path.join(BRAIN_DIR, "verify_channels_06_blue_hotkey.png")
        page.screenshot(path=shot6)
        print(f"Captured Blue channel via Ctrl+5: {shot6}")

        browser.close()
        print("All channel verifications completed successfully!")

if __name__ == "__main__":
    run()
