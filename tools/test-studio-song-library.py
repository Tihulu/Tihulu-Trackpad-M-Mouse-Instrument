#!/usr/bin/env python3
"""Exercise song search, import/load and tuned Piano pads through the real studio pages."""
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
        for alias in ("camera", "gesture"):
            folder = Path(self.directory) / alias
            if target.is_relative_to(folder) and not folder.is_dir():
                return str(Path(self.directory) / "gesture-player" / target.relative_to(folder))
        return str(target)

    def log_message(self, *_):
        pass


DEVICES = """
window.wire=[];window.tempoEvents=[];
addEventListener('tihulu-song-tempo',e=>tempoEvents.push(e.detail.bpm));
const input={id:'keys',name:'Test physical keyboard',type:'input',state:'connected',open:async()=>input};
const output={id:'test',name:'Test MIDI destination',type:'output',state:'connected',send:bytes=>wire.push([...bytes])};
const access={inputs:new Map([[input.id,input]]),outputs:new Map([[output.id,output]]),addEventListener(){}};
Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
window.playInput=(...bytes)=>input.onmidimessage?.({data:Uint8Array.from(bytes)});
Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
"""


def pitches(messages):
    bends = {}
    notes = []
    for status, note, velocity in messages:
        channel = status & 15
        if status & 240 == 224:
            bends[channel] = note + velocity * 128 - 8192
        elif status & 240 == 144 and velocity:
            bend = bends.get(channel, 0)
            notes.append(note + bend / (8192 if bend < 0 else 8191) * 12)
    return notes


def note_count(messages, command):
    return sum(1 for status, _, velocity in messages if status & 240 == command and (command != 144 or velocity))


def assert_pitches(actual, expected):
    assert len(actual) == len(expected), (actual, expected)
    assert all(abs(a - b) < .002 for a, b in zip(actual, expected)), (actual, expected)


def imported_record(page, song_id):
    return page.evaluate("id=>JSON.parse(localStorage.getItem('tihulu.songImport.v1.'+id))", song_id)


def import_song(page, title):
    page.locator("[data-song-import-open]").click()
    modal = page.locator(".song-import-dialog")
    expect(modal).to_be_visible()
    modal.locator('[data-song-import="text"]').fill(
        "{title: " + title + "}\n{artist: Əli Şen}\n{key: G}\n{tempo: 91}\n{time: 7/8}\n{rhythm: D DU UDU}\n[G] [C] [D] [Am] [Em]\n"
    )
    modal.get_by_role("button", name="Read text", exact=True).click()
    modal.locator('[data-song-import="bpm"]').fill("91.5")
    expect(modal.get_by_role("button", name="Save this bank", exact=True)).to_be_disabled()
    modal.locator('[data-song-import="bpm"]').fill("91")
    modal.locator('[data-song-import="scale"]').select_option("tr.rast")
    modal.locator('[data-song-import="root"]').select_option("55")
    modal.locator('[data-song-import="tune"]').check()
    expect(modal.locator(".song-import-pads li")).to_have_count(5)
    modal.get_by_role("button", name="Save this bank", exact=True).click()
    expect(modal).to_have_count(0)


def search(page, selector, choice, query, song_id):
    page.fill(selector, query)
    values = page.locator(choice + " option").evaluate_all("items=>items.map(o=>o.value).filter(Boolean)")
    assert song_id in values, (query, values)


