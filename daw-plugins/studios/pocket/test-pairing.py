"""Exercise the shipped Pocket mixer and real WebRTC data channel in two browser contexts.

Run with Python Playwright + Chromium. CHROMIUM_PATH optionally selects a system browser.
The desktop MIDI output is a recording port. No physical MIDI or network peer is needed.
"""
import argparse
import base64
import functools
import json
import os
import re
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class SilentHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_trackpad_guides(page):
    page.locator('[data-tab="trackpad"]').click()
    guide = page.locator("#play-guide")
    for mode, instruction in [
        ("fretted", "Touch a note and slide across the scale."),
        ("fretless", "Slide right to raise the pitch, or left to lower it."),
        ("drums", "Tap with several fingers to play the kit."),
    ]:
        page.locator("#trackpad-mode").select_option(mode)
        expect(guide).to_contain_text(instruction)

    page.locator("#trackpad-mode").select_option("fretted")
    page.locator("#trackpad-vibrato").uncheck()
    expect(guide).not_to_contain_text("Slide up from where you touched")
    page.locator("#lang").click()
    expect(guide).to_contain_text("Bir notaya dokun ve dizinin sesleri arasında kaydır.")
    page.locator("#trackpad-vibrato").check()
    expect(guide).to_contain_text("Vibratoyu artırmak için")
    page.locator("#lang").click()

    page.locator('[data-tab="chords"]').click()
    chord_guide = guide.inner_text()
    panel = page.locator("#pocket-midi-panel")
    panel.locator(":scope > summary").click()
    page.locator("#panel-part").select_option("trackpad")
    page.locator("#panel-lowest").select_option("48")
    expect(page.locator("#trackpad-note-low")).to_have_value("48")
    expect(guide).to_have_text(chord_guide)
    page.locator("#panel-reset-range").click()
    page.locator("#panel-part").select_option("auto")
    panel.locator(":scope > summary").click()
    print("Trackpad guides follow fretted, fretless, drums, vibrato and language; shared-panel ranges preserve the active chord guide.")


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


def check_system_midi(page, instrument):
    """Drive the shipped mixer against a recording host-device transport."""
    page.locator("#fx-daw-pair").click()
    expect(page.locator("#daw-pairing")).to_have_attribute("open", "")
    page.locator("#daw-system-pair").click()
    expect(page.locator("#daw-system-pair")).to_be_enabled()
    assert instrument["setup_requests"] == 1
    destination = page.locator("#daw-output")
    channel = page.locator("#daw-channel")
    destination.select_option("tihulu-daw")
    channel.select_option("4")
    page.locator("#daw-test").click()
    page.wait_for_function("received.some(m => m.join() === '147,60,96') && received.some(m => m.join() === '131,60,0')")
    page.locator("#daw-system-midi").click()
    input_field, output_field = page.locator("#fx-midi-input"), page.locator("#fx-midi-output")
    input_field.select_option("keys")
    output_field.select_option("synth")
    page.locator("#fx-midi-connect").click()
    expect(page.locator("#fx-midi-status")).to_contain_text("Connected")
    expect(page.locator("#receiver-output")).to_have_value("tihulu-daw")
    instrument["incoming"].append([0x92, 63, 105])
    page.wait_for_function("received.some(m => m.join() === '146,63,105')")
    part = page.locator("#route-chords-output")
    destination.select_option("system-midi:synth")
    channel.select_option("5")
    page.locator("#daw-test").click()
    page.wait_for_function("hardwareSent.some(m => m.join() === '148,60,96') && hardwareSent.some(m => m.join() === '132,60,0')")
    page.evaluate("hardwareSent.length = 0")
    page.locator('[data-daw-part="chords"]').check()
    page.locator("#daw-apply").click()
    expect(part).to_have_value("system-midi:synth")
    expect(page.locator("#route-bass-output")).to_have_value("tihulu-daw")
    page.locator("#mixer-close").click()
    pad = page.locator('[data-chord="0"]:visible').first
    pad.hover()
    page.mouse.down()
    page.wait_for_function("hardwareSent.some(m => (m[0] & 240) === 144 && m[2] > 0)")
    page.mouse.up()
    page.wait_for_function("hardwareSent.some(m => (m[0] & 240) === 128)")
    assert not any(m[:2] == [0x92, 63] for m in page.evaluate("hardwareSent"))
    page.locator("#mixer-open").click()
    page.locator("#fx-midi-close").click()
    page.wait_for_function("received.some(m => m.join() === '130,63,0')")
    expect(page.locator("#fx-midi-connect")).to_be_enabled()
    part.select_option("tihulu-daw")
    page.locator("#mixer-close").click()
    page.evaluate("received.length=0")
    print("Logic / DAW panel: Bluetooth setup, test-note attacks and releases on DAW and hardware, selective chord routing, keyboard input and unplug cleanup.")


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


