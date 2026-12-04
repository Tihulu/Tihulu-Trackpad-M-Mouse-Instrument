"""Validate a physical CHIMERA clip or session receipt against its reference kit or personal excerpt WAV."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import wave
import zipfile

from build import MAX_SESSION_BYTES, receipt_report


SOURCE_FIELDS = {"schemaVersion", "evidence", "tihuluCommit", "upstreamCommit"}
REQUIRED_FIELDS = {"clip", "wavSHA256", "output", "profile"}
OPTIONAL_FIELDS = {"studioBuild", "heard", "felt", "afterStop"}
OBSERVATION_FIELDS = ("heard", "felt", "afterStop")
# ECMAScript WhiteSpace and LineTerminator code points used by String.prototype.trim().
BROWSER_WHITESPACE = (
    "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007"
    "\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
)


def clean_text(value, field, limit, multiline=False):
    if not isinstance(value, str) or not value or value != value.strip(BROWSER_WHITESPACE) or "\0" in value:
        raise ValueError(f"{field}: expected nonempty, trimmed text")
    # HTML maxlength and the rehearsal page count UTF-16 code units.
    if len(value.encode("utf-16-le", errors="surrogatepass")) // 2 > limit:
        raise ValueError(f"{field}: expected at most {limit} UTF-16 code units")
    if multiline and "\r" in value:
        raise ValueError(f"{field}: expected browser line endings")
    if not multiline and ("\n" in value or "\r" in value):
        raise ValueError(f"{field}: expected one line")
    return value


def load_session(path):
    if path.stat().st_size > MAX_SESSION_BYTES:
        raise ValueError(f"session: expected at most {MAX_SESSION_BYTES} bytes")
    with path.open(encoding="utf-8-sig") as source:
        return json.load(source)


def check_trial_fields(note, prefix):
    for field in ("output", "profile"):
        clean_text(note[field], f"{prefix} {field}", 160)
    if not any(field in note for field in OBSERVATION_FIELDS):
        raise ValueError(f"{prefix}: expected a sound, vibration or Stop observation")
    for field in OBSERVATION_FIELDS:
        if field in note:
            clean_text(note[field], f"{prefix} {field}", 2000, multiline=True)


def validate_personal_excerpt(path, note):
    required = {"schemaVersion", "evidence", "wavName", "wavSHA256", "output", "profile"}
    if not required <= note.keys() <= required.union(OBSERVATION_FIELDS):
        raise ValueError("personal excerpt: unexpected or missing fields")
    if type(note["schemaVersion"]) not in (int, float) or note["schemaVersion"] != 1:
        raise ValueError("personal excerpt: unsupported schema version")
    if not isinstance(note["wavName"], str) or not note["wavName"].lower().endswith(".wav"):
        raise ValueError("personal excerpt: expected the suggested WAV filename")
    check_trial_fields(note, "personal excerpt")
    # The excerpt tool produces at most 30 seconds of stereo PCM32 at 192 kHz.
    with path.open("rb") as source:
        if os.fstat(source.fileno()).st_size > 44 + 30 * 192000 * 2 * 4:
            raise ValueError("personal excerpt: WAV exceeds the maximum excerpt size")
        with wave.open(source, "rb") as audio:
            frames = audio.getnframes()
            rate = audio.getframerate()
            if (not 8000 <= rate <= 192000 or not 0 < frames <= 30 * rate
                    or audio.getnchannels() not in (1, 2) or audio.getsampwidth() not in (2, 3, 4)):
                raise ValueError("personal excerpt: expected a complete exported PCM WAV")
            audio.setpos(frames - 1)
            if len(audio.readframes(1)) != audio.getnchannels() * audio.getsampwidth():
                raise ValueError("personal excerpt: incomplete final WAV frame")
        source.seek(0)
        digest = hashlib.sha256()
        for block in iter(lambda: source.read(256 * 1024), b""):
            digest.update(block)
        if digest.hexdigest() != note["wavSHA256"]:
            raise ValueError("personal excerpt: WAV checksum differs from the note")
    return {"status": "PASS", "evidence": note["evidence"], "wavSHA256": note["wavSHA256"],
            "recordedFields": [field for field in OBSERVATION_FIELDS if field in note]}


def validate_session(artifact, session):
    if isinstance(session, dict) and session.get("evidence") == "personal-excerpt-trackpad-user-observation":
        return validate_personal_excerpt(artifact, session)
    report = receipt_report(artifact)

    if not isinstance(session, dict) or not SOURCE_FIELDS <= set(session):
        raise ValueError("session: unexpected or missing fields")
    if type(session["schemaVersion"]) not in (int, float) or session["schemaVersion"] != 1:
        raise ValueError("session: unsupported schema version")
    if session["evidence"] == "physical-trackpad-user-observation":
        observations = [{key: value for key, value in session.items() if key not in SOURCE_FIELDS}]
    elif session["evidence"] == "physical-trackpad-session-user-observation":
        if set(session) != SOURCE_FIELDS | {"observations"}:
            raise ValueError("session: unexpected or missing fields")
        observations = session["observations"]
    else:
        raise ValueError("session: unexpected evidence type")
    for key in ("tihuluCommit", "upstreamCommit"):
        if session[key] != report[key]:
            raise ValueError(f"session: {key} differs from the H5 artifact")

    expected = {
        f'{case["language"]}-{case["mode"]}': case["drySHA256"] for case in report["cases"]
    }
    if not isinstance(observations, list) or not 1 <= len(observations) <= len(expected):
        raise ValueError("session: expected one to four observations")

    seen = set()
    for index, observation in enumerate(observations):
        prefix = f"observation {index + 1}"
        if not isinstance(observation, dict):
            raise ValueError(f"{prefix}: expected an object")
        fields = set(observation)
        if not REQUIRED_FIELDS <= fields or not fields <= REQUIRED_FIELDS | OPTIONAL_FIELDS:
            raise ValueError(f"{prefix}: unexpected or missing fields")
        clip = clean_text(observation["clip"], f"{prefix} clip", 32)
        digest = clean_text(observation["wavSHA256"], f"{prefix} wavSHA256", 64)
        if clip not in expected or clip in seen:
            raise ValueError(f"{prefix}: unknown or duplicate clip")
        if digest != expected[clip]:
            raise ValueError(f"{prefix}: WAV checksum differs from the H5 artifact")
        seen.add(clip)
        check_trial_fields(observation, prefix)
        if "studioBuild" in observation:
            clean_text(observation["studioBuild"], f"{prefix} studioBuild", 160)

    return {
        "status": "PASS",
        "evidence": session["evidence"],
        "observed": len(observations),
        "available": len(expected),
        "recordedByField": {
            field: sum(field in observation for observation in observations)
            for field in OBSERVATION_FIELDS
        },
        "clips": [observation["clip"] for observation in observations],
        "tihuluCommit": session["tihuluCommit"],
        "upstreamCommit": session["upstreamCommit"],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path, help="Personal excerpt WAV, CHIMERA Mac kit, or original H5 source ZIP")
    parser.add_argument("session", type=Path, help="Downloaded physical clip or session JSON")
    args = parser.parse_args()
    try:
        result = validate_session(args.artifact, load_session(args.session))
    except (OSError, EOFError, ValueError, RuntimeError, wave.Error, zipfile.BadZipFile) as error:
        parser.exit(1, f"FAIL: {error}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