def check_piano(page, base):
    page.goto(base + "/scale-piano/")
    expect(page.locator(".key.white").first).to_be_visible()
    page.click("#connect")
    page.select_option("#output", "test")
    page.select_option("#input", "keys")
    page.select_option("#mode", "midi")
    page.click("#editMode")
    page.select_option("#editKey", "55")
    page.fill("#cents", "-12.375")
    page.click("#applyCents")
    profiles = page.evaluate("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).profiles")
    page.click("#openSongs")
    search(page, "#songSearch", "#songChoice", "ayrilik", "ayriliq")
    page.select_option("#songChoice", "ayriliq")
    expect(page.locator("#songTempoSource")).to_be_visible()
    expect(page.locator("#songPreview")).to_contain_text("132 BPM")
    search(page, "#songSearch", "#songChoice", "KIMSEYE", "kimseye-etmem-sikayet")
    page.select_option("#songChoice", "kimseye-etmem-sikayet")
    expect(page.locator("#songPerformance")).to_be_hidden()
    assert page.evaluate("tempoEvents") == []
    page.click("#loadSong")
    expect(page.locator("#scale")).to_have_value("tr.nihavend-song53")
    expect(page.locator("#tonic")).to_have_value("55")
    expect(page.locator("#mode")).to_have_value("midi")
    expect(page.locator("#input")).to_have_value("keys")
    expect(page.locator("#songPads button")).to_have_count(5)
    assert page.evaluate("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).profiles") == profiles
    song = page.evaluate("async()=> (await import('/camera/song-repertoire.mjs')).SONG_REPERTOIRE.find(s=>s.id==='kimseye-etmem-sikayet')")

    # A physical key and two chord-pad owners coexist. One release cannot silence its neighbour.
    page.evaluate("wire.length=0;playInput(0x90,55,90)")
    physical = page.evaluate("wire.slice()")
    assert note_count(physical, 144) == 1
    page.evaluate("wire.length=0")
    pad0, pad2 = page.locator('[data-song-chord="0"]'), page.locator('[data-song-chord="2"]')
    pad0.focus()
    page.keyboard.down("Enter")
    pad2.focus()
    page.keyboard.down("Space")
    expect(pad0).to_have_attribute("aria-pressed", "true")
    expect(pad2).to_have_attribute("aria-pressed", "true")
    expected = [n["midi"] + n["cents"] / 100 for i in (0, 2) for n in song["chords"][i]["notes"]]
    assert any(abs(n - round(n)) > .0001 for n in expected), "Fixture must exercise per-note cents"
    assert_pitches(pitches(page.evaluate("wire")), expected)
    page.keyboard.up("Enter")
    expect(pad0).to_have_attribute("aria-pressed", "false")
    expect(pad2).to_have_attribute("aria-pressed", "true")
    assert note_count(page.evaluate("wire"), 128) == len(song["chords"][0]["notes"])
    page.click("#clearSong")
    page.keyboard.up("Space")
    assert note_count(page.evaluate("wire"), 128) == len(expected)
    page.evaluate("playInput(0x80,55,0)")
    assert note_count(page.evaluate("wire"), 128) == len(expected) + 1

    # Import adds a preview only, then Load selects the scale and source tempo explicitly.
    page.click("#openSongs")
    import_song(page, "Çığlık Əsəri Piano")
    song_id = page.input_value("#songChoice")
    imported = imported_record(page, song_id)
    assert len(imported["chords"]) == 5
    assert imported["meter"] == "7/8" and imported["importData"]["rhythm"] == "D DU UDU"
    assert any(abs(n["cents"]) > .01 for c in imported["chords"] for n in c["notes"])
    expect(page.locator("#songPerformance")).to_be_hidden()
    expect(page.locator("#scale")).to_have_value("tr.nihavend-song53")
    expect(page.locator("#songPreview")).to_contain_text("Source BPM")
    page.fill("#songSearch", "ciglik eseri")
    page.select_option("#songChoice", song_id)
    page.click("#loadSong")
    expect(page.locator("#scale")).to_have_value("tr.rast")
    assert page.evaluate("tempoEvents.at(-1)") == 91
    page.reload()
    expect(page.locator("#loadedSongTitle")).to_have_text("Çığlık Əsəri Piano")
    expect(page.locator("#mode")).to_have_value("midi")
    for width in (320, 390, 768):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), width
        page.click("#openSongs")
        assert page.locator("#songLibrary").evaluate("d=>d.scrollWidth<=d.clientWidth+1"), width
        page.click("#closeSongs")
    return imported


