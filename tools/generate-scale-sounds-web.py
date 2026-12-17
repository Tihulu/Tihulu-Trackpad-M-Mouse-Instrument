#!/usr/bin/env python3
"""Generate the browser sound catalog from the shared Scale Piano recipes."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = next((ROOT / relative for relative in ("Resources/scale-piano/sound-bank.json", "docs/scale-piano/sound-bank.json")
               if (ROOT / relative).is_file()), ROOT / "Resources/scale-piano/sound-bank.json")
TARGET = SOURCE.with_suffix(".js")


def validate_studio(sound):
    """Bound the four-layer spectral renderer, including carrier and FM index."""
    patch = sound["studio"]
    numbers = lambda values: all(isinstance(v, (int, float)) and math.isfinite(v) for v in values)
    def valid(shape, *args):
        if not numbers(args):
            return False
        if shape == "fm" and len(args) == 3:
            return all(int(x) == x and 1 <= x <= 8 for x in args[:2]) and .01 <= args[2] <= 4
        if shape == "vowel" and len(args) == 3:
            return 1 < args[0] < args[1] <= 32 and .1 <= args[2] <= 5
        if shape in ("pulse", "saw") and len(args) == 2:
            return .01 <= args[0] <= (1 if shape == "saw" else .99) and .5 <= args[1] <= 2
        return False

    bounds = {"spread": 12, "width": 1, "body": 1, "bite": .6, "fade": 3, "side": .4, "rise": 3}
    if (sound["kind"] != "harmonic" or sound["pair"] or
            not all(valid(*patch[k]) for k in ("edge", "colour")) or
            not all(numbers([patch[k]]) and 0 < patch[k] <= limit for k, limit in bounds.items())):
        raise ValueError("Invalid Studio synth recipe: " + sound["id"])


def validate(bank):
    if bank.get("schema") != 1:
        raise ValueError("Unsupported Scale Piano sound catalog schema")
    groups = bank["groups"]
    ids = [g["id"] for g in groups]
    if not groups or len(ids) != len(set(ids)):
        raise ValueError("Sound bank groups must have unique IDs")
    names = lambda item: all(isinstance(item["name"].get(lang), str) and item["name"][lang].strip()
                             for lang in ("en", "tr"))
    if not all(names(g) for g in groups):
        raise ValueError("Each sound bank needs English and Turkish names")
    samples = bank["sampleBanks"]
    for entries in samples.values():
        if not entries or len(entries) > 128:
            raise ValueError("A sample bank must contain 1 to 128 anchors")
        for sample in entries:
            if not re.fullmatch(r"samples/[a-z0-9-]+\.flac", sample["file"]):
                raise ValueError("Sample files must be local FLAC resources")
            if not math.isfinite(sample["midi"]) or not 0 <= sample["midi"] <= 127:
                raise ValueError("Invalid calibrated sample pitch")
            if not (SOURCE.parent / sample["file"]).is_file():
                raise ValueError("Missing recorded resource: " + sample["file"])
    seen = set()
    for sound in bank["presets"]:
        key = sound["id"]
        if not re.fullmatch(r"[a-z0-9-]+", key) or key in seen:
            raise ValueError("Sound IDs must be stable and unique: " + key)
        seen.add(key)
        if sound["group"] not in ids or not names(sound):
            raise ValueError("Missing group or translated sound name: " + key)
        for field in ("cutoff", "pair", "noise", "air", "naturalDecay", "brightnessDecay", "gain"):
            if not isinstance(sound[field], (int, float)) or not math.isfinite(sound[field]) or sound[field] < 0:
                raise ValueError("Invalid sound parameter " + field + ": " + key)
        if not 0 < sound["gain"] <= 2 or sound["pair"] > 24 or sound["noise"] > 1 or sound["air"] > 1:
            raise ValueError("Sound gain, detune or noise is unbounded: " + key)
        if sound["naturalDecay"] > 15 or sound["brightnessDecay"] > 5:
            raise ValueError("Unbounded sound decay: " + key)
        if sound["group"] == "studio-synth" or "studio" in sound:
            validate_studio(sound)
        if sound["kind"] == "sample":
            if sound["sampleBank"] not in samples or sound["partials"] or sound["ratios"] or sound["adsr"] != [0, 0, 0, 0]:
                raise ValueError("Recorded sounds must select an actual sample bank: " + key)
            continue
        if sound["kind"] not in ("harmonic", "inharmonic") or sound["sampleBank"] is not None:
            raise ValueError("Unknown sound renderer: " + key)
        partials, ratios = sound["partials"], sound["ratios"]
        maximum = 8 if sound["kind"] == "inharmonic" else 16
        if not 1 <= len(partials) <= maximum or len(partials) != len(ratios):
            raise ValueError("Sound partial count is unbounded: " + key)
        if not all(math.isfinite(x) and 0 <= x <= 2 for x in partials) or sum(partials) <= 0:
            raise ValueError("Invalid partial amplitudes: " + key)
        if ratios[0] != 1 or ratios != sorted(set(ratios)) or not all(math.isfinite(x) and 1 <= x <= 32 for x in ratios):
            raise ValueError("Invalid partial frequencies: " + key)
        if sound["kind"] == "harmonic" and ratios != list(range(1, len(partials) + 1)):
            raise ValueError("Harmonic sounds need integer partial ratios: " + key)
        if sound["kind"] == "inharmonic" and all(x == int(x) for x in ratios):
            raise ValueError("An inharmonic sound needs noninteger partials: " + key)
        a, d, s, r = sound["adsr"]
        if not all(math.isfinite(x) for x in (a, d, s, r)) or not (.001 <= a <= 2 and .01 <= d <= 5 and 0 < s <= 1 and .02 <= r <= 4):
            raise ValueError("Invalid sound envelope: " + key)
        if not 100 <= sound["cutoff"] <= 20000:
            raise ValueError("Invalid sound cutoff: " + key)


def generate(check=False):
    raw = SOURCE.read_bytes()
    bank = json.loads(raw)
    validate(bank)
    digest = hashlib.sha256(raw).hexdigest()
    body = ("// SPDX-License-Identifier: AGPL-3.0-or-later\n"
            "// Generated by generate-scale-sounds-web.py. Edit sound-bank.json.\n"
            "// Source SHA-256: " + digest + "\n"
            "const freeze=value=>{if(value && typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};\n"
            "export const SOUND_BANK=freeze(" + json.dumps(bank, ensure_ascii=True, separators=(",", ":")) + ");\n"
            "export const PIANO_PRESETS=SOUND_BANK.presets;\n"
            "export const PIANO_GROUPS=SOUND_BANK.groups;\n"
            "export const PIANO_SAMPLE_BANKS=SOUND_BANK.sampleBanks;\n")
    # Hand is also distributed as a self-contained offline camera directory.
    # Derive its models from the same source, excluding recordings and URLs.
    targets = {TARGET: body}
    camera = SOURCE.parent.parent / "camera"
    if (camera / "hand-voices.mjs").is_file():
        models = [sound for sound in bank["presets"] if sound["kind"] != "sample"]
        groups = [g for g in bank["groups"] if any(p["group"] == g["id"] for p in models)]
        compact = lambda value: json.dumps(value, ensure_ascii=True, separators=(",", ":"))
        targets[camera / "hand-bank.mjs"] = (
            "// SPDX-License-Identifier: AGPL-3.0-or-later\n"
            "// Generated by generate-scale-sounds-web.py. Edit sound-bank.json.\n"
            "// Source SHA-256: " + digest + "\n"
            "export const groups=" + compact(groups) + ";\n"
            "export const models=[\n  " + ",\n  ".join(map(compact, models)) + "\n];\n")
    for path, content in targets.items():
        if check:
            if not path.is_file() or path.read_text() != content:
                raise ValueError(f"Refresh {path.name} with generate-scale-sounds-web.py")
        else:
            path.write_text(content)
    print(f"Scale Piano: {len(bank['presets'])} sounds in {len(bank['groups'])} banks; generated catalog {'verified' if check else 'written'}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    try:
        generate(parser.parse_args().check)
    except (KeyError, TypeError, ValueError, OSError) as error:
        raise SystemExit(str(error))
