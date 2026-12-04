"""Build an offline listening page from the four dry WAVs in an H5 CI artifact."""

import argparse
import base64
import hashlib
import html
import io
import json
import re
import tempfile
import wave
import zipfile
from pathlib import Path


# Four cards × (3 × 2000 + 3 × 160) UTF-16 units × 6 escaped JSON bytes,
# plus the source identifiers, field names and pretty-print whitespace.
MAX_SESSION_BYTES = 160 * 1024


CASES = (
    ("tr", "speech", "Türkçe konuşma", "Turkish speech"),
    ("en", "speech", "İngilizce konuşma", "English speech"),
    ("tr", "song", "Türkçe şarkı", "Turkish song"),
    ("en", "song", "İngilizce şarkı", "English song"),
)

PITCH_CHOICES = (
    ("", "Seçim yap", "Choose"),
    ("up", "Yükseldi", "Rose"), ("same", "Aynı kaldı", "Stayed level"),
    ("down", "Alçaldı", "Fell"), ("unsure", "Ayırt edemedim", "Could not tell"),
)

# Only these renders share the verified H5 third attack at 2.30 seconds.
H5_SONG_DIGESTS = {
    "tr": "e9993f96f86a3d89ac3f2a589c7a1ddce1e0f6099489a4600f933bcd1d5b7858",
    "en": "56e66977a928f520e45ec93daf85cdcee09c1b8236cdaf8076530d73bd357dcb",
}
H5_OPENING_FRAMES = 110_400  # 2.30 s of 48 kHz PCM, ending before the third attack.

# The earlier report format has no transcript field. A changed WAV must never
# silently inherit a phrase from an older recording.
REFERENCES = {
    ("tr", "speech", "3fb388072845247f03bad77890c08bd10967d6d122a916c9de8aeb74bae29074"): "İki ışık, küçük kuş göğe uçar.",
    ("en", "speech", "59d9225cef61236abead15ebc43f2ea731d72c6808c8955a112067a502e1a529"): "A small bird sings.",
    ("tr", "song", H5_SONG_DIGESTS["tr"]): "Küçük kuş",
    ("en", "song", H5_SONG_DIGESTS["en"]): "Little bird",
}


# Verified H5 dry WAV checksum -> matching shared-engine plan checksum.
PLAN_FOR_WAV = {
    "3fb388072845247f03bad77890c08bd10967d6d122a916c9de8aeb74bae29074":
        "e1075cd8c83bc69a60e547d8e1aba385bae7da99beda097dd7c6247cc792059a",
    "59d9225cef61236abead15ebc43f2ea731d72c6808c8955a112067a502e1a529":
        "3d90a15fa73f282ae42d2cf59ee70b34be2554fa483701dd0880c9b43b4755f9",
    H5_SONG_DIGESTS["tr"]:
        "56610ae242284cd46ccbd33d26b8bb8496dcdf76d1b478c1eadd6874b38ccd20",
    H5_SONG_DIGESTS["en"]:
        "ce1b0c3ea6d66bafaec6c47b5827fcad3716fd6b54279ee31d8e053e32272b12",
}


def read_member(archive, name, byte_limit):
    matches = [entry for entry in archive.infolist() if entry.filename == name]
    if len(matches) != 1 or matches[0].file_size > byte_limit:
        raise ValueError(f"{name}: expected one file under {byte_limit} bytes")
    return archive.read(matches[0])


def translated(turkish, english):
    return (f'<span lang="tr" data-ui="tr">{html.escape(turkish)}</span>'
            f'<span lang="en" data-ui="en">{html.escape(english)}</span>')