def check_gamepad(page, base, shared_song):
    page.goto(base + "/gamepad-studio/")
    page.click("#song-presets")
    search(page, "#song-search", "#song-choice", "gulnihal", "yine-bir-gulnihal")
    page.select_option("#song-choice", "yine-bir-gulnihal")
    assert page.evaluate("tempoEvents") == []
    page.select_option("#song-collection", "imported")
    page.fill("#song-search", "ciglik eseri")
    page.select_option("#song-choice", shared_song["id"])
    expect(page.locator("#song-preview")).to_contain_text("Source BPM")
    import_song(page, "Çığlık Əsəri Gamepad")
    imported = imported_record(page, page.input_value("#song-choice"))
    assert page.evaluate("tempoEvents") == []
    page.click("#song-load")
    saved = page.evaluate("JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1'))")
    player = saved["players"][0]
    assert player["role"] == "pads" and player["worldBank"]["scale"] == imported["scaleId"]
    for i, chord in enumerate(imported["chords"]):
        mapping = player["buttons"][str(i)]
        assert mapping.get("notes", [mapping.get("note")]) == [n["midi"] + n["cents"] / 100 for n in chord["notes"]]
    assert page.evaluate("tempoEvents") == [91]
    page.click("#song-presets")
    search(page, "#song-search", "#song-choice", "zombie", "cranberries-zombie")
    page.select_option("#song-choice", "cranberries-zombie")
    page.click("#song-load")
    assert page.evaluate("tempoEvents.at(-1)") == 83


def check_pocket(page, base, shared_song):
    page.goto(base + "/mobile-studio/")
    page.click("#open-pad-library")
    search(page, "#library-search", "#library-item", "gulnihal", "yine-bir-gulnihal")
    page.select_option("#library-family", "imported")
    page.fill("#library-search", "ciglik eseri")
    page.select_option("#library-item", shared_song["id"])
    expect(page.locator("#library-description")).to_contain_text("Source BPM")
    import_song(page, "Çığlık Əsəri Pocket")
    imported = imported_record(page, page.input_value("#library-item"))
    assert page.evaluate("tempoEvents") == []
    expect(page.locator("#tempo")).to_have_value("110")
    page.click("#library-load")
    expect(page.locator("#tempo")).to_have_value("91")
    saved = page.evaluate("JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1'))")
    assert saved["scale"] == imported["scaleId"]
    for i, chord in enumerate(imported["chords"]):
        pad = saved["activeBank"]["pads"][str(i)]
        assert pad["notes"] == [n["midi"] + n["cents"] / 100 for n in chord["notes"]]
    page.click("#open-pad-library")
    page.select_option("#library-family", "all")
    search(page, "#library-search", "#library-item", "zombie", "cranberries-zombie")
    page.select_option("#library-item", "cranberries-zombie")
    page.click("#library-load")
    expect(page.locator("#tempo")).to_have_value("83")


def check_new_kit_audio(page):
    # Use the actual Web Audio graphs, including the shared pad compressor.
    results = page.evaluate("""async () => {
      const {SoundEngine} = await import('/gamepad-studio/audio.js');
      const {createDrumSynth, drumBanks} = await import('/camera/drums.mjs');
      const rate = 24000, levels = [];
      const kits = drumBanks.filter(k=>['kasik','glitch'].includes(k.id));
      for (const [host, ids] of [
        ['pads',['dairedum','dairetek','spoons','masa','bitsnare','bitclick','zap','fmbell']],
        ['hand',[...new Set(kits.flatMap(k=>Object.values(k.sounds)))]]
      ]) for (const id of ids) {
        const ctx = new OfflineAudioContext(1,rate,rate);
        Object.defineProperty(ctx,'state',{get:()=>'running'});
        if (host==='hand') createDrumSynth(()=>ctx).hit(id,.8);
        else {
          const engine=new SoundEngine({playerCount:1, AudioContext:class {constructor(){return ctx;}}});
          if(!await engine.start() || !engine.playDrum(id,103,0)) throw Error('Cannot start '+id);
        }
        const data=(await ctx.startRendering()).getChannelData(0);
        const first=data.findIndex(x=>Math.abs(x)>.00001);
        const peak=data.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
        levels.push([host,id,first/rate,peak]);
      }
      return levels;
    }""")
    assert len(results) >= 24
    for host, sound, onset, peak in results:
        assert 0 <= onset < .025 and .001 < peak < 1, (host, sound, onset, peak)
    print("New kit audio verified", len(results), "hits, maximum onset in ms", max(r[2] for r in results)*1000)


