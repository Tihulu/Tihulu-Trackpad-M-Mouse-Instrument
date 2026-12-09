"""Exercise the shipped Pocket mixer and real WebRTC data channel in two browser contexts.

Run with Python Playwright + Chromium. CHROMIUM_PATH optionally selects a system browser.
The desktop MIDI output is a recording port. No physical MIDI or network peer is needed.
"""
import argparse
import functools
import json
import os
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class SilentHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_midi_panel(player, desktop):
    panel = player.locator("#pocket-midi-panel")
    panel.locator(":scope > summary").click()
    player.locator("#panel-part").select_option("chords")
    expect(player.locator("#panel-route")).to_contain_text("Ch 1")

    def received(packet):
        desktop.wait_for_function(
            "expected => received.some(event => event.join() === expected.join())", arg=packet)

    player.locator("#panel-brightness").press("End")
    received([0xB0, 74, 127])
    player.locator("#panel-pitch").focus()
    player.keyboard.down("Home")
    received([0xE0, 0, 0])
    player.keyboard.up("Home")
    received([0xE0, 0, 64])
    player.locator("#panel-group").select_option("custom")
    player.locator("#panel-cc").select_option("102")
    player.locator("#panel-cc-102").press("End")
    received([0xB0, 102, 127])

    for group, action, number, neighbor, neighbor_number, initial in [
        ("mellotron", "tapeWow", 17, "tapeNoise", 19, 0),
        ("strings", "bowPressure", 103, "bowPosition", 104, 0),
        ("winds", "breath", 2, "airNoise", 108, 127),
        ("synth", "filterLfo", 116, "filterLfoRate", 117, 0),
    ]:
        player.locator("#panel-group").select_option(group)
        knob = player.locator("#panel-" + action)
        other = player.locator("#panel-" + neighbor)
        knob.fill("53")
        received([0xB0, number, 53])
        other.fill("87")
        received([0xB0, neighbor_number, 87])
        desktop.evaluate("received.length = 0")
        player.locator("#panel-reset-" + action).click()
        received([0xB0, number, initial])
        expect(knob).to_have_value(str(initial))
        expect(other).to_have_value("87")
        assert desktop.evaluate("received") == [[0xB0, number, initial]]

    pedal = player.locator("#panel-sustain")
    pedal.hover()
    player.mouse.down()
    received([0xB0, 64, 127])
    player.mouse.up()
    received([0xB0, 64, 0])
    desktop.evaluate("received.length = 0")
    box = pedal.bounding_box()
    x, y = box["x"] + 4, box["y"] + box["height"] / 2
    player.mouse.move(x, y)
    player.mouse.down()
    player.mouse.move(x + 50, y)
    player.mouse.up()
    expect(player.locator("#panel-state")).to_have_text("Locked")
    received([0xB0, 64, 127])
    assert [0xB0, 64, 0] not in desktop.evaluate("received")
    player.locator("#panel-lock").click()
    received([0xB0, 64, 0])
    desktop.evaluate("received.length = 0")
    pedal.hover()
    player.mouse.wheel(0, 60)
    expect(player.locator("#panel-lock")).to_have_attribute("aria-pressed", "true")
    received([0xB0, 64, 127])
    pedal.click()
    received([0xB0, 64, 0])
    expect(player.locator("#panel-state")).to_have_text("Off")
    panel.locator(":scope > summary").click()
    desktop.evaluate("received.length = 0")


