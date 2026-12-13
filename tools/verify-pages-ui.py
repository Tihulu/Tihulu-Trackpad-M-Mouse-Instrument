"""Exercise Performance Studio against the checked-out instrument apps, without hardware."""
import functools
import http.server
import os
from pathlib import Path
import shutil
import subprocess
import threading

import playwright
from playwright.sync_api import sync_playwright


CATALOG_URL = "https://tihulu.github.io/Tihulu-Web-Studio/"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def verify_language(page, language):
    assert page.locator('html').get_attribute('lang') == language
    assert page.locator('#workspace-heading').inner_text() == {'en': 'Workspace', 'tr': 'Çalım alanı'}[language]
    for choice in ('en', 'tr'):
        button = page.locator(f'[data-lang="{choice}"]:visible')
        assert button.count() == 1
        assert button.get_attribute('aria-pressed') == str(choice == language).lower()
    for key in ('pocket', 'hand', 'gamepad', 'piano'):
        studio = page.frame_locator(f'iframe[data-studio="{key}"]')
        studio.locator(f'html[lang="{language}"]').wait_for(state='attached')


def verify(browser, url):
    context = browser.new_context(locale='tr-TR', viewport={"width": 1440, "height": 960})
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    # GitHub Pages serves the redirect document for both legacy catalog URLs.
    page.route(CATALOG_URL + '**', lambda route: route.fulfill(status=200, content_type='text/html', body=''))
    for path in ('studios/', 'studios/index.html'):
        page.goto(url + path + '?from=bookmark#collection', wait_until='commit')
        page.wait_for_url(CATALOG_URL + '?from=bookmark#collection')
    page.goto(url)
    page.wait_for_selector('#studio-count[data-ready="true"]')
    verify_language(page, 'en')
    assert page.locator('iframe[data-studio]').count() == 4
    frames = {}
    for key in ['pocket', 'hand', 'gamepad', 'piano']:
        iframe = page.locator(f'iframe[data-studio="{key}"]')
        frame = iframe.element_handle().content_frame()
        frame.wait_for_selector(f'body[data-performance-studio="{key}"]')
        frame.evaluate('(key) => {window.verifiedStudio = key;}', key)
        frames[key] = frame
    page.click('#stage-mode')
    assert page.locator('#stage-mode').get_attribute('aria-pressed') == 'true'
    page.locator('#stage[data-layout="windows"]').wait_for()
    assert page.locator('[data-panel]').evaluate_all(
        "(panels) => panels.every(el => el.getBoundingClientRect().bottom <= innerHeight + 1)"
    )
    page.click('#stage-mode')
    page.click('#layout-windows')
    page.locator('#window-dock').wait_for()
    page.click('[data-window-activate="piano"]')
    page.click('[data-panel="piano"] [data-window-minimize]')
    assert page.locator('[data-panel="piano"]').get_attribute('data-minimized') == 'true'
    page.click('[data-window-activate="piano"]')
    page.click('[data-panel="piano"] [data-window-maximize]')
    assert page.locator('[data-panel="piano"]').get_attribute('data-maximized') == 'true'
    page.click('#window-arrange')
    page.click('#layout-focus')
    for key in frames:
        page.select_option('#focus-instrument', key)
        assert page.locator(f'[data-panel="{key}"]').get_attribute('data-featured') == 'true'
    page.click('#session-settings')
    page.fill('#session-bpm', '126')
    page.click('#apply-tempo')
    for key, selector in [('pocket','#tempo'),('hand','#accompanimentBpm'),('gamepad','#bpm')]:
        assert frames[key].input_value(selector) == '126'
    page.click('#close-settings')
    page.click('[data-lang="tr"]:visible')
    verify_language(page, 'tr')
    page.click('#layout-grid')
    for width, columns in [(390, 1), (900, 2), (1440, 2)]:
        page.set_viewport_size({"width": width, "height": 960})
        assert page.locator('#stage').evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == columns
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    for key, frame in frames.items():
        assert frame.evaluate("window.verifiedStudio") == key
    page.click('#panic')
    assert not errors, errors
    context.close()

    # A single failed studio can be retried without resetting the other three.
    context = browser.new_context(locale='tr-TR')
    page = context.new_page()
    block = "**/gamepad-studio/?performance=1*"
    page.route(block, lambda route: route.fulfill(status=503, content_type="text/html", body="<p>Offline</p>"))
    page.goto(url + '?view=stage')
    assert page.locator('#stage-mode').get_attribute('aria-pressed') == 'true'
    page.locator('#stage[data-layout="windows"]').wait_for()
    page.locator('#window-dock').wait_for()
    pocket = page.frame_locator('iframe[data-studio="pocket"]')
    pocket.locator('#trackpad-surface').wait_for()
    assert pocket.locator('[data-tab="trackpad"]').get_attribute('aria-pressed') == 'true'
    pocket.locator('#trackpad-mode').select_option('drums')
    assert pocket.locator('#trackpad-surface .trackpad-drum').count() == 16
    retry = page.locator('[data-panel="gamepad"] .redo')
    retry.wait_for(state="visible")
    piano = page.locator('iframe[data-studio="piano"]').element_handle().content_frame()
    piano.evaluate("window.patch = 'keep playing'")
    page.unroute(block)
    retry.click()
    page.wait_for_selector('#studio-count[data-ready="true"]')
    assert piano.evaluate('window.patch') == 'keep playing'
    verify_language(page, 'en')
    page.click('[data-lang="tr"]:visible')
    verify_language(page, 'tr')
    page.reload()
    page.wait_for_selector('#studio-count[data-ready="true"]')
    verify_language(page, 'tr')
    assert page.locator('a.directory').get_attribute('href') == CATALOG_URL
    assert page.evaluate("localStorage.getItem('tihulu.studios.language.v1')") == 'tr'
    page.click('[data-lang="en"]:visible')
    page.goto(url)
    page.wait_for_selector('#studio-count[data-ready="true"]')
    verify_language(page, 'en')
    context.close()