def check_hand(page, base, shared_song):
    page.goto(base + "/camera/")
    expect(page.locator("#tone option")).to_have_count(143)
    expect(page.locator("#tone optgroup")).to_have_count(16)
    page.fill("#toneSearch", "TurK uDu")
    page.click('#toneMatches button[data-tone="turkish-oud"]')
    expect(page.locator("#tone")).to_have_value("turkish-oud")
    expect(page.locator("#tone option:checked")).to_have_text("Turkish Oud")
    page.fill("#toneSearch", "selpe")
    page.click('#toneMatches button[data-tone="selpe-baglama"]')
    expect(page.locator("#tone")).to_have_value("selpe-baglama")
    page.fill("#toneSearch", "baglama")
    page.click('#toneMatches button[data-tone="baglama"]')
    expect(page.locator("#tone")).to_have_value("baglama")
    page.click("#cameraLanguage")
    expect(page.locator("#previewChord")).to_have_text("Akoru dinle")
    page.fill("#toneSearch", "kanun")
    page.click('#toneMatches button[data-tone="kanun"]')
    page.click("#cameraLanguage")
    page.locator("#cameraAccompaniment").evaluate("el=>el.open=true")
    expect(page.locator("#accompanimentKit option")).to_have_count(22)
    for kit, first in (("kasik", "Daire · dum"), ("glitch", "Punch kick")):
        page.select_option("#accompanimentKit", kit)
        expect(page.locator("#accompanimentFields .drum-lane-tools select").first.locator("option:checked")).to_have_text(first)
    page.select_option("#accompanimentKit", "darbuka")
    expect(page.locator("#accompanimentFields .drum-lane-tools select").first.locator("option:checked")).to_have_text("Darbuka düm")
    page.click("#openPresets")
    search(page, "#presetSearch", "#presetChoice", "gulnihal", "yine-bir-gulnihal")
    expect(page.locator("#songPanel")).to_be_hidden()
    page.select_option("#presetGroup", "imported")
    page.fill("#presetSearch", "ciglik eseri")
    page.select_option("#presetChoice", shared_song["id"])
    expect(page.locator("#presetDescription")).to_contain_text("Source BPM")
    import_song(page, "Çığlık Əsəri Hand")
    imported = imported_record(page, page.input_value("#presetChoice"))
    assert page.evaluate("tempoEvents") == []
    page.click("#loadPreset")
    expect(page.locator("#presetDialog")).not_to_be_visible()
    expect(page.locator("#scale")).to_have_value("tr.rast")
    expect(page.locator("#accompanimentBpm")).to_have_value("91")
    expect(page.locator("#layout")).to_have_value("fingerChords")
    expect(page.locator("#tone")).to_have_value("kanun")
    expect(page.locator("#accompanimentKit")).to_have_value("darbuka")
    page.click("#previewChord")
    expect(page.locator("#tonePreviewNotes")).to_contain_text("·")
    expect(page.locator("#previewChord")).to_be_enabled()
    page.click("#openStage")
    search(page, "#stageSearch", "#stagePiece", "ciglik eseri hand", imported["id"])
    page.select_option("#stagePiece", imported["id"])
    page.click("#performPiece")
    expect(page.locator("#songTempo")).to_have_value("91")
    expect(page.locator("#songFingerBank button")).to_have_count(5)
    page.click("#openPresets")
    page.fill("#presetName", "Imported rehearsal")
    page.click("#savePreset")
    personal_id = page.input_value("#presetChoice")
    page.click("#closePresets")
    page.reload()
    expect(page.locator("#tone")).to_have_value("kanun")
    expect(page.locator("#accompanimentKit")).to_have_value("darbuka")
    page.select_option("#tone", "warm-pad")
    page.locator("#cameraAccompaniment").evaluate("el=>el.open=true")
    page.select_option("#accompanimentKit", "funk")
    page.click("#openPresets")
    expect(page.locator("#presetGroup")).to_have_value("mine")
    page.select_option("#presetChoice", personal_id)
    page.click("#loadPreset")
    expect(page.locator("#presetDialog")).not_to_be_visible()
    expect(page.locator("#tone")).to_have_value("kanun")
    expect(page.locator("#accompanimentKit")).to_have_value("darbuka")
    expect(page.locator("#songPieceTitle")).to_have_text("Çığlık Əsəri Hand")
    expect(page.locator("#songTempo")).to_have_value("91")
    page.click("#openPresets")
    page.select_option("#presetGroup", "imported")
    page.fill("#presetSearch", "ciglik eseri hand")
    page.locator("[data-song-import-open]").click()
    modal = page.locator(".song-import-dialog")
    modal.locator(".song-import-manage summary").click()
    modal.get_by_role("combobox", name="Saved imports", exact=True).select_option(imported["id"])
    modal.get_by_role("button", name="Delete selected import", exact=True).click()
    modal.get_by_role("button", name="Close", exact=True).click()
    expect(page.locator("#presetChoice option")).to_have_count(0)
    expect(page.locator("#loadPreset")).to_be_hidden()
    expect(page.locator("#songPieceTitle")).to_have_text("Çığlık Əsəri Hand")


