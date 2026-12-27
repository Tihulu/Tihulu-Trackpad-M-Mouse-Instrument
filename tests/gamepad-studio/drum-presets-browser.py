#!/usr/bin/env python3
"""Playwright checks for built-in instruments, per-player presets and project recall."""
import argparse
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
        # Mac source names this bundle gesture-player; the published site serves it at /camera/.
        if target.is_relative_to(camera) and not camera.is_dir():
            return str(Path(self.directory) / "gesture-player" / target.relative_to(camera))
        return str(target)
    def log_message(self, *_):
        pass


def check_pad_sounds(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(6000)
    page.goto(url)
    page.click('[data-select-player="3"]')
    note, chord = page.locator("#note-sound-3"), page.locator("#chord-sound-3")
    expect(note).to_have_value("grand-piano")
    expect(chord).to_have_value("")
    expect(note.locator("optgroup")).to_have_count(17)
    expect(chord.locator("optgroup option")).to_have_count(155)
    expect(chord.locator('option[value="turkish-oud"]')).to_have_text("Turkish Oud")
    note.select_option("baglama")
    chord.select_option("cinema-strings")
    page.locator('.pad-card [data-edit-button="0"]').click()
    page.select_option("#mapping-sound", "kanun")
    page.click("#save-mapping")
    page.reload()
    expect(note).to_have_value("baglama")
    expect(chord).to_have_value("cinema-strings")
    expect(page.locator('[data-pad="0"] .pad-sound-override')).to_contain_text("Kanun")
    # Observe actual calls into the live engine without replacing synthesis.
    page.evaluate("""async () => {
      const {SoundEngine} = await import('./audio.js?v=drum-kits-1');
      const play = SoundEngine.prototype.noteOn;
      window.tones = [];
      SoundEngine.prototype.noteOn = function(n,v,i,k,t) {
        const result = play.call(this,n,v,i,k,t);
        window.synth = this;
        window.tones.push([n,i,t]);
        return result;
      };
    }""")
    page.click("#start-button")
    page.locator('[data-pad="0"]').focus()
    page.keyboard.down("a")
    page.wait_for_function("window.synth?.getLevel() > .0001")
    page.keyboard.up("a")
    assert page.evaluate("window.tones") == [[n, 3, "kanun"] for n in (60, 64, 67)]
    page.locator('[data-pad="1"]').click()
    assert page.evaluate("window.tones.slice(-3)") == [[n, 3, "cinema-strings"] for n in (62, 65, 69)]
    chord.select_option("")
    page.locator('[data-pad="1"]').click()
    assert page.evaluate("window.tones.slice(-3)") == [[n, 3, "baglama"] for n in (62, 65, 69)]
    chord.select_option("yayli-tanbur")
    page.locator('[data-pad="1"]').click()
    assert page.evaluate("window.tones.slice(-3)") == [[n, 3, "yayli-tanbur"] for n in (62, 65, 69)]
    page.click("#language-button")
    expect(page.locator('[for="chord-sound-3"]')).to_have_text("Dahili akor sesi")
    expect(chord.locator("option:checked")).to_have_text("Yaylı tanbur")
    expect(chord.locator('option[value="jazz-guitar"]')).to_have_text("Yumuşak caz gitarı")
    expect(chord.locator('option[value="turkish-oud"]')).to_have_text("Türk Udu")
    chord.select_option("selpe-baglama")
    expect(chord.locator("option:checked")).to_have_text("Şelpe bağlama")
    page.locator('[data-pad="1"]').click()
    assert page.evaluate("window.tones.slice(-3)") == [[n, 3, "selpe-baglama"] for n in (62, 65, 69)]
    page.locator('[data-select-player="1"]').click()
    expect(page.locator("#note-sound-1")).to_have_value("grand-piano")
    assert not errors, errors


def check(page, url, desktop_language=None):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.sent = [];
        const output = {id:'test',name:'Test drum module',state:'connected',
            type:'output',open:async()=>{},send:(bytes)=>window.sent.push(Array.from(bytes))};
        Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
            inputs:new Map(), outputs:new Map([['test',output]]), addEventListener(){}})});
    """)
    page.goto(url)
    kit = page.locator("#drum-kit-select")
    expect(kit).to_have_value("classic")
    expect(kit.locator('optgroup').first.locator('option')).to_have_count(24)
    stored = lambda: page.evaluate("JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players")
    follow = page.locator("#follow-drum-style")

    for style, slot, voice, note in (("kasik", 2, "spoons", 76), ("glitch", 6, "fmbell", 67)):
        kit.select_option(style)
        expect(page.locator("#kit-select")).to_have_value(style)
        button = stored()[0]["buttons"][str(slot)]
        assert (button["drum"], button["note"]) == (voice, note)

    kit.select_option("davul")
    expect(page.locator("#kit-select")).to_have_value("davul")
    assert stored()[0]["buttons"]["0"]["drum"] == "davuldum"
    expect(page.locator('[data-pad="0"] .pad-label')).to_contain_text("Davul")

    # Selecting a genre directly updates the diagram, pad, built-in timbre and external MIDI.
    kit.select_option("turkish")
    expect(page.locator("#kit-select")).to_have_value("anatolian")
    expect(page.locator('[data-pad="0"] .pad-label')).to_contain_text("Darbuka")
    page.click("#midi-button")
    page.locator('button[data-output="midi"]').click()
    page.click("#start-button")
    page.locator('[data-pad="0"]').click()
    page.wait_for_function("sent.some(b=>b[0]===0x99&&b[1]===64&&b[2]>0)")
    page.wait_for_function("sent.some(b=>b[0]===0x89&&b[1]===64)")
    page.click("#start-button")
    other_players = stored()[1:]

    # A groove choice remaps the default drum layout immediately, without starting the sequencer.
    details = page.locator("details").filter(has=page.locator("#player-accompaniment"))
    details.locator("summary").click()
    groove = page.locator("#player-accompaniment .groove-picker select").first
    expect(follow).to_be_checked()
    groove.select_option("frame")
    expect(kit).to_have_value("frame")
    expect(page.locator("#player-accompaniment .drum-lane-tools select").first).to_have_value("bendirdum")
    groove.select_option("house")
    expect(kit).to_have_value("house")
    expect(page.locator('[data-pad="1"] .pad-label')).to_have_text("Clap")
    assert not stored()[0]["accompaniment"]["drums"]["enabled"]

    # A custom note and label survive subsequent groove edits, name/reload, and routed playback.
    page.locator('button[data-edit-button="0"]').last.click()
    page.select_option("#drum-choice", "agogo")
    page.fill("#mapping-note", "81")
    page.fill("#pad-label", "Solo <Agogô>")
    page.click("#save-mapping")
    expect(kit).to_have_value("custom")
    expect(follow).not_to_be_checked()
    page.click("#new-drum-kit")
    page.fill("#drum-kit-name", '<Solo & friends>')
    page.locator('#drum-kit-name').press("Enter")
    saved_id = kit.input_value()
    assert saved_id.startswith("user-")
    assert stored()[0]["drumKits"][0]["buttons"]["0"]["note"] == 81
    assert stored()[1:] == other_players
    page.reload()
    expect(kit).to_have_value(saved_id)
    expect(kit.locator("option:checked")).to_have_text("<Solo & friends>")
    details.locator("summary").click()
    groove.select_option("reggae")
    expect(kit).to_have_value(saved_id)
    expect(page.locator('[data-pad="0"] .pad-label')).to_have_text("Solo <Agogô>")
    kit.select_option("funk")
    kit.select_option(saved_id)
    assert stored()[0]["kit"] == "house"
    assert stored()[0]["buttons"]["0"]["note"] == 81
    # Loading a legacy session can migrate display-name metadata.
    for current, original in zip(stored()[1:], other_players):
        for key in ("role", "kit", "output", "midiOutput", "channel", "buttons", "axes", "drumKits", "accompaniment"):
            assert current.get(key) == original.get(key), key

    # A saved drum layout is scoped to its player, including after a role switch.
    page.locator('[data-select-player="1"]').click()
    page.select_option("#role-select", "drums")
    expect(kit.locator(f'option[value="{saved_id}"]')).to_have_count(0)
    # Fresh players now share the sampled Studio kit. This built-in
    # layout has the stable id "classic", independent of the Classic engine.
    expect(kit).to_have_value("classic")
    assert stored()[1]["kit"] == "studio"
    expect(follow).to_be_checked()
    page.locator('[data-select-player="0"]').click()
    expect(kit).to_have_value(saved_id)
    page.click("#language-button")
    expect(page.locator("#new-drum-kit")).to_contain_text("Kiti kaydet")
    kit.select_option("turkish")
    expect(page.locator('[data-pad="0"] .pad-label')).to_have_text("Darbuka düm")
    kit.select_option(saved_id)
    page.locator("#remove-drum-kit").click()
    page.locator("#modal [data-close-modal]").last.click()
    expect(kit).to_have_value(saved_id)
    page.click("#session-button")
    page.click('button[data-preset="drums"]')
    expect(kit).to_have_value("classic")
    assert [p["drumKitPreset"] for p in stored()] == ["classic", "house", "hiphop", "jazzfunk"]
    kit.select_option(saved_id)
    expect(page.locator('[data-pad="0"] .pad-label')).to_have_text("Solo <Agogô>")
    if desktop_language:
        page.add_script_tag(path=str(desktop_language))
        page.evaluate("window.dispatchEvent(new CustomEvent('tihulu-desktop-language',{detail:'de'}))")
        expect(page.locator("#new-drum-kit")).to_have_text("Kit speichern…")
        expect(kit.locator('optgroup').first).to_have_attribute("label", "Stile")
        expect(kit.locator("option:checked")).to_have_text("<Solo & friends>")
        expect(kit.locator('option[value="turkish"]')).to_have_text("Türkische Darbuka und Tamburin")
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2] / "docs",
                        help="Directory serving gamepad-studio/ and shared/")
    parser.add_argument("--desktop-language", type=Path, help="Optional German desktop localization script")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Assets, directory=args.root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
                try:
                    url = f"http://127.0.0.1:{server.server_port}/gamepad-studio/"
                    check(browser.new_page(), url, args.desktop_language)
                    check_pad_sounds(browser.new_page(viewport={"width":390, "height":844}), url)
                finally:
                    browser.close()
        finally:
            server.shutdown()
    print("PASS Gamepad note and chord sounds, pad override, drum kits, grooves, MIDI, recall, player isolation and Turkish labels")
