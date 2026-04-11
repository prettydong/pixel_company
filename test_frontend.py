import sys
from playwright.sync_api import sync_playwright

def main():
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            
            logs = []
            page.on("console", lambda msg: logs.append(f"CONSOLE {msg.type}: {msg.text}"))
            page.on("pageerror", lambda exc: logs.append(f"ERROR: {exc}"))

            page.goto("http://127.0.0.1:3000", wait_until="networkidle")
            
            # Check the bounding box of the image
            box = page.locator(".story-scene-image").bounding_box()
            logs.append(f"Image bounding box: {box}")
            
            browser.close()
            for log in logs:
                print(log)
    except Exception as e:
        print(f"Playwright error: {e}")

if __name__ == "__main__":
    main()