# Independent source facts from the pinned SymbTr TXT, with La4 fixed at 305
# komas. No melody or lyrics are copied into this fixture.
# https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/buselik--turku--semai--fikrimden_geceler--.txt
AYRILIQ_SCALE = "az.ayriliq-symbtr53"
AYRILIQ_KEYS = [57, 59, 60, 61, 62, 64, 65, 67, 68]
AYRILIQ_CENTS = [0, 3.7735849056603774, -5.660377358490566,
                -15.09433962264151, -1.8867924528301887, 1.8867924528301887,
                -7.547169811320755, -3.7735849056603774, -13.20754716981132]
AYRILIQ_BANK = [[57 + step * 12 / 53 for step in chord] for chord in
                [[0, 31], [0, 13, 31], [22, 53], [31, 48, 62], [0, 17, 31]]]
AYRILIQ_COMPARISON = "ayriliq-bayati-shiraz-12tet"
AYRILIQ_COMPARISON_BANK = [[57, 64], [57, 60, 64], [62, 69], [64, 68, 71], [57, 59, 64]]


def cent_label(value):
    number = f"{abs(value):.3f}".rstrip("0").rstrip(".")
    return ("−" if value < -.000001 else "+" if value > .000001 else "") + number + " ¢"


def assert_bank(actual, expected):
    assert len(actual) == len(expected), (actual, expected)
    for voices, wanted in zip(actual, expected):
        assert len(voices) == len(wanted), (voices, wanted)
        assert all(abs(a - b) < 1e-8 for a, b in zip(voices, wanted)), (voices, wanted)


def connect_piano_midi(page):
    page.click("#connect")
    page.select_option("#output", "test")
    page.select_option("#input", "keys")
    page.select_option("#mode", "midi")


def load_piano_ayriliq(page, song_id="ayriliq"):
    page.click("#openSongs")
    page.select_option("#songCollection", "all")
    page.select_option("#songScale", "")
    search(page, "#songSearch", "#songChoice", "ayrilik", song_id)
    page.select_option("#songChoice", song_id)
    expect(page.locator("#songPreview")).to_contain_text("132 BPM")
    if song_id == "ayriliq":
        expect(page.locator("#songPreview")).to_contain_text("ARANAĞME")
        expect(page.locator("#songPreview")).to_contain_text("SAZ")
    page.click("#loadSong")


def play_piano_key(page, note, cents):
    page.evaluate("note=>{wire.length=0;playInput(0x90,note,96);}", note)
    assert_pitches(pitches(page.evaluate("wire")), [note + cents / 100])
    expect(page.locator("#noteDisplay")).to_contain_text(cent_label(cents))
    page.evaluate("note=>playInput(0x80,note,0)", note)
    assert note_count(page.evaluate("wire"), 128) == 1


def play_piano_pad(page, index, expected):
    pad = page.locator(f'[data-song-chord="{index}"]')
    pad.focus()
    page.evaluate("wire.length=0")
    page.keyboard.down("Enter")
    try:
        expect(pad).to_have_attribute("aria-pressed", "true")
        assert_pitches(pitches(page.evaluate("wire")), expected)
        last_cents = (expected[-1] - round(expected[-1])) * 100
        expect(page.locator("#noteDisplay")).to_contain_text(cent_label(last_cents))
    finally:
        page.keyboard.up("Enter")
    assert note_count(page.evaluate("wire"), 128) == len(expected)


