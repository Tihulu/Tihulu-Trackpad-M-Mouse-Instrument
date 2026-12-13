#!/usr/bin/env python3
"""Package the offline Hand Studio Mac browser player from local, pinned assets."""
import argparse
from pathlib import Path
import re
import runpy
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

STUDIO = Path(__file__).resolve().parents[1]
PLAYER = STUDIO / "Resources" / "gesture-player"
LAUNCHER = STUDIO / "Resources" / "mac-camera-launcher"
GESTURE_ASSETS = (
    "midi-panel.js", "midi-panel.css", "panel-template.js", "panel-presets.js", "panel-controls.js", "instrument-profiles.js", "note-range.js",
    "index.html", "style.css", "player.mjs", "hand-tracker.mjs", "standalone-tracker.mjs",
    "music.mjs", "scale-catalog.mjs", "practice-scales.mjs", "output.mjs", "hand-voices.mjs", "legend.mjs", "keyboard-bridge.mjs", "expressive-helpers.mjs", "paired-hands-worker.js",
    "drums.html", "drums.css", "drums.mjs", "drum-player.mjs",
    "pen-tracker.mjs", "pen-shaft-vision.mjs", "pen-color-shafts.mjs", "pen-kit.mjs", "pen-camera.mjs", "drum-midi.mjs", "performance-timers.mjs", "drum-pattern.mjs", "accompaniment-clock.mjs", "camera-accompaniment.mjs",
    "camera-language.mjs", "camera-presets.mjs", "song-repertoire.mjs", "chord-note-editor.mjs", "free-assign.mjs", "free-pitches.mjs",
    "song-workspace.mjs", "song-player.mjs", "song-library.mjs",
    "kimseye-score.mjs", "kimseye-arrangement.mjs", "SONG_DATA_LICENSE.md",
)
SHARED_SONG_ASSETS = ("song-import.mjs", "song-import-core.mjs", "song-import.css", "song-search.mjs", "world-scales.js")
NOTICES = ("LICENSE", "LICENSE-MIT", "LICENSING.md", "ATTRIBUTION.md", "NOTICE")


def swift_literal(source, name):
    start = 'private static let ' + name + ' = #"""\n'
    if source.count(start) != 1:
        raise ValueError(f"Cannot identify the native {name} template.")
    value, end, _ = source.split(start, 1)[1].partition('\n"""#')
    if not end:
        raise ValueError(f"Incomplete native {name} template.")
    return value


def replace_once(text, original, replacement):
    if text.count(original) != 1:
        raise ValueError(f"Standalone player template has changed: {original}")
    return text.replace(original, replacement)


def archive_contents(vendor):
    runpy.run_path(str(STUDIO / "scripts" / "sync-midi-panel.py"))["sync"](check=True)
    dependencies = runpy.run_path(str(STUDIO / "scripts" / "prepare-hand-landmarker.py"))
    dependencies["verify"](vendor)
    vendor_names = (*dependencies["FILES"], "hand_landmarker.task", "NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt")

    files = {
        "Mac-Kamera.command": LAUNCHER / "Mac-Kamera.command",
        "Mac-Telefon-Tablet.command": LAUNCHER / "Mac-Telefon-Tablet.command",
        "Telefon-Tablet.txt": LAUNCHER / "Telefon-Tablet.txt",
        "Yardim.txt": LAUNCHER / "Yardim.txt",
        "Player/serve.py": LAUNCHER / "serve.py",
        "Player/lan.py": LAUNCHER / "lan.py",
    }
    files.update({"Player/" + name: STUDIO / name for name in NOTICES})
    files.update({"Player/gesture/" + name: PLAYER / name for name in GESTURE_ASSETS})
    files.update({"Player/shared/" + name: STUDIO / "Resources/shared" / name for name in SHARED_SONG_ASSETS})
    files["Player/camera/scale-catalog.mjs"] = PLAYER / "scale-catalog.mjs"
    files.update({"Player/gesture/vendor/" + name: vendor / name for name in vendor_names})
    contents = {name: path.read_bytes() for name, path in files.items()}
    contents["Player/LICENSING.md"] = contents["Player/LICENSING.md"].replace(
        b"(Resources/gesture-player/SONG_DATA_LICENSE.md)", b"(gesture/SONG_DATA_LICENSE.md)")

    remote = (STUDIO / "Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift").read_text(encoding="utf-8")
    local_page = replace_once(
        swift_literal(remote, "page"),
        "<body><h1>Tihulu Instrument Remote</h1>",
        '<body class="localWebcam"><h1>Mac Camera</h1><a href="/">Back to Hand Studio</a>',
    )
    local_script = replace_once(swift_literal(remote, "script"), "__WEBCAM_STANDALONE__", "yes")
    contents["Player/index.html"] = local_page.encode()
    contents["Player/control.js"] = local_script.encode()
    return contents


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vendor", type=Path, required=True, help="Verified local MediaPipe model and runtime directory.")
    parser.add_argument("--output", type=Path, required=True, help="Path for the downloadable Mac ZIP.")
    parser.add_argument("--revision", help="Exact 40-character source commit recorded in Revision.txt.")
    args = parser.parse_args()
    if args.revision is not None and not re.fullmatch(r"[0-9a-fA-F]{40}", args.revision):
        parser.error("--revision requires a full 40-character hexadecimal Git commit.")
    contents = archive_contents(args.vendor)
    if args.revision is not None:
        contents["Revision.txt"] = (args.revision.lower() + "\n").encode("ascii")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as stage:
        build = Path(stage) / "hand-studio.zip"
        with ZipFile(build, "w") as archive:
            for name in sorted(contents):
                # ZipInfo defaults to 1980-01-01, independent of source file timestamps.
                entry = ZipInfo("Tihulu-Mac-Kamera/" + name)
                entry.create_system = 3
                mode = 0o100755 if name.endswith(".command") else 0o100644
                entry.external_attr = mode << 16
                archive.writestr(entry, contents[name], compress_type=ZIP_DEFLATED, compresslevel=7)
        build.replace(args.output)
    print(args.output)


if __name__ == "__main__":
    main()
