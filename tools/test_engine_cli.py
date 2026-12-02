"""Black-box smoke tests of the built offline engine executable."""
import base64
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid


def run(binary, *args, success=True):
    result = subprocess.run([binary, *map(str, args)], capture_output=True, text=True, timeout=20)
    if success:
        assert result.returncode == 0, result.stderr
        return json.loads(result.stdout)
    assert result.returncode != 0 and not result.stdout, result.stdout
    return result.stderr


def check_voice_input_limits(binary, path):
    pcm = {"sampleRate": 16000, "samples": [0.0] * 80000}
    path.write_text(json.dumps(pcm, indent=2))
    assert 256 * 1024 < path.stat().st_size <= 2 * 1024 * 1024
    for mode, window in (("analyze", 400), ("sing", 640)):
        result = run(binary, "voice", mode, path)
        assert result["frames"] == (80000 - window) // 160 + 1
        assert result["events"] == [] and result["hardware"] is False
    assert "bounded regular input file" in run(binary, "haptics", "mix", path, success=False)

    pcm["samples"].append(0.0)
    path.write_text(json.dumps(pcm))
    for mode in ("analyze", "sing"):
        assert "5 s" in run(binary, "voice", mode, path, success=False)

    small = json.dumps({"sampleRate": 16000, "samples": [0.0] * 640})
    path.write_text(small.ljust(2 * 1024 * 1024 + 1))
    for mode in ("analyze", "sing"):
        assert "bounded regular input file" in run(binary, "voice", mode, path, success=False)