def check_ayriliq_piano(page, base):
    page.goto(base + "/scale-piano/")
    page.evaluate("localStorage.clear()")
    page.reload()
    expect(page.locator(".key.white").first).to_be_visible()
    connect_piano_midi(page)
    load_piano_ayriliq(page)
    expect(page.locator("#scale")).to_have_value(AYRILIQ_SCALE)
    expect(page.locator("#tonic")).to_have_value("57")
    expect(page.locator("#loadedSongTitle")).to_contain_text("53-EDO")
    expect(page.locator('[data-song-chord="1"] small')).to_contain_text(cent_label(AYRILIQ_CENTS[2]))
    expect(page.locator('[data-song-chord="3"] small')).to_contain_text(cent_label(AYRILIQ_CENTS[8]))
    expect(page.locator('[data-song-chord="4"] small')).to_contain_text(cent_label(AYRILIQ_CENTS[3]))
    for note, cents in zip(AYRILIQ_KEYS, AYRILIQ_CENTS):
        play_piano_key(page, note, cents)
    for index, expected in enumerate(AYRILIQ_BANK):
        play_piano_pad(page, index, expected)

    # Visible editor values must match the source, not a rounded scale label.
    page.click("#editMode")
    for note, cents in zip(AYRILIQ_KEYS, AYRILIQ_CENTS):
        page.select_option("#editKey", str(note))
        assert abs(float(page.input_value("#cents")) - cents) < .000001
    # A key-specific edit must not change a factory pad's pitch or its readout.
    page.select_option("#editKey", "71")
    page.select_option("#scope", "one")
    page.fill("#cents", "25")
    page.click("#applyCents")
    profiles = page.evaluate("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).profiles")
    page.click("#editMode")
    play_piano_key(page, 71, 25)
    play_piano_pad(page, 3, AYRILIQ_BANK[3])

    page.reload()
    expect(page.locator("#scale")).to_have_value(AYRILIQ_SCALE)
    expect(page.locator("#loadedSongTitle")).to_contain_text("53-EDO")
    assert page.evaluate("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).profiles") == profiles
    connect_piano_midi(page)
    play_piano_key(page, 61, AYRILIQ_CENTS[3])
    play_piano_pad(page, 3, AYRILIQ_BANK[3])

    # The explicitly selected comparison must remain equal-tempered on reload.
    load_piano_ayriliq(page, AYRILIQ_COMPARISON)
    expect(page.locator("#scale")).to_have_value("az.bayati-shiraz")
    expect(page.locator("#loadedSongTitle")).to_contain_text("12-TET")
    for note in (59, 60, 62, 64, 65, 68):
        play_piano_key(page, note, 0)
    for index, expected in enumerate(AYRILIQ_COMPARISON_BANK):
        play_piano_pad(page, index, expected)
    page.reload()
    expect(page.locator("#scale")).to_have_value("az.bayati-shiraz")
    expect(page.locator("#loadedSongTitle")).to_contain_text("12-TET")

    # Reproduce an old session that called the comparison simply 'ayriliq'.
    old_profiles = page.evaluate("""() => {
      const key='tihulu-scale-piano-v1', old=JSON.parse(localStorage.getItem(key));
      old.songId='ayriliq';old.scale='az.bayati-shiraz';delete old.factorySongTuningVersion;
      old.profiles['az.bayati-shiraz@57']={keys:{59:{cents:17.125}},degrees:{}};
      localStorage.setItem(key,JSON.stringify(old));return old.profiles;
    }""")
    page.reload()
    expect(page.locator("#scale")).to_have_value(AYRILIQ_SCALE)
    expect(page.locator("#loadedSongTitle")).to_contain_text("53-EDO")
    assert page.evaluate("JSON.parse(localStorage.getItem('tihulu-scale-piano-v1')).profiles") == old_profiles
    connect_piano_midi(page)
    play_piano_key(page, 59, AYRILIQ_CENTS[1])
    play_piano_pad(page, 3, AYRILIQ_BANK[3])


