"""Check downloaded dry listening notes against their source H5 rehearsal ZIP."""

import argparse
import json
from pathlib import Path
import wave
import zipfile

from build import PITCH_CHOICES, REFERENCES, read_rehearsal
from validate_session import SOURCE_FIELDS, clean_text, load_session


ROW_FIELDS = {"clip", "wavSHA256", "note", "sourceTextOpened"}
PITCH_ANSWERS = tuple(value for value, _, _ in PITCH_CHOICES if value)


def validate_listening_notes(artifact, notes):
    if not isinstance(notes, dict) or set(notes) != SOURCE_FIELDS | {"observations"}:
        raise ValueError("listening notes: unexpected or missing fields")
    if type(notes["schemaVersion"]) not in (int, float) or notes["schemaVersion"] != 1:
        raise ValueError("listening notes: unsupported schema version")
    if notes["evidence"] != "dry-wav-listener-observation":
        raise ValueError("listening notes: unexpected evidence type")

    report, _ = read_rehearsal(artifact)
    for field in ("tihuluCommit", "upstreamCommit"):
        if notes[field] != report[field]:
            raise ValueError(f"{field}: differs from the H5 artifact")
    clips = {f'{case["language"]}-{case["mode"]}': case for case in report["cases"]}
    rows = notes["observations"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= len(clips):
        raise ValueError("listening notes: expected one to four observations")

    counts = {"note": 0, "firstToSecondPitch": 0, "sourceTextOpened": 0}
    seen = []
    for row in rows:
        if not isinstance(row, dict) or set(row) not in (ROW_FIELDS, ROW_FIELDS | {"firstToSecondPitch"}):
            raise ValueError("observation: unexpected or missing fields")
        clip = row["clip"]
        if not isinstance(clip, str) or clip not in clips or clip in seen:
            raise ValueError("observation: unknown or duplicate clip")
        case = clips[clip]
        if row["wavSHA256"] != case["drySHA256"]:
            raise ValueError("observation: WAV checksum differs from the H5 artifact")
        has_source = bool(REFERENCES.get((case["language"], case["mode"], case["drySHA256"])))
        opened = row["sourceTextOpened"]
        if type(opened) is not bool or (opened and not has_source):
            raise ValueError("sourceTextOpened: invalid for this recording")
        has_pitch = "firstToSecondPitch" in row
        if has_pitch and (case["mode"] != "song" or not has_source or row["firstToSecondPitch"] not in PITCH_ANSWERS):
            raise ValueError("firstToSecondPitch: invalid for this recording")
        if row["note"] != "":
            clean_text(row["note"], "note", 2000, multiline=True)
            if "\r" in row["note"]:
                raise ValueError("note: expected browser line endings")
            counts["note"] += 1
        elif not has_pitch:
            raise ValueError("observation: expected listener text or pitch direction")
        counts["firstToSecondPitch"] += has_pitch
        counts["sourceTextOpened"] += opened
        seen.append(clip)

    return {
        "status": "PASS", "evidence": notes["evidence"],
        "tihuluCommit": report["tihuluCommit"], "upstreamCommit": report["upstreamCommit"],
        "observed": len(seen), "available": len(clips), "clips": seen, "recordedByField": counts,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path, help="CHIMERA bilingual H5 source ZIP")
    parser.add_argument("notes", type=Path, help="Downloaded listening notes JSON")
    args = parser.parse_args()
    try:
        result = validate_listening_notes(args.artifact, load_session(args.notes))
    except (OSError, EOFError, ValueError, RuntimeError, wave.Error, zipfile.BadZipFile) as error:
        parser.exit(1, f"FAIL: {error}\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