def haptic_timeline(archive, clip_id, mode, digest, duration):
    profile = "singing" if mode == "song" else "speech"
    name = f"{clip_id}-{profile}-haptics.json"
    if digest not in PLAN_FOR_WAV or name not in archive.namelist():
        return ""
    payload = read_member(archive, name, 512 * 1024)
    if hashlib.sha256(payload).hexdigest() != PLAN_FOR_WAV[digest]:
        # A newer or unmatched plan must not prevent ordinary listening.
        return ""
    events = json.loads(payload)["events"]
    bars = []
    for event in events:
        frame = event["frame"]
        start_ms = 1000 * event["time"]
        height = 100 * frame["level"]
        bars.append(f'<rect x="{start_ms:.2f}" y="{100-height:.2f}" '
                    f'width="{frame["durationMS"]:.4f}" height="{height:.2f}"/>')
    caption = translated(f"Titreşim planı · {len(events)} darbe", f"Haptic plan · {len(events)} pulses")
    return (f'<figure class="timeline"><figcaption>{caption}</figcaption>'
            f'<svg aria-hidden="true" viewBox="0 0 {1000*duration:.3f} 100" preserveAspectRatio="none">'
            + "".join(bars) + '<line x1="0%" x2="0%" y1="0" y2="100"/></svg></figure>')


def clip_card(archive, case, language, mode, turkish, english, *, opening_wavs=None):
    clip_id = f"{language}-{mode}"
    audio = read_member(archive, f"{clip_id}.wav", 512 * 1024)
    digest = hashlib.sha256(audio).hexdigest()
    if digest != case.get("drySHA256"):
        raise ValueError(f"{clip_id}: WAV checksum differs from the report")
    opening = ""
    with wave.open(io.BytesIO(audio), "rb") as wav:
        frames = wav.getnframes()
        if ((wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getcomptype())
                != (48000, 1, 2, "NONE") or not 0 < frames <= 5 * 48000
                or len(wav.readframes(frames)) != 2 * frames):
            raise ValueError(f"{clip_id}: expected a complete mono 48 kHz PCM16 clip of up to five seconds")
        if mode == "song" and H5_SONG_DIGESTS.get(language) == digest:
            wav.rewind()
            prefix = io.BytesIO()
            with wave.open(prefix, "wb") as target:
                target.setparams(wav.getparams())
                target.writeframes(wav.readframes(H5_OPENING_FRAMES))
            encoded = base64.b64encode(prefix.getvalue()).decode("ascii")
            if opening_wavs is not None:
                opening_wavs[clip_id] = encoded
            opening = f' data-opening-src="data:audio/wav;base64,{encoded}" data-full-duration="{frames / 48000}"'
    duration = frames / 48000
    phrase = REFERENCES.get((language, mode, digest))
    reference = ""
    source_status = ""
    if phrase:
        status = translated("Bu kaydın kaynak metni daha önce açıldı.", "The source text for this recording was previously opened.")
        source_status = f'<p class="source-status">{status}</p>'
        label = translated("Kaynak metni göster", "Reveal source text")
        reference = f'<details><summary>{label}</summary><p lang="{language}">{html.escape(phrase)}</p></details>'
    pitch = ""
    if mode == "song" and phrase:
        for ui, label, index in (("tr", "İlk heceden ikinciye perde nasıl değişti?", 1),
                                 ("en", "How did the pitch change from the first syllable to the second?", 2)):
            options = "".join(f'<option value="{item[0]}">{item[index]}</option>' for item in PITCH_CHOICES)
            pitch += (f'<label data-ui="{ui}" lang="{ui}">{label} '
                      f'<select data-pitch="{ui}">{options}</select></label>')
    media = base64.b64encode(audio).decode("ascii")
    duration_label = translated(f"{duration:.2f} sn".replace(".", ","), f"{duration:.2f} s")
    return f'''<article data-clip="{clip_id}" data-sha="{digest}">
  <div class="clip-title"><h2 id="{clip_id}">{translated(turkish, english)}</h2><span class="time">{duration_label}</span></div>
  <audio controls preload="metadata" aria-labelledby="{clip_id}" src="data:audio/wav;base64,{media}"{opening}></audio>
  {haptic_timeline(archive, clip_id, mode, digest, duration)}
  {source_status}
  <label for="{clip_id}-note">{translated("Ne duydun?", "What did you hear?")}</label>
  <textarea id="{clip_id}-note" rows="2" maxlength="2000"></textarea>
  {pitch}
  {reference}
</article>'''