def main(binary):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        patch, groups, frames = (root / name for name in ("patch.json", "groups.json", "frames.json"))
        caps = run(binary, "capabilities")
        assert caps["hardware"] is False and caps["schema"] == 1
        patch.write_text(json.dumps(run(binary, "patch", "example")))
        assert run(binary, "patch", "validate", patch)["valid"] is True
        assert run(binary, "patch", "routes", patch)["logicalOnly"] is True
        profile = run(binary, "groups", "example")
        groups.write_text(json.dumps(profile))
        assert run(binary, "groups", "validate", groups)["groups"] == 1
        ports = run(binary, "groups", "ports", groups)
        assert ports["registered"] is False and len(ports["ports"]) == 1
        samples = [{"source":"trackpad","sequence":1,"time":1,"values":{"contact":1}},
                   {"source":"trackpad","sequence":2,"time":1.1,"values":{},"releasing":["contact"]}]
        frames.write_text(json.dumps(samples))
        result = run(binary, "groups", "simulate", groups, frames)
        assert result["simulated"] and result["cleanupComplete"] and not result["hardware"]
        assert [e["value"] for e in result["events"]] == [100, 0]
        assert all(e["kind"] == "note" and e["channel"] == 1 for e in result["events"])
        # Panic emits the held note-off even if the trace ends while pressed.
        frames.write_text(json.dumps(samples[:1]))
        result = run(binary, "groups", "simulate", groups, frames)
        assert [e["value"] for e in result["events"]] == [100, 0]
        # Two copies may layer only after explicit consent.
        original = profile["payload"]["groups"][0]
        profile["payload"]["groups"].append({**original, "id": str(uuid.uuid4())})
        groups.write_text(json.dumps(profile))
        run(binary, "groups", "simulate", groups, frames, success=False)
        layered = run(binary, "groups", "simulate", groups, frames, "--allow-layering")
        assert len(layered["events"]) == 4 and len({e["groupID"] for e in layered["events"]}) == 2
        frames.write_text(json.dumps([samples[0], samples[0]]))
        run(binary, "groups", "simulate", groups, frames, "--allow-layering", success=False)
        frames.write_text(json.dumps([{**samples[0], "values":{"contact":2}}]))
        run(binary, "groups", "simulate", groups, frames, "--allow-layering", success=False)
        scale = run(binary, "scale", "plan", "60", "0, 180, 400, 700, 1200")
        assert scale["microtonal"] and scale["planned"]
        assert [p["note"] for p in scale["pitches"]] == [60, 62, 64, 67]
        assert scale["pitches"][1]["bend"] < 8192
        run(binary, "scale", "plan", "60", "0, 150, 400", success=False)
        frames.write_text(json.dumps([
            {"source":"touch","frame":{"tones":[{"frequencyHz":220,"amplitude":1}],
                                       "durationMS":18,"level":0.4}},
            {"source":"gamepad","frame":{"tones":[{"frequencyHz":330,"amplitude":1}],
                                         "durationMS":18,"level":0.4}}
        ]))
        mixed = run(binary, "haptics", "mix", frames)
        assert mixed["hardware"] is False
        assert sorted(t["frequencyHz"] for t in mixed["frame"]["tones"]) == [220, 330]
        assert mixed["frame"]["durationMS"] <= 18
        invalid = json.loads(frames.read_text())
        invalid[1]["source"] = "touch"
        frames.write_text(json.dumps(invalid))
        run(binary, "haptics", "mix", frames, success=False)
        # Use actual Standard MIDI File bytes, not a replacement renderer.
        frames.write_text(json.dumps({"bpm":120,"length":960,"notes":[
            {"start":0,"duration":480,"channel":0,"pitch":60,"velocity":90}]}))
        encoded = run(binary, "midi", "encode", frames)
        midi = base64.b64decode(encoded["data"], validate=True)
        assert midi[:14] == bytes.fromhex("4d 54 68 64 00 00 00 06 00 00 00 01 03 c0")
        assert midi[14:18] == b"MTrk" and len(midi) == encoded["bytes"]
        assert midi.endswith(bytes.fromhex("ff 2f 00"))
        assert bytes.fromhex("90 3c 5a") in midi and bytes.fromhex("80 3c 00") in midi
        assert encoded["nominalPitchesOnly"] and not encoded["hardware"]
        plan = run(binary, "midi", "playback-plan", frames)
        assert plan["hardware"] is False and plan["planned"] is True
        assert plan["durationNS"] == 500_000_000 and plan["maximumLatenessNS"] == 50_000_000
        assert plan["events"] == [
            {"offsetNS":0,"channel":0,"pitch":60,"velocity":90,"kind":"noteOn"},
            {"offsetNS":250_000_000,"channel":0,"pitch":60,"velocity":0,"kind":"noteOff"}]
        too_long = json.loads(frames.read_text())
        too_long["length"] = 19201
        frames.write_text(json.dumps(too_long))
        run(binary, "midi", "playback-plan", frames, success=False)
        too_long["length"] = 960
        too_long["notes"][0]["cents"] = -10
        frames.write_text(json.dumps(too_long))
        run(binary, "midi", "playback-plan", frames, success=False)
        frames.write_text(json.dumps({"bpm":120,"length":960,"notes":[
            {"start":0,"duration":480,"channel":0,"pitch":60,"velocity":90},
            {"start":100,"duration":480,"channel":0,"pitch":60,"velocity":90}]}))
        run(binary, "midi", "encode", frames, success=False)
        frames.write_text(json.dumps({"bpm":120,"length":960,"notes":[
            {"start":0,"duration":480,"channel":0,"pitch":60,"velocity":90,"cents":-20}]}))
        run(binary, "midi", "encode", frames, success=False)
        melody = {"bpm":120,"stepsPerBeat":4,"length":16,"channel":2,
                  "steps":[{"index":0,"midi":60,"velocity":0.8,"gate":0.8},
                           {"index":1,"velocity":0.8,"gate":0.8}]}
        frames.write_text(json.dumps(melody))
        assert run(binary, "midi", "melody", frames)["notes"] == 1
        melody["steps"][1]["index"] = 0
        frames.write_text(json.dumps(melody))
        run(binary, "midi", "melody", frames, success=False)
        frames.write_text(json.dumps({"bpm":120,"stepsPerBeat":4,"length":16,
            "hits":[{"index":0,"voice":"kick","velocity":1},
                    {"index":4,"voice":"snare","velocity":0.8}]}))
        drums = base64.b64decode(run(binary, "midi", "drums", frames)["data"], validate=True)
        assert bytes.fromhex("99 24 7f") in drums and bytes.fromhex("99 26") in drums
        frames.write_text(json.dumps([
            {"owner":"touch","channels":[0]},
            {"owner":"helper","channels":[0,2]},
            {"owner":"touch","channels":[]},
            {"owner":"helper","channels":[]}]))
        pedal = run(binary, "sustain", "simulate", frames)
        assert [(e["step"],e["channel"],e["value"]) for e in pedal["events"]] == [
            (0,1,127),(1,3,127),(3,1,0),(3,3,0)]
        assert all(e["cc"] == 64 for e in pedal["events"])
        frames.write_text(json.dumps([{"owner":"helper","channels":[16]}]))
        run(binary, "sustain", "simulate", frames, success=False)
        target = {"kind":"controlChange","channel":0,"number":7}
        touch = {"target":target,"value":35,"neutral":127}
        helper = {"target":target,"value":48,"neutral":127,"preserveOnRelease":True}
        frames.write_text(json.dumps([
            {"owner":"touch","controls":[touch]},
            {"owner":"helper","controls":[helper]},
            {"owner":"touch","controls":[]},
            {"owner":"helper","controls":[]}]))
        controls = run(binary, "helper", "simulate", frames)["events"]
        assert [(e["step"],e["value"]) for e in controls] == [(0,35),(2,48)]
        assert controls[-1]["preserveOnRelease"] is True
        bend = {"target":{"kind":"pitchBend","channel":2,"number":0},
                "value":9000,"neutral":8192,"bendRange":12}
        frames.write_text(json.dumps([{"owner":"helper","controls":[bend]}]))
        controls = run(binary, "helper", "simulate", frames)["events"]
        assert controls[0]["bendRange"] == 12 and controls[0]["channel"] == 3
        assert controls[-1]["value"] == 8192
        for number in (6, 64, 101, 120):
            invalid = {**touch,"target":{**target,"number":number}}
            frames.write_text(json.dumps([{"owner":"helper","controls":[invalid]}]))
            run(binary, "helper", "simulate", frames, success=False)
        frames.write_text(json.dumps([{"owner":"helper","controls":[touch,touch]}]))
        run(binary, "helper", "simulate", frames, success=False)
        clip = {"bpm":120,"length":960,"notes":[
            {"start":0,"duration":240,"channel":0,"pitch":60,"velocity":90},
            {"start":0,"duration":240,"channel":0,"pitch":62,"velocity":90}]}
        tuned = {"clip":clip,"root":60,"degreeCents":"0, 180, 400, 700, 1200"}
        frames.write_text(json.dumps(tuned))
        output = run(binary, "midi", "tuned", frames)
        assert output["mpeRequired"] and not output["nominalPitchesOnly"]
        assert output["masterChannel"] == 1 and output["bendRange"] == 2
        assert [m["channel"] for m in output["members"]] == [2,3]
        assert output["members"][0]["bend"] == 8192 and output["members"][1]["bend"] < 8192
        midi = base64.b64decode(output["data"], validate=True)
        assert bytes.fromhex("b0 65 00") in midi and bytes.fromhex("91 3c 5a") in midi
        assert bytes.fromhex("92 3e 5a") in midi and midi.endswith(bytes.fromhex("ff 2f 00"))
        tuned["clip"]["notes"][1]["channel"] = 1
        frames.write_text(json.dumps(tuned))
        run(binary, "midi", "tuned", frames, success=False)
        tuned["clip"]["notes"][1]["channel"] = 0
        tuned["degreeCents"] = "0, 150, 400"
        frames.write_text(json.dumps(tuned))
        run(binary, "midi", "tuned", frames, success=False)
        groove = {"clip":{"bpm":120,"length":960,"notes":[
            {"start":240,"duration":120,"channel":0,"pitch":60,"velocity":90}]},
            "groove":{"swing":60,"humanize":0,"intensity":100,"accent":0,"probability":100,"seed":1}}
        frames.write_text(json.dumps(groove))
        swung = run(binary, "midi", "groove", frames)
        assert swung["clip"]["notes"][0]["start"] == 288
        assert swung == run(binary, "midi", "groove", frames)
        groove["groove"]["swing"] = 99
        frames.write_text(json.dumps(groove))
        run(binary, "midi", "groove", frames, success=False)
        frames.write_text(json.dumps({"sampleRate":16000,"samples":[0.0]*400}))
        silence = run(binary, "voice", "analyze", frames)
        assert silence["frames"] == 1 and silence["events"] == [] and not silence["hardware"]
        frames.write_text(json.dumps({"sampleRate":8000,"samples":[0.0]*400}))
        run(binary, "voice", "analyze", frames, success=False)
        frames.write_text(json.dumps({"sampleRate":16000,"samples":[1.1]*400}))
        run(binary, "voice", "analyze", frames, success=False)
        import math
        frames.write_text(json.dumps({"sampleRate":16000,"samples":[0.5*math.sin(2*math.pi*440*i/16000) for i in range(1600)]}))
        singing = run(binary, "voice", "sing", frames)
        assert singing["profile"] == "singingVoice" and singing["hardware"] is False
        assert singing["frames"] == 7 and len(singing["events"]) == 7
        assert all(abs(1200*math.log2(row["fundamentalHz"]/440)) < 15 for row in singing["analysisFrames"])
        frames.write_text(json.dumps({"sampleRate":16000,"samples":[0.0]*640}))
        assert run(binary, "voice", "sing", frames)["events"] == []
        frames.write_text(json.dumps({"sampleRate":16000,"samples":[0.0]*639}))
        run(binary, "voice", "sing", frames, success=False)
        check_voice_input_limits(binary, frames)
        snapshot = {"buttons":[1]+[0]*11,"triggers":[0.02,0.8],"sticks":[-1,0.1,0.5,0]}
        frames.write_text(json.dumps(snapshot))
        normalized = run(binary, "gamepad", "normalize", frames)
        assert normalized["hardware"] is False
        assert normalized["values"] == {"padA":1,"padRT":0.8,"padLSX":0,"padRSX":0.75}
        assert "padLSX" not in normalized["releasing"] and "padLSY" in normalized["releasing"]
        assert set(normalized["values"]).isdisjoint(normalized["releasing"])
        assert len(normalized["values"])+len(normalized["releasing"]) == 18
        snapshot["buttons"][0] = 0.5
        frames.write_text(json.dumps(snapshot))
        run(binary, "gamepad", "normalize", frames, success=False)
        snapshot["buttons"][0] = 1
        snapshot["sticks"][0] = 1.1
        frames.write_text(json.dumps(snapshot))
        run(binary, "gamepad", "normalize", frames, success=False)
        for slot in range(1,5):
            for role in ("drums","lead","helper"):
                profile = run(binary, "gamepad", "patch", str(slot), role, "4")
                assert all(r["source"] == "gamepad"+str(slot) for r in profile["payload"]["routes"])
                assert all(r["destination"]["channel"] == 3 for r in profile["payload"]["routes"])
                patch.write_text(json.dumps(profile))
                assert run(binary, "patch", "validate", patch)["valid"]
        run(binary, "gamepad", "patch", "5", "lead", "1", success=False)
        run(binary, "gamepad", "patch", "1", "helper", "17", success=False)
        for preset in ("expressive","guitarEffects","pedalPair"):
            profile = run(binary, "camera", "helper-patch", preset, "3")
            patch.write_text(json.dumps(profile))
            assert run(binary, "patch", "validate", patch)["valid"]
        hand = {"x":0.5,"y":0.5,"aperture":0.7}
        pinched = {**hand,"aperture":0.1}
        replay = [
            {"time":0.0,"now":0.0,"left":hand},
            {"time":0.05,"now":0.05,"left":hand},
            {"time":0.1,"now":0.1,"left":pinched},
            {"time":0.15,"now":0.15,"left":None},
            {"time":0.2,"now":0.2,"left":pinched},
            {"time":0.21,"now":0.21,"left":pinched}]
        frames.write_text(json.dumps(replay))
        result = run(binary, "camera", "helper-simulate", patch, frames)
        pedal_events = [e for e in result["events"] if e["kind"] == "sustain"]
        assert [(e["frame"],e["channel"],e["value"]) for e in pedal_events] == [(2,3,127),(3,3,0)]
        assert not result["hardware"]
        replay[0]["left"]["x"] = 1.1
        frames.write_text(json.dumps(replay))
        run(binary, "camera", "helper-simulate", patch, frames, success=False)
        run(binary, "camera", "helper-patch", "pedalPair", "0", success=False)
        run(binary, "live", "start", success=False)
    subprocess.run([sys.executable, str(Path(__file__).with_name("test_chimera_haptic_probe.py"))], check=True, timeout=30)
    from test_chimera_haptic_probe import run_engine_test
    run_engine_test(binary)
    print("Engine CLI smoke tests passed.")


if __name__ == "__main__":
    main(sys.argv[1])