def read_ayriliq_bank(page, host):
    if host == "gamepad":
        state = page.evaluate("JSON.parse(localStorage.getItem('tihulu-gamepad-studio-v1')).players[0]")
        notes = [state["buttons"][str(i)].get("notes", [state["buttons"][str(i)].get("note")]) for i in range(5)]
        return state["worldBank"]["scale"], notes
    if host == "pocket":
        state = page.evaluate("JSON.parse(localStorage.getItem('tihulu-pocket-instrument-v1'))")
        return state["scale"], [state["activeBank"]["pads"][str(i)]["notes"] for i in range(5)]
    state = page.evaluate("JSON.parse(localStorage.getItem('tihulu.handStudio.fingerBank.v1'))")
    notes = [[note["midi"] + note["cents"] / 100 for note in chord["notes"]] for chord in state["definitions"]]
    return state["scale"], notes


def check_ayriliq_other_hosts(page, base):
    hosts = [
        ("gamepad", "gamepad-studio", "#song-presets", "#song-collection", "#song-search", "#song-choice", "#song-preview", "#song-load"),
        ("pocket", "mobile-studio", "#open-pad-library", "#library-family", "#library-search", "#library-item", "#library-description", "#library-load"),
        ("hand", "camera", "#openPresets", "#presetGroup", "#presetSearch", "#presetChoice", "#presetDescription", "#loadPreset"),
    ]
    for host, path, opener, collection, query, choice, preview, load in hosts:
        page.goto(base + "/" + path + "/")
        for song_id, scale, expected in [
            ("ayriliq", AYRILIQ_SCALE, AYRILIQ_BANK),
            (AYRILIQ_COMPARISON, "az.bayati-shiraz", AYRILIQ_COMPARISON_BANK),
            ("ayriliq-buselik-score53", AYRILIQ_SCALE, AYRILIQ_BANK),
        ]:
            page.click(opener)
            page.select_option(collection, "all")
            search(page, query, choice, "ayrilik", song_id)
            page.select_option(choice, song_id)
            expect(page.locator(preview)).to_contain_text("132 BPM")
            if song_id == "ayriliq":
                expect(page.locator(preview)).to_contain_text("ARANAĞME")
            page.click(load)
            if host == "hand":
                expect(page.locator("#presetDialog")).not_to_be_visible()
                expect(page.locator("#scale")).to_have_value(scale)
            elif host == "pocket":
                expect(page.locator("#tempo")).to_have_value("132")
            # The two opening Am spans now occupy one 3.5-beat pad. The
            # comparison uses a different fifth pad from the 53-EDO score.
            comparison = song_id == AYRILIQ_COMPARISON
            passing_d = 62 if comparison else 57 + 22 * 12 / 53
            fifth_pad = expected[4] if comparison else [57 + 13 * 12 / 53]
            expected = [expected[1], [passing_d], expected[1], expected[3], fifth_pad]
            if host == "pocket":
                beats = page.locator("#pads small").evaluate_all("items=>items.slice(0,5).map(e=>parseFloat(e.textContent))")
                assert beats == [3.5, .5, 2, 3 if comparison else 3.5, .5], (song_id, beats)
            actual_scale, notes = read_ayriliq_bank(page, host)
            assert actual_scale == scale, (host, song_id, actual_scale)
            assert_bank(notes, expected)
            page.reload()
            expect(page.locator(opener)).to_be_visible()
            actual_scale, notes = read_ayriliq_bank(page, host)
            assert actual_scale == scale, (host, song_id, "reload", actual_scale)
            assert_bank(notes, expected)


