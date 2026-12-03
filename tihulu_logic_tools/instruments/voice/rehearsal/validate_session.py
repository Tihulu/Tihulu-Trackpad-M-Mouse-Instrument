"""Validate a physical CHIMERA clip or session receipt against its source H5 artifact."""

import argparse
import json
from pathlib import Path
import zipfile

from build import CASES, MAX_SESSION_BYTES, build, read_member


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


def validate_session(artifact, session):
    # Reuse the page builder's archive member, WAV, revision and case validation.
    build(artifact)
    with zipfile.ZipFile(artifact) as archive:
        report = json.loads(read_member(archive, "report.json", 256 * 1024))

    if not isinstance(session, dict) or not SOURCE_FIELDS <= set(session):
        raise ValueError("session: unexpected or missing fields")
    if type(session["schemaVersion"]) is not int or session["schemaVersion"] != 1:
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
        f"{language}-{mode}": case["drySHA256"]
        for language, mode, _, _ in CASES
        for case in report["cases"]
        if (case.get("language"), case.get("mode")) == (language, mode)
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
        clean_text(observation["output"], f"{prefix} output", 160)
        clean_text(observation["profile"], f"{prefix} profile", 160)
        if "studioBuild" in observation:
            clean_text(observation["studioBuild"], f"{prefix} studioBuild", 160)
        present = []
        for field in OBSERVATION_FIELDS:
            if field in observation:
                present.append(clean_text(observation[field], f"{prefix} {field}", 2000, multiline=True))
        if not present:
            raise ValueError(f"{prefix}: expected a sound, vibration or Stop observation")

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
    parser.add_argument("artifact", type=Path, help="CHIMERA bilingual H5 source ZIP")
    parser.add_argument("session", type=Path, help="Downloaded physical clip or session JSON")
    args = parser.parse_args()
    try:
        result = validate_session(args.artifact, load_session(args.session))
    except (OSError, EOFError, KeyError, TypeError, ValueError, json.JSONDecodeError, zipfile.BadZipFile) as error:
        parser.exit(1, f"FAIL: {error}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
