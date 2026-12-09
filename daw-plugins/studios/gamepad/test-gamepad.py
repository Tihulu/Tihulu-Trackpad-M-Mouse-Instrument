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
    returned, subscriptions = [], []
    session_key = "tihulu-gamepad-studio-v1"
    page.on("pageerror", lambda error: errors.append(str(error)))

    def boot(route):
        bootstrap = {"client": "test-xbox", "revision": 1, "storage": project, "gamepadRumble": True}
        route.fulfill(content_type="text/javascript", body="window.__TihuluBoot=" + json.dumps(bootstrap))

    def receive(route):
        packet = route.request.post_data_json
        assert packet["client"] == "test-xbox"
        midi.extend(packet.get("midi", []))
        if "storage" in packet:
            project.clear()
            project.update(packet["storage"])
        reply = {"ok": True}
        if "rumbleChannels" in packet:
            subscriptions.append(packet["rumbleChannels"])
            reply["rumbleNotes"] = returned[:]
            returned.clear()
        route.fulfill(json=reply)

    def wait_for(condition, failure):
        end = time.monotonic() + 5
        while not condition() and time.monotonic() < end:
            page.wait_for_timeout(15)
        assert condition(), failure

    page.route("**/boot.js", boot)
    page.route("**/event", receive)
    page.add_init_script("""
        window.motorCalls = [];
        window.pads = Array.from({length:4}, (_, index) => ({
          id:'Test Xbox '+index, index, connected:true, mapping:'standard',
          axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),
          vibrationActuator:{
            playEffect(type, pulse) { motorCalls.push({index,type,...pulse}); return Promise.resolve('complete'); },
            reset() { return Promise.resolve('complete'); }
          }
        }));
        window.pad = pads[0];
        Object.defineProperty(navigator,'getGamepads',{value:()=>pads.map(p=>({...p,timestamp:performance.now()}))});
    """)
    page.goto(origin + "/gamepad-studio/index.html")
    expect(page.locator('#midi-button')).to_have_class(re.compile(r'\bready\b'))
    expect(page.locator('#connection-count')).to_contain_text("4")
    expect(page.locator('button[data-output="midi"].active')).to_have_count(1)
    assert midi == [], "Opening the editor sent MIDI"
    page.click("#start-button")
    expect(page.locator("#start-button")).to_have_text("Stop")
    page.evaluate("pad.buttons[0]={pressed:true,value:1}")
    wait_for(lambda: any(b[0] == 0x99 and b[1] == 36 and b[2] for b in midi), "Xbox A did not play kick on channel 10")
    page.evaluate("pad.buttons[0]={pressed:false,value:0}")
    wait_for(lambda: any(b[:2] == [0x89, 36] for b in midi), "Kick was never released")
    assert page.evaluate("motorCalls.length") == 0, "Factory default vibrated before opt-in"
    page.locator("#rumble summary").click()
    page.locator('#rumble [name="enabled"]').check()
    page.locator('#rumble [name="shared"]').check()
    page.locator('#rumble [name="slot"][value="2"]').check()
    page.locator('#rumble [name="listen"]').check()
    wait_for(lambda: [10, 2] in subscriptions, "Plug-in host return was never armed")
    page.evaluate("motorCalls.length=0; pad.buttons[0]={pressed:true,value:1}")
    page.wait_for_function("motorCalls.length>=2")
    local = page.evaluate("motorCalls.splice(0)")
    assert [m["index"] for m in local] == [0,2], local
    page.evaluate("pad.buttons[0]={pressed:false,value:0}")
    wait_for(lambda: midi[-1][:2] == [0x89,36], "Local drum release missing")
    before = len(midi)
    for bytes_in, expected_strength in (([0x99,36,1],1),([0x99,36,32],32),([0x91,41,1],1),([0x91,41,113],113),([0x99,36,127],127)):
        returned.append(bytes_in)
        page.wait_for_function("motorCalls.length>=2")
        calls = page.evaluate("motorCalls.splice(0)")
        assert [m["index"] for m in calls] == [0,2], calls
        expected = .8 * (.20 + .80 * expected_strength / 127)
        assert all(m["type"] == "dual-rumble" and abs(m["strongMagnitude"] - expected) < .001 for m in calls), calls
        assert all(abs(m["weakMagnitude"] - .472 * expected) < .001 for m in calls), calls
        expected_duration = 124 if bytes_in[0] == 0x91 else 94
        assert all(m["duration"] == expected_duration for m in calls), calls
    page.locator('#rumble [name="gain"]').fill("1")
    for bytes_in, strong, weak, duration in (([0x99,36,127],1,.6,106),([0x99,38,127],.6,1,59),([0x91,41,127],1,.6,140)):
        returned.append(bytes_in)
        page.wait_for_function("motorCalls.length>=2")
        calls = page.evaluate("motorCalls.splice(0)")
        assert [m["index"] for m in calls] == [0,2], calls
        assert all(abs(m["strongMagnitude"] - strong) < .001 and abs(m["weakMagnitude"] - weak) < .001
                   and m["duration"] == duration for m in calls), calls
    assert len(midi) == before, "DAW return echoed into the track"
    page.click("#start-button")
    wait_for(lambda: subscriptions[-1] == [0,0], "Stopped studio stayed subscribed")

    # A user's explicit local route must survive host recall. Other players keep
    # their individual MIDI destinations and saved factory tunings.
    page.locator('button[data-output="internal"]').first.click()
    wait_for(lambda: session_key in project and json.loads(project[session_key])["players"][0]["output"] == "internal",
             "Edited player not saved to the project")
    page.reload()
    expect(page.locator('#rumble [name="gain"]')).to_have_value("1")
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
    print("PASS packaged Gamepad FX: four Xbox slots, selective local and DAW vibration, MIDI velocity, no feedback, 23 drum voices, 12 kits and preset recall.")