def check_import_guards(page, base):
    page.goto(base + "/scale-piano/")
    page.click("#openSongs")
    page.locator("[data-song-import-open]").click()
    modal = page.locator(".song-import-dialog")
    source = "https://akorlar.com/mor-ve-otesi-bir-derdim-var"
    page.evaluate("""() => {
      window.savedFetch=window.fetch;
      window.fetch=(url,options)=>String(url).startsWith('https://raw.githubusercontent.com/')
        ? new Promise(resolve=>window.finishSongImport=value=>resolve(new Response(JSON.stringify(value),{status:200})))
        : window.savedFetch(url,options);
    }""")
    modal.locator('[data-song-import="url"]').fill(source)
    modal.get_by_role("button", name="Read link", exact=True).click()
    page.wait_for_function("typeof finishSongImport==='function'")
    modal.locator('[data-song-import="text"]').fill("{title: Local choice}\n{tempo: 91}\nAm F")
    modal.get_by_role("button", name="Read text", exact=True).click()
    expect(modal.locator('[data-song-import="name"]')).to_have_value("Local choice")
    page.evaluate("""async url=>{
      const {importRequestKey}=await import('/shared/song-import-core.mjs');
      finishSongImport({version:1,status:'ready',url,key:await importRequestKey(url),song:{title:'Remote stale',sequence:['C','G'],bpm:123}});
      await new Promise(resolve=>requestAnimationFrame(resolve));
      window.fetch=window.savedFetch;
    }""", source)
    expect(modal.locator('[data-song-import="name"]')).to_have_value("Local choice")
    # A quota failure in bank two removes bank one and publishes the rollback.
    modal.locator('[data-song-import="text"]').fill("{title: Atomic fixture}\n{tempo: 91}\nC Dm Em F G Am Bdim")
    modal.get_by_role("button", name="Read text", exact=True).click()
    page.evaluate("""()=>{
      window.importChanges=[];addEventListener('tihulu-song-import-changed',event=>importChanges.push(event.detail));
      window.savedSetItem=Storage.prototype.setItem;let count=0;
      Storage.prototype.setItem=function(key,value){if(key.startsWith('tihulu.songImport.v1.')&&++count===2)throw new DOMException('Fixture quota','QuotaExceededError');return savedSetItem.call(this,key,value);};
    }""")
    modal.get_by_role("button", name="Save all banks", exact=True).click()
    assert page.evaluate("Object.keys(localStorage).filter(key=>key.startsWith('tihulu.songImport.v1.')).length") == 0
    assert page.evaluate("importChanges.some(change=>change.deleted===true)")
    page.evaluate("()=>{Storage.prototype.setItem=window.savedSetItem;}")
    modal.get_by_role("button", name="Close", exact=True).click()
    # Corrupted imported scales must be ignored before any library dereferences them.
    assert page.evaluate("""async()=>{
      const core=await import('/shared/song-import-core.mjs'),ui=await import('/shared/song-import.mjs');
      const song=core.makeImportedSong(core.parseSongText('Am F'),{title:'Invalid scale fixture'});
      song.scaleId='missing.scale';localStorage.setItem(core.IMPORT_STORAGE_PREFIX+song.id,JSON.stringify(song));
      const count=ui.readImportedSongs().length;localStorage.removeItem(core.IMPORT_STORAGE_PREFIX+song.id);return count;
    }""") == 0


def check(page, base):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(DEVICES)
    check_import_guards(page, base)
    shared = check_piano(page, base)
    check_gamepad(page, base, shared)
    check_pocket(page, base, shared)
    check_hand(page, base, shared)
    check_new_kit_audio(page)
    check_ayriliq_piano(page, base)
    check_ayriliq_other_hosts(page, base)
    page.goto(base + "/camera/drums.html")
    expect(page.locator("#penKitSound option")).to_have_count(22)
    page.select_option("#penKitSound", "darbuka")
    expect(page.locator("#pads button").first).to_have_attribute("data-sound", "darbukaDum")
    page.reload()
    expect(page.locator("#penKitSound")).to_have_value("darbuka")
    expect(page.locator("#pads button").first).to_have_attribute("data-sound", "darbukaDum")
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1] / "Resources")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Assets, directory=args.root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                try:
                    check(browser.new_page(viewport={"width": 1200, "height": 900}), f"http://127.0.0.1:{server.server_port}")
                finally:
                    browser.close()
        finally:
            server.shutdown()
    print("PASS four studio song libraries: search, shared imports, explicit load, BPM, cents, Piano MIDI owners, Ayriliq source tuning/comparison/reload and narrow screens")
