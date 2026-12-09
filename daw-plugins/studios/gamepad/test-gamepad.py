"""Exercise the packaged Gamepad Studio FX with a simulated standard Xbox controller.

Run with Python Playwright and Chromium: python test-gamepad.py /path/to/tihulu-editor.zip
CHROMIUM_PATH optionally selects a system browser.
"""
import argparse
import json
import os
import re
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from drum_audio_checks import check_drum_audio


class Assets(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(page, origin):
    midi, project, errors = [], {}, []
    session_key = "tihulu-gamepad-studio-v1"
    page.on("pageerror", lambda error: errors.append(str(error)))

    def boot(route):
        bootstrap = {"client": "test-xbox", "revision": 1, "storage": project}
        route.fulfill(content_type="text/javascript", body="window.__TihuluBoot=" + json.dumps(bootstrap))

    def receive(route):
        packet = route.request.post_data_json
        assert packet["client"] == "test-xbox"
        midi.extend(packet.get("midi", []))
        if "storage" in packet:
            project.clear()
            project.update(packet["storage"])
        route.fulfill(json={"ok": True})

    def wait_for(condition, failure):
        end = time.monotonic() + 5
        while not condition() and time.monotonic() < end:
            page.wait_for_timeout(15)
        assert condition(), failure

    page.route("**/boot.js", boot)
    page.route("**/event", receive)
    page.add_init_script("""
        window.pad = {id:'Test Xbox',index:0,connected:true,mapping:'standard',
          axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
        Object.defineProperty(navigator,'getGamepads',{value:()=>[
          {...pad,timestamp:performance.now()},null,null,null]});
    """)
    page.goto(origin + "/gamepad-studio/index.html")
    expect(page.locator('#midi-button')).to_have_class(re.compile(r'\bready\b'))
    expect(page.locator('#connection-count')).to_contain_text("1")
    expect(page.locator('button[data-output="midi"].active')).to_have_count(1)
    assert midi == [], "Opening the editor sent MIDI"
    page.click("#start-button")
    expect(page.locator("#start-button")).to_have_text("Stop")
    page.evaluate("pad.buttons[0]={pressed:true,value:1}")
    wait_for(lambda: any(b[0] == 0x99 and b[1] == 36 and b[2] for b in midi), "Xbox A did not play kick on channel 10")
    page.evaluate("pad.buttons[0]={pressed:false,value:0}")
    wait_for(lambda: any(b[:2] == [0x89, 36] for b in midi), "Kick was never released")
    page.click("#start-button")

    # A user's explicit local route must survive host recall. Other players keep
    # their individual MIDI destinations and saved factory tunings.
    page.locator('button[data-output="internal"]').first.click()
    wait_for(lambda: session_key in project and json.loads(project[session_key])["players"][0]["output"] == "internal",
             "Edited player not saved to the project")
    page.reload()
    expect(page.locator('button[data-output="internal"].active')).to_have_count(1)
    players = json.loads(project[session_key])["players"]
    assert all(p["midiOutput"] == "tihulu-daw" for p in players)
    assert [p["output"] for p in players] == ["internal", "midi", "midi", "midi"]
    assert check_drum_audio(page) == {"voices": 23, "kits": 12}
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    with TemporaryDirectory() as folder, ZipFile(args.archive) as archive:
        archive.extractall(folder)
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Assets, directory=folder))
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                run(browser.new_page(), f"http://127.0.0.1:{server.server_port}")
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
    print("PASS packaged Gamepad FX: Xbox A, DAW MIDI, idle silence, controller release and per-player recall.")
