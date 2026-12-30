"""Exercise the actual worklet in Chromium with a browser-generated audio input."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def verify(url):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
        ])
        try:
            page = browser.new_page(viewport={"width": 1920, "height": 1080})
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.goto(url)
            page.locator("#discover").click()
            selectors = page.locator("select")
            expect(selectors).to_have_count(4)
            selectors.first.select_option(index=1)
            expect(selectors.nth(1).locator("option").nth(1)).to_have_js_property("disabled", True)
            page.locator("#start").click()
            expect(page.locator("output").first).to_contain_text("graph frame")
            expect(page.locator("#timing")).to_contain_text("FPS")
            page.locator("#stop").click()
            expect(page.locator("#stop")).to_be_disabled()
            expect(page.locator("#start")).to_be_enabled()
            assert not errors, errors
            print("PASS Chromium", browser.version, "synthetic input and worklet lifecycle")
        finally:
            browser.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            verify(f"http://127.0.0.1:{server.server_port}/")
        finally:
            server.shutdown()
