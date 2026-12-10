"""Package the matching H5 macOS preview, dry vocals and offline rehearsal page."""

import argparse
import base64
import hashlib
import io
import json
import tempfile
import zipfile
from pathlib import Path

from build import CASES, build, read_member
from expression_midi import build_expression_midi, build_reference_melody_midi


# GitHub artifact ZIP digests for the two successful H5 runs at 1ccc9f47.
H5_SHA = "72a5bbdc17e387ae3da875701698a46f8f698512fe1ab6c14051f7da3c4c03e9"
PREVIEW_SHA = "b7ab387d2fbd47ae5d3d03ce4c8fb3ad86451267ccad080be363845ad4857d37"
AU_SHA = "dc5021f8296971499410a48119762ad63c3d936a09ca41bb91c1735e61ef2d49"
COMPONENT = "Tihulu-CHIMERA-Preview-arm64.zip"
MIDI = "CHIMERA-MPE-Rehearsal.mid"
EXPRESSION = "CHIMERA-Master-Expression.mid"
MELODY = "CHIMERA-Reference-Melody.mid"
OPENING = "CHIMERA-Reference-Opening.mid"
DMG_NAME = "Tihulu-0.3.0-preview.dmg"


def pinned_input(path, digest, limit):
    with path.open("rb") as source:
        payload = source.read(limit + 1)
    if len(payload) > limit or hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError(f"{path.name}: expected pinned artifact SHA-256 {digest}")
    return io.BytesIO(payload)


def write_archive(destination, files):
    with zipfile.ZipFile(destination, "w") as archive:
        for name, data in files.items():
            entry = zipfile.ZipInfo(name)  # fixed timestamp for repeatable builds
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)


def build_kit(vocals, preview, output, *, au=None):
    if any(output.resolve() == path.resolve() for path in (vocals, preview, au) if path is not None):
        raise ValueError("Choose an output separate from the inputs")
    audio = pinned_input(vocals, H5_SHA, 2 * 1024 * 1024)
    studio = pinned_input(preview, PREVIEW_SHA, 12 * 1024 * 1024)
    guide = Path(__file__).with_name("studio_guide.html").read_text(encoding="utf-8")
    files = {}
    if au is not None:
        with zipfile.ZipFile(pinned_input(au, AU_SHA, 5 * 1024 * 1024)) as source:
            files[f"Logic/{COMPONENT}"] = read_member(source, COMPONENT, 5 * 1024 * 1024)
            files["Logic/PROVENANCE.txt"] = read_member(source, "PROVENANCE.txt", 4096)
        root = Path(__file__).resolve().parent
        example = root.parent / "examples" / "held-members"
        files[f"Logic/{EXPRESSION}"] = build_expression_midi()
        files[f"Logic/{MELODY}"] = build_reference_melody_midi()
        files[f"Logic/{OPENING}"] = build_reference_melody_midi(opening_only=True)
        files[f"Logic/{MIDI}"] = (example / MIDI).read_bytes()
        files["Logic/README.md"] = (example / "README.md").read_bytes()
        logic_guide = (root / "logic_guide.html").read_text(encoding="utf-8")
        for marker, name in (("AU", COMPONENT), ("HELD", MIDI), ("EXPRESSION", EXPRESSION), ("MELODY", MELODY),
                             ("OPENING", OPENING)):
            digest = hashlib.sha256(files[f"Logic/{name}"]).hexdigest()
            logic_guide = logic_guide.replace("{{" + marker + "_SHA256}}", digest)
        guide += logic_guide
    opening_wavs = {}
    page = build(audio, studio_guide=guide, opening_wavs=opening_wavs)
    if au is not None:
        links = []
        for lang, tr_label, en_label in (("tr", "Türkçe", "Turkish"), ("en", "İngilizce", "English")):
            clip = f"{lang}-song"
            if clip not in opening_wavs:
                continue
            pair = io.BytesIO()
            write_archive(pair, {
                f"{clip}-first-two.wav": base64.b64decode(opening_wavs[clip], validate=True),
                OPENING: files[f"Logic/{OPENING}"],
            })
            name = f"Logic/CHIMERA-Opening-{lang}.zip"
            files[name] = pair.getvalue()
            links.append(
                f'<a class="opening-pair" href="{name}" download>'
                f'<span data-ui="tr">{tr_label} · kısa WAV + MIDI (.zip)</span>'
                f'<span lang="en" data-ui="en">{en_label} · short WAV + MIDI (.zip)</span></a>'
            )
        page = page.replace("{{OPENING_PAIRS}}", " · ".join(links))
    files["START-HERE.html"] = page.encode("utf-8")
    excerpt = Path(__file__).with_name("Vocal-Excerpt.html").read_text(encoding="utf-8")
    marker = '<script type="application/json" id="opening-wavs">{}</script>'
    if excerpt.count(marker) != 1:
        raise ValueError("Missing or repeated opening WAV data in excerpt template")
    # Keys are fixed clip IDs and the WAVs are base64, both safe in a JSON script element.
    files["Vocal-Excerpt.html"] = excerpt.replace(marker, marker.replace("{}", json.dumps(opening_wavs))).encode("utf-8")
    with zipfile.ZipFile(audio) as source:
        files["WAV/report.json"] = read_member(source, "report.json", 256 * 1024)
        for language, mode, _, _ in CASES:
            name = f"{language}-{mode}.wav"
            files[f"WAV/{name}"] = read_member(source, name, 512 * 1024)
    with zipfile.ZipFile(studio) as source:
        files[DMG_NAME] = read_member(source, DMG_NAME, 12 * 1024 * 1024)
        files["PREVIEW-PROVENANCE.txt"] = read_member(source, "PREVIEW-PROVENANCE.txt", 4096)
    files["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in files.items()
    ).encode("ascii")
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staged = Path(tmp) / "kit.zip"
        write_archive(staged, files)
        staged.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vocals", type=Path, help="H5 bilingual rehearsal ZIP")
    parser.add_argument("preview", type=Path, help="H5 preview DMG artifact ZIP")
    parser.add_argument("output", type=Path, help="Destination rehearsal kit ZIP")
    parser.add_argument("--chimera-au", type=Path, help="Include the pinned arm64 CHIMERA Preview AU and its MPE rehearsal")
    args = parser.parse_args()
    try:
        build_kit(args.vocals, args.preview, args.output, au=args.chimera_au)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        parser.exit(1, f"{error}\n")