def open_camera_link(phone, origin, png):
    # Decode actual rendered pixels, as a phone camera would. Keep the public
    # URL off the network by opening its fragment on our identical local copy.
    link = phone.evaluate("""async data => {
        const {decodeQRImage} = await import('./pairing-qr.js');
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        return decodeQRImage(image);
    }""", base64.b64encode(png).decode())
    public = "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/"
    assert link and link.startswith(public + "#pair=TQ1.")
    assert re.search(r"&auto=\d{10}\.[A-Za-z0-9_-]{43}$", link)
    phone.goto("about:blank")
    phone.goto(origin + "/mobile-studio/index.html#" + link.split("#", 1)[1])
    phone.wait_for_selector('body[data-pocket-ready="true"]')
    assert phone.url == origin + "/mobile-studio/index.html#pairing"


def check_sound_bank(desktop, phone, origin):
    # Tap the real output graph. The editor renders locally even when no MIDI
    # notes are sent to the plug-in track.
    desktop.evaluate("""() => {
        const connect = AudioNode.prototype.connect;
        const meters = [];
        AudioNode.prototype.connect = function (target, ...args) {
            const result = connect.call(this, target, ...args);
            if (target === this.context.destination) {
                const meter = this.context.createAnalyser();
                connect.call(this, meter);
                meters.push(meter);
            }
            return result;
        };
        window.bankAudible = () => meters.some(meter => {
            if (meter.context.state !== 'running') return false;
            const signal = new Float32Array(meter.fftSize);
            meter.getFloatTimeDomainData(signal);
            return signal.some(sample => Math.abs(sample) > .0001);
        });
    }""")
    desktop.locator("#mixer-open").click()
    desktop.locator("#pairing > summary").click()
    expect(desktop.locator("#receiver-output")).to_have_value("tihulu-daw")
    expect(desktop.locator("#peer-internet")).to_be_visible()
    expect(desktop.locator("#peer-bank")).not_to_be_checked()
    desktop.locator("#peer-bank").check()
    desktop.locator("#peer-quick").click()
    expect(desktop.locator("#peer-qr-card")).to_be_visible(timeout=15000)
    open_camera_link(phone, origin, desktop.locator("#peer-qr").screenshot())
    expect(phone.locator("#peer-monitor")).to_be_visible(timeout=20000)
    phone.locator("#mixer-close").click()
    phone.locator("#audio-start").click()
    phone.locator('[data-tab="chords"]').click()
    pad = phone.locator('[data-chord="0"]:visible').first
    for patch, name in [("ney", "Ney"), ("choir-ah", "Choir")]:
        phone.locator("#chord-sound").select_option(patch)
        expect(desktop.locator("#peer-bank-name")).to_contain_text(name)
        pad.hover()
        phone.mouse.down()
        desktop.wait_for_function("bankAudible()")
        if patch == "choir-ah":
            desktop.locator("#peer-close").click()
        phone.mouse.up()
        desktop.wait_for_function("!bankAudible()")
    assert not desktop.evaluate("received.some(([s,n,v]) => (s & 240) === 144 && v)")