def check_host_profile(player, desktop, host_context):
    # Native StudioBridgeCheck proves the AU/VST3 callback and MIDI input source.
    # This fixture feeds that same response shape through the shipped bridge and,
    # for the phone case, the actual ordered WebRTC metadata channel.
    panel = player.locator("#pocket-midi-panel")
    panel.locator(":scope > summary").click()
    group = player.locator("#panel-group")
    group.select_option("follow")
    expect(player.locator("#panel-tapeWow")).to_be_visible()
    expect(player.locator("#panel-profile-status")).to_contain_text("Vintage Mellotron")
    assert desktop.evaluate("received") == []

    host_context["trackName"] = "Solo Flute"
    expect(player.locator("#panel-breath")).to_be_visible()
    expect(player.locator("#panel-profile-status")).to_contain_text("Solo Flute")
    group.select_option("synth")
    host_context["trackName"] = "Vintage Electric Piano"
    desktop.wait_for_function("TihuluFX.getHostContext().trackName === 'Vintage Electric Piano'")
    expect(player.locator("#panel-subOsc")).to_be_visible()
    expect(player.locator("#panel-profile-status")).to_be_hidden()
    group.select_option("follow")
    expect(player.locator("#panel-tineMix")).to_be_visible()

    host_context["trackName"] = "Track 1"
    expect(player.locator("#panel-pitch")).to_be_visible()
    expect(player.locator("#panel-tineMix")).to_have_count(0)
    host_context["programs"] = [{"channel": 1, "program": 73, "bankMSB": 0, "bankLSB": 0}]
    expect(player.locator("#panel-breath")).to_be_visible()
    expect(player.locator("#panel-profile-status")).to_contain_text("General MIDI")
    host_context["programs"] = []
    expect(player.locator("#panel-pitch")).to_be_visible()
    assert desktop.evaluate("received") == []
    group.select_option("play")
    panel.locator(":scope > summary").click()