def read_rehearsal(artifact, *, opening_wavs=None):
    """Read the report and build cards only after checking their WAVs against it."""
    with zipfile.ZipFile(artifact) as archive:
        report = json.loads(read_member(archive, "report.json", 256 * 1024))
        if not isinstance(report, dict):
            raise ValueError("Expected an H5 report object")
        revisions = [report.get(key) for key in ("tihuluCommit", "upstreamCommit")]
        if not all(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{40}", value) for value in revisions):
            raise ValueError("Missing or invalid source revision")
        cases = report.get("cases")
        if not isinstance(cases, list) or not all(isinstance(case, dict) for case in cases):
            raise ValueError("Invalid H5 cases")
        by_key = {(case.get("language"), case.get("mode")): case for case in cases
                  if isinstance(case.get("language"), str) and isinstance(case.get("mode"), str)}
        expected = {(language, mode) for language, mode, _, _ in CASES}
        if len(cases) != len(expected) or set(by_key) != expected:
            raise ValueError("Expected one speech and one song recording in each language")
        cards = [clip_card(archive, by_key[(language, mode)], language, mode, turkish, english,
                           opening_wavs=opening_wavs)
                 for language, mode, turkish, english in CASES]
    return report, cards


# Original report from the same pinned H5 archive used by build_kit.
KIT_REPORT_SHA256 = "000c43cca940136f1e4ee643b202fffbc13431dae1cc34e76a2271b320809b5f"


def receipt_report(artifact):
    """Match notes to either an H5 source archive or the WAVs shipped in a Mac kit."""
    with zipfile.ZipFile(artifact) as archive:
        if "START-HERE.html" in archive.namelist():
            if "WAV/report.json" not in archive.namelist():
                raise ValueError("Older Mac kit: supply the original H5 source ZIP")
            payload = read_member(archive, "WAV/report.json", 256 * 1024)
            if hashlib.sha256(payload).hexdigest() != KIT_REPORT_SHA256:
                raise ValueError("Mac kit: expected the original H5 report")
            report = json.loads(payload)
            for case in report["cases"]:
                clip = f'{case["language"]}-{case["mode"]}'
                audio = read_member(archive, f"WAV/{clip}.wav", 512 * 1024)
                if hashlib.sha256(audio).hexdigest() != case["drySHA256"]:
                    raise ValueError(f"{clip}: packaged WAV checksum differs from the H5 report")
            return report
    report, _ = read_rehearsal(artifact)
    return report


def build(artifact, *, studio_guide="", opening_wavs=None):
    """Render the page and optionally collect its verified openings for the offline excerpt tool."""
    report, cards = read_rehearsal(artifact, opening_wavs=opening_wavs)
    template = Path(__file__).with_name("page.html").read_text(encoding="utf-8")
    return (template.replace("{{MAX_SESSION_BYTES}}", str(MAX_SESSION_BYTES))
            .replace("{{TIHULU_COMMIT}}", report["tihuluCommit"])
            .replace("{{STUDIO_GUIDE}}", studio_guide)
            .replace("{{UPSTREAM_COMMIT}}", report["upstreamCommit"]).replace("{{CLIPS}}", "\n".join(cards)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path, help="CHIMERA bilingual rehearsal ZIP")
    parser.add_argument("output", type=Path, help="Destination HTML file")
    args = parser.parse_args()
    temporary = None
    try:
        if args.artifact.resolve() == args.output.resolve():
            raise ValueError("Choose a separate output file")
        page = build(args.artifact)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.output.parent,
                                         delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(page)
        temporary.replace(args.output)
    except (OSError, EOFError, ValueError, zipfile.BadZipFile, wave.Error) as error:
        parser.exit(1, f"{error}\n")
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
