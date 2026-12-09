# SPDX-License-Identifier: AGPL-3.0-only
"""Build the offline, per-instance studio editors, with the bridge before app startup."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("--out", required=True, type=Path)
parser.add_argument("--vendor", type=Path)
args = parser.parse_args()
args.out.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=args.out.parent) as temp:
    root = Path(temp) / "www"
    command = [sys.executable, str(here / "hand/pack_assets.py"), "--out", str(root)]
    if args.vendor:
        command += ["--vendor", str(args.vendor)]
    subprocess.run(command, check=True)
    shutil.copy2(here / "bridge.js", root / "bridge.js")
    shutil.copy2(here / "gamepad/mac-controller.js", root / "mac-controller.js")
    shutil.copy2(here / "pocket/system-midi.js", root / "pocket-system-midi.js")
    for studio, directory in (("hand", "camera"), ("pocket", "mobile-studio"), ("gamepad", "gamepad-studio")):
        shutil.copy2(here / studio / "adapter.js", root / (studio + "-adapter.js"))
        files = [root / directory / "index.html"]
        if studio == "hand":
            files.append(root / directory / "drums.html")
        for file in files:
            html = file.read_text(encoding='utf-8')
            if html.count("<head>") != 1:
                raise ValueError(f"Cannot locate the document head in {file}")
            startup = ["boot", "bridge", studio + "-adapter"]
            if studio == "gamepad":
                startup.append("mac-controller")
            scripts = "".join(f'<script src="../{script}.js"></script>' for script in startup)
            file.write_text(html.replace("<head>", "<head>" + scripts, 1), encoding="utf-8")
    archive = Path(temp) / "editor.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED) as output:
        for file in sorted(root.rglob("*")):
            if file.is_file():
                output.write(file, file.relative_to(root))
    archive.replace(args.out)
