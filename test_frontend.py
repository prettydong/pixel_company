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

            page.wait_for_selector(".story-scene-image")
            page.wait_for_selector('[data-action="open-recruit-ceo"]', state="visible", timeout=5000)
            page.locator('[data-action="open-recruit-ceo"]').first.click()

            page.wait_for_selector("[data-story-recruit-shell]", state="visible", timeout=5000)
            page.wait_for_selector('[data-recruit-nav="prev"]', state="visible", timeout=5000)
            page.wait_for_selector('[data-recruit-nav="next"]', state="visible", timeout=5000)
            page.wait_for_selector('[data-action="appoint-selected-office-character"]', state="visible", timeout=5000)
            page.wait_for_selector("[data-story-recruit-stage]", state="visible", timeout=5000)

            recruit_dots = page.locator("[data-recruit-candidate-id]").count()
            if recruit_dots < 1:
                raise AssertionError("Expected at least one recruit candidate control.")

            stage_box = page.locator("[data-story-recruit-stage]").bounding_box()
            logs.append(f"Recruit candidate controls: {recruit_dots}")
            logs.append("Recruit appoint action visible: true")
            logs.append(f"Recruit stage bounding box: {stage_box}")

            page.locator('[data-office-id="strategist"]').click()
            page.wait_for_selector('[data-task-panel-id="recruit"]', state="visible", timeout=5000)
            page.locator('[data-task-panel-id="recruit"]').first.click()
            page.wait_for_selector('[data-action="appoint-selected-office-character"]', state="visible", timeout=5000)
            logs.append("Office recruit appoint action visible: true")
            
            browser.close()
            for log in logs:
                print(log)
    except Exception as e:
        print(f"Playwright error: {e}")

if __name__ == "__main__":
    main()
