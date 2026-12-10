#!/usr/bin/env python3
"""Stage the checked-in studio editors and verify their offline dependencies."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RESOURCES = PROJECT / "studio/Resources"
PREPARE_VENDOR = PROJECT / "studio/scripts/prepare-hand-landmarker.py"
PUBLIC_SITE = "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/"

# Include static imports, dynamic imports, workers, models and CSS used by pop-outs.
JS_PATH = re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bnew\s+URL\(\s*)["'](\.{1,2}/[^"']+)["']""")
CSS_PATH = re.compile(r"""\burl\(\s*["']?([^)'"]+)""", re.I)


class DocumentLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("src", "href", "data-module") and value:
                self.paths.append(value)


def verify_tree(root):
    root = root.resolve()
    for file in root.rglob("*"):
        if "vendor" in file.relative_to(root).parts:
            continue  # The pinned preparer verifies runtime-generated WASM paths by digest.
        if file.suffix in (".js", ".mjs"):
            paths = JS_PATH.findall(file.read_text(encoding='utf-8'))
        elif file.suffix == ".css":
            paths = CSS_PATH.findall(file.read_text(encoding='utf-8'))
        elif file.suffix == ".html":
            parser = DocumentLinks()
            parser.feed(file.read_text(encoding='utf-8'))
            paths = parser.paths
        else:
            continue
        for url in paths:
            parts = urlsplit(url)
            if parts.scheme or parts.netloc or not parts.path:
                continue
            if parts.path.startswith("/"):
                raise ValueError(f"{file.name}: {url} escapes the per-instance URL")
            target = (file.parent / parts.path).resolve()
            if root not in target.parents or not target.exists():
                raise FileNotFoundError(f"{file.relative_to(root)} requires {url}")
    manifest = json.loads((root / "camera/source.json").read_text(encoding='utf-8'))
    tracker = manifest["versionedAssets"]["standalone-tracker.mjs"]
    if tracker != f'standalone-tracker.{manifest["sourceRevision"]}.mjs':
        raise ValueError("Pocket camera revision and tracker filename differ")
    if not (root / "camera" / tracker).is_file():
        raise FileNotFoundError(tracker)


def rewrite(file, old, new):
    contents = file.read_text(encoding='utf-8')
    if contents.count(old) != 1:
        raise ValueError(f"Expected one {old!r} in {file}")
    file.write_text(contents.replace(old, new), encoding="utf-8")


def pack(root, vendor):
    root.mkdir(parents=True, exist_ok=True)
    for source, target in (("gesture-player", "camera"), ("published-studio-camera", "camera"),
                           ("mobile-studio", "mobile-studio"), ("gamepad-studio", "gamepad-studio"),
                           ("shared", "shared")):
        shutil.copytree(RESOURCES / source, root / target, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("vendor", ".DS_Store"))
    # The shared pad library resolves its instrument models against Scale Piano.
    # Keep the recipes local to the editor without including the piano sample bank.
    (root / "scale-piano").mkdir(exist_ok=True)
    shutil.copy2(RESOURCES / "scale-piano/sound-bank.js", root / "scale-piano/sound-bank.js")
    # This published shim normally points to /gesture on the Mac helper. Both
    # implementations share the same directory inside the plug-in.
    camera = root / "camera"
    manifest = json.loads((camera / "source.json").read_text(encoding='utf-8'))
    tracker = camera / manifest["versionedAssets"]["standalone-tracker.mjs"]
    rewrite(tracker, "../gesture/standalone-tracker.mjs", "./standalone-tracker.mjs")
    rewrite(camera / "index.html", 'href="/gesture/drums.html"', 'href="./drums.html"')
    rewrite(camera / "index.html", 'href="/classic"', 'href="https://tihulu.github.io/Tihulu-Web-Studio/" rel="noreferrer" target="_blank"')
    rewrite(camera / "drums.html", 'href="/gesture/index.html"', 'href="./index.html"')
    rewrite(camera / "drums.html", 'href="/"', f'href="{PUBLIC_SITE}" rel="noreferrer" target="_blank"')
    rewrite(root / "mobile-studio/index.html", 'href="../studios/"',
            f'href="{PUBLIC_SITE}studios/" rel="noreferrer" target="_blank"')
    # Enable the same optional tuning diagnostic used in the public Hand editor.
    rewrite(camera / "index.html", '<p id="route">', '<div id="midiPitchCheck" data-module="../shared/pitch-check.js" hidden></div>\n<p id="route">')
    with (camera / "player.mjs").open("a", encoding="utf-8") as player:
        player.write("\nwindow.TihuluHandFX?.attach({scan: () => findPorts(false), "
                     "capture: capturePerformancePreset, restore: loadPerformancePreset});\n")
    gamepad = HERE.parent / "gamepad"
    subprocess.run([sys.executable, str(gamepad / "prepare.py"), str(root / "gamepad-studio/app.js")], check=True)
    if vendor:
        subprocess.run([sys.executable, str(PREPARE_VENDOR), "--output", str(vendor), "--verify"], check=True)
        shutil.copytree(vendor, camera / "vendor", dirs_exist_ok=True)
    else:
        subprocess.run([sys.executable, str(PREPARE_VENDOR), "--output", str(camera / "vendor")], check=True)
    verify_tree(root)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Build output directory")
    parser.add_argument("--vendor", type=Path, help="Verified local MediaPipe distribution for offline builds")
    args = parser.parse_args()
    pack(args.out, args.vendor)
