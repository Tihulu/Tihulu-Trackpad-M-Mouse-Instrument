"""Check downloaded dry listening notes against their source H5 rehearsal ZIP."""

import argparse
import json
from pathlib import Path
import wave
import zipfile

from build import PITCH_CHOICES, REFERENCES, receipt_report
from validate_session import SOURCE_FIELDS, clean_text, load_session


ROW_FIELDS = {"clip", "wavSHA256", "note", "sourceTextOpened"}
PITCH_ANSWERS = tuple(value for value, _, _ in PITCH_CHOICES if value)


def validate_listening_notes(artifact, notes):
    required = SOURCE_FIELDS | {"observations"}
    access_fields = {"referenceScoreOpened", "referenceMidiRequested"}
    if not isinstance(notes, dict) or not required <= notes.keys() <= required | access_fields | {"openedSources"}:
        raise ValueError("listening notes: unexpected or missing fields")
    access = {field: notes[field] for field in access_fields if field in notes}
    if any(value is not True for value in access.values()):
        raise ValueError("listening notes: reference access must be true when recorded")
    if type(notes["schemaVersion"]) not in (int, float) or notes["schemaVersion"] != 1:
        raise ValueError("listening notes: unsupported schema version")
    if notes["evidence"] != "dry-wav-listener-observation":
        raise ValueError("listening notes: unexpected evidence type")

    report = receipt_report(artifact)
    for field in ("tihuluCommit", "upstreamCommit"):
        if notes[field] != report[field]:
            raise ValueError(f"{field}: differs from the H5 artifact")
    clips = {f'{case["language"]}-{case["mode"]}': case for case in report["cases"]}
    rows = notes["observations"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= len(clips):
        raise ValueError("listening notes: expected one to four observations")

    seen = set()

    def checked_case(row):
        clip = row["clip"]
        if not isinstance(clip, str) or clip not in clips or clip in seen:
            raise ValueError("listening notes: unknown or duplicate clip")
        case = clips[clip]
        if row["wavSHA256"] != case["drySHA256"]:
            raise ValueError("listening notes: WAV checksum differs from the H5 artifact")
        seen.add(clip)
        return case, bool(REFERENCES.get((case["language"], case["mode"], case["drySHA256"])))

    counts = {"note": 0, "firstToSecondPitch": 0, "sourceTextOpened": 0}
    observed = []
    for row in rows:
        if not isinstance(row, dict) or set(row) not in (ROW_FIELDS, ROW_FIELDS | {"firstToSecondPitch"}):
            raise ValueError("observation: unexpected or missing fields")
        case, has_source = checked_case(row)
        opened = row["sourceTextOpened"]
        if type(opened) is not bool or (opened and not has_source):
            raise ValueError("sourceTextOpened: invalid for this recording")
        has_pitch = "firstToSecondPitch" in row
        if has_pitch and (case["mode"] != "song" or not has_source or row["firstToSecondPitch"] not in PITCH_ANSWERS):
            raise ValueError("firstToSecondPitch: invalid for this recording")
        if row["note"] != "":
            clean_text(row["note"], "note", 2000, multiline=True)
            counts["note"] += 1
        elif not has_pitch:
            raise ValueError("observation: expected listener text or pitch direction")
        counts["firstToSecondPitch"] += has_pitch
        counts["sourceTextOpened"] += opened
        observed.append(row["clip"])

    if "openedSources" in notes:
        sources = notes["openedSources"]
        if not isinstance(sources, list) or not 1 <= len(sources) <= len(clips) - len(rows):
            raise ValueError("openedSources: expected unanswered recordings")
        for row in sources:
            if not isinstance(row, dict) or set(row) != {"clip", "wavSHA256"}:
                raise ValueError("openedSources: invalid fields")
            _, has_source = checked_case(row)
            if not has_source:
                raise ValueError("openedSources: no source text for this recording")

    return {
        "status": "PASS", "evidence": notes["evidence"],
        "tihuluCommit": report["tihuluCommit"], "upstreamCommit": report["upstreamCommit"],
        "observed": len(observed), "available": len(clips), "clips": observed, "recordedByField": counts, **access,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path, help="CHIMERA Mac kit with WAV/report.json, or original H5 source ZIP")
    parser.add_argument("notes", type=Path, help="Downloaded listening notes JSON")
    args = parser.parse_args()
    try:
        result = validate_listening_notes(args.artifact, load_session(args.notes))
    except (OSError, EOFError, ValueError, RuntimeError, wave.Error, zipfile.BadZipFile) as error:
        parser.exit(1, f"FAIL: {error}\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
