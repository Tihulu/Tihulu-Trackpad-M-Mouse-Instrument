#!/usr/bin/env python3
"""Build the self-contained macOS source Preview with its HTTPS mobile player."""
import argparse
from pathlib import Path
import runpy
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

STUDIO = Path(__file__).resolve().parents[1]
REPO = STUDIO.parent
LAUNCHER = STUDIO / "Resources/mac-camera-launcher"


def write_file(archive, name, body, executable=False):
    entry = ZipInfo("Tihulu-Mac-Mobil/" + name)
    entry.create_system = 3
    entry.external_attr = (0o100755 if executable else 0o100644) << 16
    archive.writestr(entry, body, compress_type=ZIP_DEFLATED, compresslevel=7)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vendor", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    prepare = runpy.run_path(str(STUDIO / "scripts/prepare-hand-landmarker.py"))
    prepare["verify"](args.vendor)
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()
    # Read committed source, so temporary files or another checkout cannot enter the bundle.
    import io
    import tarfile
    source = subprocess.check_output(["git", "archive", revision, "studio", "docs", "tools",
                                      "LICENSE", "LICENSE-MIT", "LICENSING.md", "README.md"], cwd=REPO)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.output, "w") as archive, tarfile.open(fileobj=io.BytesIO(source)) as tree:
        for member in tree:
            if member.isfile():
                write_file(archive, "Source/" + member.name, tree.extractfile(member).read(), member.mode & 0o111)
        for name in (*prepare["FILES"], "hand_landmarker.task", "NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt"):
            write_file(archive, "Source/studio/Resources/gesture-player/vendor/" + name, (args.vendor / name).read_bytes())
        write_file(archive, "Preview-Derle.command", (LAUNCHER / "Preview-Derle.command").read_bytes(), True)
        write_file(archive, "OKU.txt", (LAUNCHER / "Mobil-Yardim.txt").read_bytes())
        write_file(archive, "REVISION.txt", (revision + "\n").encode())


if __name__ == "__main__":
    main()
