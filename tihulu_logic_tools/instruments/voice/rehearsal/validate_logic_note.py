"""Check a downloaded Logic rehearsal note against its packaged AU and MIDI files."""

import argparse
import hashlib
import json
from pathlib import Path
import zipfile

from build import read_member
from build_kit import COMPONENT, EXPRESSION, MELODY, MIDI, OPENING
from validate_session import clean_text, load_session


REQUIRED = {"schemaVersion", "evidence", "component", "componentSHA256",
            "midi", "midiSHA256", "hostVersion", "observation"}
ALLOWED = REQUIRED | {"output", "mode", "songLanguage"}
REGIONS = (MIDI, EXPRESSION, MELODY, OPENING)


def validate_logic_note(kit_path, note):
    if not isinstance(note, dict) or not REQUIRED <= note.keys() <= ALLOWED:
        raise ValueError("Logic note: unexpected or missing fields")
    if type(note["schemaVersion"]) not in (int, float) or note["schemaVersion"] != 1:
        raise ValueError("Logic note: unsupported schema version")
    if note["evidence"] != "logic-host-user-observation":
        raise ValueError("Logic note: unexpected evidence type")
    if note["component"] != COMPONENT or note["midi"] not in REGIONS:
        raise ValueError("Logic note: unknown component or MIDI region")

    clean_text(note["hostVersion"], "hostVersion", 160)
    clean_text(note["observation"], "observation", 2000, multiline=True)
    if "mode" in note and note["mode"] not in ("Sing", "Play"):
        raise ValueError("mode: expected Sing or Play")
    if "songLanguage" in note and (note["midi"] not in (MELODY, OPENING) or note["songLanguage"] not in ("tr", "en")):
        raise ValueError("songLanguage: expected tr or en for the reference melody")
    if "output" in note:
        clean_text(note["output"], "output", 160)

    with zipfile.ZipFile(kit_path) as kit:
        for field, limit in (("component", 5 * 1024 * 1024), ("midi", 1024 * 1024)):
            data = read_member(kit, "Logic/" + note[field], limit)
            if note[field + "SHA256"] != hashlib.sha256(data).hexdigest():
                raise ValueError(f"{field}: SHA-256 differs from the packaged file")

    summary = {"status": "PASS", "evidence": note["evidence"], "component": COMPONENT,
               "componentSHA256": note["componentSHA256"], "midi": note["midi"],
               "midiSHA256": note["midiSHA256"]}
    if "mode" in note:
        summary["mode"] = note["mode"]
    if "songLanguage" in note:
        summary["songLanguage"] = note["songLanguage"]
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kit", type=Path, help="CHIMERA Mac kit ZIP containing Logic/")
    parser.add_argument("note", type=Path, help="Downloaded Logic rehearsal note JSON")
    args = parser.parse_args()
    try:
        result = validate_logic_note(args.kit, load_session(args.note))
    except (OSError, EOFError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        parser.exit(1, f"FAIL: {error}\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
