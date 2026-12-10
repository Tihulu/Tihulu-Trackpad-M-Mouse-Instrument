"""Play the packaged Hand editor, record its real bridge output and run the bundled hand detector.

Run: python3 test-camera.py /path/to/tihulu-editor.zip
Requires Playwright + Chromium. CHROMIUM_PATH selects an installed browser.
The camera is a synthetic video stream and the local HTTP receiver records DAW-bound MIDI.
"""
import argparse
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


class Receiver(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/boot.js":
            boot = {"client": "test-instance", "revision": 1, "storage": self.server.storage}
            self.reply(("window.__TihuluBoot=" + json.dumps(boot)).encode(), "text/javascript")
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/event":
            self.send_error(404)
            return
        msg = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if msg.get("client") != "test-instance" or msg.get("revision") != 1:
            self.send_error(400)
            return
        if "storage" in msg:
            self.server.storage = msg["storage"]
        self.server.midi.extend(msg.get("midi", []))
        self.reply(b'{"ok":true}', "application/json")


def play(browser, server):
    context = browser.new_context(permissions=["camera"])
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    base = f"http://127.0.0.1:{server.server_port}/camera/"
    page.goto(base + "index.html")
    expect(page.locator("#port")).to_have_value("tihulu-daw")
    page.locator("#test").click()
    expect(page.locator("#test")).to_be_enabled()
    assert [144, 60, 90] in server.midi
    assert [128, 60, 0] in server.midi
    page.select_option("#output", "synth")
    expect(page.locator("#tone option")).to_have_count(52)
    page.select_option("#tone", "ney")
    page.select_option("#output", "midi")
    expect(page.locator("#toneBox")).to_be_hidden()

    page.locator("#openPresets").click()
    page.select_option("#presetGroup", "popular")
    page.select_option("#presetChoice", "cranberries-zombie")
    page.locator("#songWorkspace").click()
    expect(page.locator("#songTempo")).to_have_value("83")
    expect(page.locator("#accompanimentBpm")).to_have_value("83")
    page.locator("#freeWorkspace").click()
    expect(page.locator("#songPanel")).to_be_hidden()

    def open_score_preset():
        page.locator("#openPresets").click()
        page.select_option("#presetGroup", "world")
        page.select_option("#presetTradition", "Turkish / Anatolian")
        page.select_option("#presetScaleFilter", "tr.nihavend-song53")

    open_score_preset()
    page.locator("#loadPreset").click()
    expect(page.locator("#scale")).to_have_value("tr.nihavend-song53")
    page.locator("#openPresets").click()
    page.locator("#presetName").fill("Studio test bank")
    page.locator("#savePreset").click()
    expect(page.locator("#presetNotice")).to_contain_text("Saved")
    page.locator("#closePresets").click()
    # Let the actual bridge deliver project state, then open a fresh editor.
    for _ in range(100):
        if ("Studio test bank" in json.dumps(server.storage)
                and "tr.nihavend-song53" in server.storage.get("tihulu.handStudio.dawSetup.v1", "")):
            break
        page.wait_for_timeout(30)
    assert "Studio test bank" in json.dumps(server.storage)
    page.reload()
    expect(page.locator("#port")).to_have_value("tihulu-daw")
    expect(page.locator("#layout")).to_have_value("fingerChords")
    expect(page.locator("#scale")).to_have_value("tr.nihavend-song53")

    page.locator("#start").click()
    expect(page.locator("#status")).to_contain_text("Tracking active", timeout=90000)
    page.locator("#stop").click()
    expect(page.locator("#start")).to_be_enabled()

    open_score_preset()
    page.locator("#songWorkspace").click()
    chord = page.locator("#songFingerBank button").nth(4)
    chord.focus()
    server.midi.clear()
    page.keyboard.down("Space")
    expect(chord).to_have_attribute("data-pressed", "true")
    page.keyboard.up("Space")
    for _ in range(100):
        if len([m for m in server.midi if m[0] >> 4 == 8]) >= 2:
            break
        page.wait_for_timeout(30)
    packets = server.midi[:]
    ons = [(s & 15, note) for s, note, v in packets if s >> 4 == 9 and v]
    offs = {(s & 15, note) for s, note, v in packets if s >> 4 == 8 or (s >> 4 == 9 and v == 0)}
    assert len({channel for channel, _ in ons}) == 2 and set(ons) == offs, packets
    bends = []
    for channel, note in ons:
        position = next(i for i, m in enumerate(packets) if m[:2] == [0x90 | channel, note])
        bends.append(next(tuple(m[1:]) for m in packets[:position] if m[0] == (0xe0 | channel)))
    assert len(set(bends)) == 2 and (0, 64) not in bends, bends

    page.goto(base + "drums.html")
    expect(page.locator("#drumPort")).to_have_value("tihulu-daw")
    page.locator("#pads button").first.click()
    for _ in range(100):
        if [0x89, 36, 0] in server.midi:
            break
        page.wait_for_timeout(30)
    assert any(m[0:2] == [0x99, 36] for m in server.midi) and [0x89, 36, 0] in server.midi

    # The same editor's kit mixer and named setups belong to this DAW project.
    page.select_option("#penSurface", "kit")
    page.locator("#penEdit").click()
    page.select_option("#zoneChoice", "snare")
    page.locator("#zoneLevel").fill("50")
    page.locator("#zoneLevel").dispatch_event("change")
    page.locator("#zoneMute").check()
    page.locator("#drumDynamics").evaluate("node => node.open = true")
    page.select_option("#drumCurve", "fixed")
    page.locator("#drumFixedVelocity").fill("100")
    page.locator("#drumFixedVelocity").dispatch_event("input")
    page.locator("#penPlay").click()
    server.midi.clear()
    page.locator('[data-zone="snare"]').click()
    page.wait_for_timeout(120)
    assert not [m for m in server.midi if m[0] == 0x99 and m[2]], server.midi
    page.locator("#penEdit").click()
    page.locator("#zoneMute").uncheck()
    page.locator("#penPresetLibrary").evaluate("node => node.open = true")
    page.locator("#penKitName").fill("DAW drum kit")
    page.locator("#savePenKit").click()
    page.locator("#penPlay").click()
    page.locator('[data-zone="snare"]').click()
    for _ in range(100):
        if ([0x99, 38, 50] in server.midi and
                "DAW drum kit" in server.storage.get("tihulu.airDrums.savedKits.v1", "")):
            break
        page.wait_for_timeout(30)
    assert [0x99, 38, 50] in server.midi, server.midi
    assert "DAW drum kit" in server.storage["tihulu.airDrums.savedKits.v1"]
    page.reload()
    expect(page.locator("#drumPort")).to_have_value("tihulu-daw")
    expect(page.locator("#drumCurve")).to_have_value("fixed")
    expect(page.locator("#savedPenKit option")).to_have_count(2)
    page.locator("#penEdit").click()
    page.select_option("#zoneChoice", "snare")
    expect(page.locator("#zoneLevel")).to_have_value("50")
    expect(page.locator("#penKitSound option")).to_have_count(20)
    page.select_option("#penKitSound", "darbuka")
    page.locator("#penPlay").click()
    server.midi.clear()
    page.locator("#pads button").first.click()
    for _ in range(100):
        if [0x89, 64, 0] in server.midi:
            break
        page.wait_for_timeout(30)
    assert any(m[:2] == [0x99, 64] and m[2] for m in server.midi) and [0x89, 64, 0] in server.midi, server.midi
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    with TemporaryDirectory() as folder, ZipFile(args.archive) as archive:
        archive.extractall(folder)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Receiver, directory=folder)) as server:
            server.storage, server.midi = {}, []
            Thread(target=server.serve_forever, daemon=True).start()
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    executable_path=os.getenv("CHROMIUM_PATH"), args=[
                        "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
                    ])
                try:
                    play(browser, server)
                finally:
                    browser.close()
                    server.shutdown()
    print("Passed packaged Hand camera, tuning, channel releases, project/preset recall and drum MIDI.")