def run(browser, origin, desktop_only):
    # On a loopback-only CI runner Chromium needs permission to enumerate the
    # local host candidate. Neither studio starts a microphone or camera here.
    desktop_context = browser.new_context(permissions=["microphone"])
    phone_context = browser.new_context(permissions=["microphone"])
    storage = {}
    retired = False
    host_context = {"trackName": "Vintage Mellotron", "programs": []}

    # Stand-in for the native track. The page uses the production bridge, including
    # its real JSON batches and project-backed localStorage API.
    def load_editor(route):
        response = route.fetch()
        boot = json.dumps({"client": "pocket-test", "revision": 1, "storage": storage,
                           "hostContext": host_context}).replace("<", "\\u003c")
        scripts = (f"<script>window.__TihuluBoot={boot}</script>"
                   '<script src="../bridge.js"></script><script src="../adapter.js"></script>')
        route.fulfill(response=response, body=response.text().replace("<head>", "<head>" + scripts))

    def event(route):
        if retired:
            route.fulfill(status=409, json={})
            return
        body = route.request.post_data_json
        assert body["client"] == "pocket-test" and body["revision"] == 1
        if "storage" in body:
            storage.clear()
            storage.update(body["storage"])
        if body["midi"]:
            desktop.evaluate("batch => received.push(...batch)", body["midi"])
        route.fulfill(json={"ok": True, "hostContext": host_context})
    desktop_context.add_init_script("window.received = []")
    desktop_context.route("**/mobile-studio/index.html", load_editor)
    desktop_context.route("**/event", event)
    desktop = desktop_context.new_page()
    phone = phone_context.new_page()
    errors = []
    for page in (desktop, phone):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(origin + "/mobile-studio/index.html")
        try:
            page.wait_for_selector('body[data-pocket-ready="true"]')
        except Exception as error:
            raise AssertionError(f"Pocket startup failed with browser errors {errors}") from error

    desktop.locator("#fx-pair-phone").click()
    expect(desktop.locator("#receiver-output")).to_have_value("tihulu-daw")
    expect(desktop.locator("#route-chords-output")).to_have_value("tihulu-daw")
    expect(desktop.locator("#tuned-chords")).to_be_checked()
    player = desktop if desktop_only else phone
    if not desktop_only:
        desktop.locator("#peer-offer").click()
        desktop.wait_for_function("document.getElementById('peer-code').value.startsWith('TM1.O.')")
        phone.locator("#mixer-open").click()
        phone.locator("#pairing > summary").click()
        phone.locator("#peer-paste").fill(desktop.locator("#peer-code").input_value())
        phone.locator("#peer-join").click()
        phone.wait_for_function("document.getElementById('peer-code').value.startsWith('TM1.A.')")
        desktop.locator("#peer-paste").fill(phone.locator("#peer-code").input_value())
        desktop.locator("#peer-accept").click()
        expect(desktop.locator("#peer-status")).to_have_text("Receiving MIDI", timeout=20000)
        phone.locator("#route-chords-mode").select_option("midi")
        phone.locator("#route-chords-output").select_option("peer-midi")
        phone.locator("#tuned-chords").check()
        phone.locator("#mixer-close").click()
    else:
        desktop.locator("#mixer-close").click()
    check_midi_panel(player, desktop)
    check_host_profile(player, desktop, host_context)
    player.locator("#scale-family").select_option("world")
    player.locator("#scale-tradition").select_option("Turkish / Ottoman")
    player.locator("#scale").select_option("tr.hicaz-a")
    pad = player.locator('[data-chord="0"]:visible').first
    pad.scroll_into_view_if_needed()
    pad.hover()
    player.mouse.down()
    desktop.wait_for_function("received.filter(([s,,v]) => (s & 240) === 144 && v).length >= 3")
    packets = desktop.evaluate("received")
    on = [(s & 15, n) for s, n, v in packets if s & 240 == 144 and v]
    assert len({ch for ch, _ in on}) == len(on), packets
    assert any(s & 240 == 224 and (lo, hi) != (0, 64) for s, lo, hi in packets), packets
    for channel, note in on:
        messages = [m for m in packets if m[0] & 15 == channel]
        note_index = next(i for i, m in enumerate(messages) if m[0] & 240 == 144 and m[1] == note)
        assert any(m[0] & 240 == 224 for m in messages[:note_index]), messages

    # Break the receiver with the phone still holding the chord.
    if desktop_only:
        player.mouse.up()
        desktop.locator("#fx-pair-phone").click()
    else:
        desktop.locator("#peer-close").click()
    desktop.wait_for_function("received.filter(([s]) => (s & 240) === 128).length >= 3")
    packets = desktop.evaluate("received")
    released = {(s & 15, n) for s, n, v in packets if s & 240 == 128 or s & 240 == 144 and v == 0}
    assert set(on) <= released, packets
    player.mouse.up()
    desktop.locator("#route-chords-mode").select_option("internal")
    desktop.locator("#mixer-close").click()
    desktop.locator("#open-pad-library").click()
    desktop.locator("#library-name").fill("DAW test chord bank")
    desktop.locator("#library-save").click()
    desktop.wait_for_function("Array.from({length:localStorage.length}, (_, i) => localStorage.getItem(localStorage.key(i))).some(v => v.includes('DAW test chord bank'))")
    desktop.wait_for_timeout(100)
    assert "DAW test chord bank" in json.dumps(storage)
    desktop.reload()
    desktop.locator("#fx-pair-phone").click()
    expect(desktop.locator("#route-chords-mode")).to_have_value("internal")
    expect(desktop.locator("#receiver-output")).to_have_value("tihulu-daw")
    assert desktop.evaluate("Array.from({length:localStorage.length}, (_, i) => localStorage.getItem(localStorage.key(i))).some(v => v.includes('DAW test chord bank'))")
    assert not desktop.locator("#peer-code").input_value()
    # The host can revoke this lease while the browser editor is still open.
    # Unloading the document releases the instrument and its hardware contexts.
    retired = True
    desktop.wait_for_url("blob:**", timeout=6000)
    expect(desktop.get_by_role("heading", name="Studio session ended")).to_be_visible()
    assert not errors, json.dumps(errors)
    print(("Played a Pocket FX editor" if desktop_only else "Paired two Pocket Studios") +
          f", received {len(on)} notes with independent bends, checked note-offs and restored the mixer and named preset.")
    desktop_context.close()
    phone_context.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--desktop-only", action="store_true", help="Exercise the local FX editor when WebRTC is unavailable")
    options = args.parse_args()
    directory = Path(__file__).resolve().parent
    resources = directory.parents[2] / "studio/Resources"
    with tempfile.TemporaryDirectory() as temp:
        web_root = Path(temp)
        (web_root / "bridge.js").symlink_to(directory.parent / "bridge.js")
        (web_root / "adapter.js").symlink_to(directory / "adapter.js")
        for name, source in (("mobile-studio", "mobile-studio"), ("camera", "gesture-player"), ("shared", "shared")):
            (web_root / name).symlink_to(resources / source, target_is_directory=True)
        server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SilentHandler, directory=temp))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                             args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                                   "--allow-loopback-in-peer-connection",
                                                   "--disable-features=WebRtcHideLocalIpsWithMdns"])
                run(browser, f"http://127.0.0.1:{server.server_port}", options.desktop_only)
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
