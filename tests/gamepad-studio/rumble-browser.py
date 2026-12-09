#!/usr/bin/env python3
"""Exercise controller rumble through the Gamepad Studio UI and its real input polling."""
import argparse
import math
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Assets(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        target = Path(super().translate_path(path))
        camera = Path(self.directory) / "camera"
        if target.is_relative_to(camera) and not camera.is_dir():
            return str(Path(self.directory) / "gesture-player" / target.relative_to(camera))
        return str(target)

    def log_message(self, *_):
        pass


def check(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.gamepads = [];
        window.motorCalls = [];
        window.attachPad = index => {
            const pad = {
                id: 'Xbox test pad ' + index, index, connected: true, mapping: 'standard',
                axes: [0,0,0,0], buttons: Array.from({length:17}, () => ({pressed:false,value:0})),
                timestamp: performance.now(), vibrationActuator: null
            };
            window.gamepads[index] = pad;
        };
        window.addMotor = (index, reject = false) => {
            window.gamepads[index].vibrationActuator = {
                effects: ['dual-rumble'],
                playEffect: async (type, options) => {
                    window.motorCalls.push({index,type, ...options});
                    if (reject) throw new DOMException('Denied by fixture', 'NotAllowedError');
                    return 'complete';
                },
                reset: async () => 'complete'
            };
        };
        window.press = (index, button, down) => {
            const pad = window.gamepads[index];
            pad.buttons[button] = {pressed:down, value:down ? 1 : 0};
            pad.timestamp = performance.now();
        };
        Object.defineProperty(navigator, 'getGamepads', {value: () => window.gamepads});
    """)
    page.goto(url)
    page.locator("#rumble summary").click()
    test_button = page.locator('#rumble button[data-word="8"]')
    status = page.locator("#rumble-result")
    enabled = page.locator('#rumble input[name="enabled"]')
    p1 = page.locator('#rumble input[name="slot"][value="0"]')
    p2 = page.locator('#rumble input[name="slot"][value="1"]')

    # Before Play and with automatic vibration disabled, the test must diagnose missing hardware.
    expect(enabled).not_to_be_checked()
    test_button.click()
    expect(status).to_contain_text("P1 · No controller available.")
    page.evaluate("attachPad(2)")
    expect(page.locator("#connection-count")).to_have_text("1/4 connected")
    test_button.click()
    expect(status).to_contain_text("P1 · Controller detected. No supported vibration output")

    page.evaluate("addMotor(2)")
    test_button.click()
    expect(status).to_have_text("P1 · Browser accepted the vibration command.")
    expect(enabled).not_to_be_checked()
    call = page.evaluate("motorCalls.at(-1)")
    assert call["index"] == 2 and call["type"] == "dual-rumble" and call["duration"] == 550, call
    assert call["strongMagnitude"] == call["weakMagnitude"] == .8, call

    # A live physical P1 drum hit belongs to P1 even when only P2 is selected for shared/test output.
    enabled.check()
    p1.uncheck()
    p2.check()
    page.evaluate("attachPad(5); addMotor(5)")
    expect(page.locator("#connection-count")).to_have_text("2/4 connected")
    page.click("#start-button")
    page.locator("#velocity").press("Home")
    expect(page.locator("#velocity")).to_have_value("1")
    page.evaluate("motorCalls.length = 0; press(2, 0, true)")
    page.wait_for_function("motorCalls.some(call => call.index === 2 && call.duration < 550)")
    page.evaluate("press(2, 0, false)")
    hits = page.evaluate("motorCalls")
    assert all(call["index"] == 2 for call in hits), hits
    for hit in hits:
        # MIDI velocity 1 with the default 80% intensity reaches 16.50% on the main motor.
        assert math.isclose(max(hit["strongMagnitude"], hit["weakMagnitude"]), .165039370, abs_tol=1e-8), hit

    # Maximum intensity reaches the additional motor through normal input polling.
    page.locator('#rumble input[name="gain"]').press("End")
    page.locator("#velocity").press("End")
    expect(page.locator('#rumble input[name="gain"]')).to_have_value("1")
    expect(page.locator("#velocity")).to_have_value("127")
    page.evaluate("motorCalls.length = 0; press(2, 0, true)")
    page.wait_for_function("motorCalls.some(call => call.index === 2 && call.duration === 106)")
    page.evaluate("press(2, 0, false)")
    hit = page.evaluate("motorCalls.find(call => call.index === 2 && call.duration === 106)")
    assert hit["strongMagnitude"] == 1 and math.isclose(hit["weakMagnitude"], .6), hit

    # The test targets P2 and displays the actual browser failure in the chosen language.
    page.click("#language-button")
    page.evaluate("addMotor(5, true)")
    test_button.click()
    expect(status).to_contain_text("P2 · Tarayıcı titreşimi engelledi.")
    p2.uncheck()
    test_button.click()
    expect(status).to_have_text("En az bir oyuncu seç.")
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2] / "docs")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Assets, directory=args.root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
                try:
                    check(browser.new_page(), f"http://127.0.0.1:{server.server_port}/gamepad-studio/")
                finally:
                    browser.close()
        finally:
            server.shutdown()
    print("Gamepad Studio rumble browser checks passed")