def run(browser, origin, desktop_only, offline=False, bank=False):
    # On a loopback-only CI runner Chromium needs permission to enumerate the
    # local host candidate. Neither studio starts a microphone or camera here.
    desktop_context = browser.new_context(permissions=["microphone"])
    phone_context = browser.new_context(permissions=["microphone"])
    # Only the relay is simulated. The editors still use their own Web Crypto,
    # QR encoder/decoder, WebRTC, MIDI routing, and DAW bridge.
    listeners, replies = {}, []

    def listen(ws):
        assert not desktop_only and not offline and not listeners
        match = re.fullmatch(r"wss://ntfy\.sh/(tihulu-[0-9a-f]{48})/ws", ws.url)
        assert match
        topic = match.group(1)
        listeners[topic] = ws
        ws.send(json.dumps({"event":"open", "topic":topic}))

    def relay(route):
        request = route.request
        topic, = listeners
        assert request.method == "POST" and request.url == f"https://ntfy.sh/{topic}?cache=no&firebase=no"
        assert not request.headers.get("referer") and not request.headers.get("cookie")
        message = request.post_data
        assert re.fullmatch(r"TA1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+", message)
        replies.append(message)
        route.fulfill(status=200, body="{}", headers={"Access-Control-Allow-Origin":"*"})
        listeners[topic].send(json.dumps({"event":"message", "topic":topic, "message":message}))

    for context in (desktop_context, phone_context):
        context.route_web_socket("wss://ntfy.sh/**", listen)
        context.route("https://ntfy.sh/**", relay)
    storage = {}
    retired = False
    instrument = {"incoming": [], "connected": False, "setup_requests": 0}
    host_context = {"trackName": "Vintage Mellotron", "programs": []}

    # Stand-in for the native track. The page uses the production bridge, including
    # its real JSON batches and project-backed localStorage API.
    def load_editor(route):
        response = route.fetch()
        boot = json.dumps({"client": "pocket-test", "revision": 1, "storage": storage, "pocketBluetoothSetup": True,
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
        if "systemMidi" in body:
            req = body["systemMidi"]
            op = req["op"]
            if op == "pairBluetooth":
                instrument["setup_requests"] += 1
                route.fulfill(json={"ok": True})
            elif op == "list":
                route.fulfill(json={"ok": True, "inputs": [{"id":"keys", "name":"Test keyboard"}],
                                    "outputs": [{"id":"synth", "name":"Test synthesizer"}]})
            elif op == "open":
                assert req["input"] == "keys" and req["output"] == "synth"
                instrument["connected"] = True
                route.fulfill(json={"ok": True, "token":"test-system-lease"})
            elif op == "exchange" and instrument["connected"]:
                assert req["token"] == "test-system-lease"
                desktop.evaluate("batch => hardwareSent.push(...batch)", req["messages"])
                messages = instrument["incoming"].copy()
                instrument["incoming"].clear()
                route.fulfill(json={"ok": True, "messages":messages, "reset":False})
            elif op == "close":
                assert req["token"] == "test-system-lease"
                instrument["connected"] = False
                route.fulfill(json={"ok": True})
            else:
                route.fulfill(status=409, json={})
            return
        if "storage" in body:
            storage.clear()
            storage.update(body["storage"])
        if body["midi"]:
            desktop.evaluate("batch => received.push(...batch)", body["midi"])
        route.fulfill(json={"ok": True, "hostContext": host_context})
    desktop_context.add_init_script("window.received = []; window.hardwareSent = []")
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

    assert phone.evaluate("typeof window.TihuluPocketDaw === 'undefined'")
    if bank:
        check_sound_bank(desktop, phone, origin)
        assert len(replies) == len(listeners) == 1
        assert not errors, json.dumps(errors)
        desktop_context.close()
        phone_context.close()
        print("Pocket FX rendered two phone-selected patches, stopped on disconnect and left DAW MIDI idle.")
        return
    check_trackpad_guides(desktop)
    check_system_midi(desktop, instrument)

    assert not listeners and not replies
    if desktop_only or offline:
        desktop.locator("#mixer-open").click()
        desktop.locator("#pairing > summary").click()
    else:
        desktop.locator("#fx-pair-phone").click()
    expect(desktop.locator("#receiver-output")).to_have_value("tihulu-daw")
    expect(desktop.locator("#peer-bank")).not_to_be_checked()
    expect(desktop.locator("#route-chords-output")).to_have_value("tihulu-daw")
    expect(desktop.locator("#tuned-chords")).to_be_checked()
    player = desktop if desktop_only else phone
    if offline:
        desktop.locator("#peer-backup > summary").click()
        desktop.locator("#peer-offer").click()
        desktop.wait_for_function("document.getElementById('peer-code').value.startsWith('TM1.O.')")
        # Decode the production invite and reply QR images inside each editor.
        # This also exercises the camera-free fallback used by embedded hosts.
        expect(desktop.locator("#peer-qr-card")).to_be_visible()
        invite_png = desktop.locator("#peer-qr").screenshot()
        phone.locator("#mixer-open").click()
        phone.locator("#pairing > summary").click()
        phone.locator("#peer-backup > summary").click()
        phone.locator("#peer-image-file").set_input_files({"name":"invite.png", "mimeType":"image/png", "buffer":invite_png})
        phone.wait_for_function("document.getElementById('peer-code').value.startsWith('TM1.A.')")
        expect(phone.locator("#peer-qr-card")).to_be_visible()
        reply_png = phone.locator("#peer-qr").screenshot()
        desktop.locator("#peer-image-file").set_input_files({"name":"reply.png", "mimeType":"image/png", "buffer":reply_png})
    elif not desktop_only:
        expect(desktop.locator("#peer-qr-card")).to_be_visible(timeout=15000)
        expect(desktop.locator("#peer-offer")).to_be_hidden()
        # Opening the mixer again must not create a second invitation.
        desktop.locator("#mixer-close").click()
        desktop.locator("#fx-pair-phone").click()
        open_camera_link(phone, origin, desktop.locator("#peer-qr").screenshot())
    if not desktop_only:
        expect(desktop.locator("#peer-status")).to_have_text("Receiving MIDI", timeout=20000)
        expect(desktop.locator("#peer-qr-card")).to_be_hidden()
        expect(phone.locator("#peer-qr-card")).to_be_hidden()
        phone.locator("#route-chords-mode").select_option("midi")
        phone.locator("#route-chords-output").select_option("peer-midi")
        phone.locator("#tuned-chords").check()
        phone.locator("#mixer-close").click()
    else:
        desktop.locator("#mixer-close").click()
    check_midi_panel(player, desktop)
    check_host_profile(player, desktop, host_context)
    player.locator("#scale-family").select_option("world")
    player.locator("#scale-tradition").select_option("Turkish / Anatolian")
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
        desktop.locator("#mixer-open").click()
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
    desktop.locator("#mixer-open").click()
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
    assert len(replies) == len(listeners) == (0 if desktop_only or offline else 1)
    print(("Played a Pocket FX editor" if desktop_only else
           "Paired two Pocket Studios with two offline QR codes" if offline else
           "Paired two Pocket Studios with one QR and an encrypted reply") +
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
        (web_root / "pocket-system-midi.js").symlink_to(directory / "system-midi.js")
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
                if not options.desktop_only:
                    run(browser, f"http://127.0.0.1:{server.server_port}", False, offline=True)
                    run(browser, f"http://127.0.0.1:{server.server_port}", False, bank=True)
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