root = Path(__file__).resolve().parents[1] / "docs"
handler = functools.partial(QuietHandler, directory=str(root))
with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        engine = os.environ.get("UI_BROWSER", "chromium")
        browser_type = getattr(pw, engine)
        executable = None
        if engine == "chromium":
            executable = os.environ.get("CHROME_BIN") or shutil.which("google-chrome") or shutil.which("chromium")
        with browser_type.launch(headless=True, executable_path=executable) as browser:
            verify(browser, f"http://127.0.0.1:{server.server_port}/")
        if engine in ("chromium", "webkit"):
            driver = Path(playwright.__file__).resolve().parent / "driver"
            env = {**os.environ, "PLAYWRIGHT_MODULE": str(driver / "package")}
            if executable:
                env["CHROME_BIN"] = executable
            base = f"http://127.0.0.1:{server.server_port}/"
            checks = [("shared/meter-browser.cjs", ""),
                      ("pocket-studio/play-selection-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/helper-release-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/extra-notes-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/scale-studio-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/trackpad-fullscreen-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/trackpad-songs-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/pad-micro-browser.cjs", "mobile-studio/"),
                      ("pocket-studio/media-playback-browser.cjs", "mobile-studio/")]
            if engine == "chromium":
                checks.extend([("pocket-studio/network-clock-browser.cjs", "mobile-studio/"),
                               ("pocket-studio/computer-sequencer-browser.cjs", "mobile-studio/"),
                               ("pocket-studio/linked-score-browser.cjs", "mobile-studio/"),
                               ("camera/score-clock-browser.cjs", "camera/"),
                               ("gamepad-studio/score-clock-browser.cjs", "gamepad-studio/"),
                               ("performance-studio/ensemble-browser.cjs", ""),
                               ("performance-studio/window-browser.cjs", ""),
                               ("pocket-studio/daw-pairing-browser.cjs", "")])
            for script, path in checks:
                subprocess.run([str(driver / "node"), str(root.parent / "tests" / script),
                                base + path], env=env, check=True)
        print(f"PASS {engine}: four live panels, persistent layouts, tempo, language, mobile and independent recovery")
    server.shutdown()
