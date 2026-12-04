#!/usr/bin/env python3
"""Build the self-contained macOS source Preview with its HTTPS mobile player."""
import argparse
import hashlib
import io
from pathlib import Path
import runpy
import subprocess
import tarfile
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

STUDIO = Path(__file__).resolve().parents[1]
REPO = STUDIO.parent
LAUNCHER = STUDIO / "Resources/mac-camera-launcher"


def write_file(archive, name, body, executable=False):
    entry = ZipInfo("Tihulu-Mac-Mobil/" + name)
    entry.create_system = 3
    entry.external_attr = (0o100755 if executable else 0o100644) << 16
    archive.writestr(entry, body, compress_type=ZIP_DEFLATED, compresslevel=7)


def pack_wasm(vendor, names):
    # A shared dictionary compresses the common code in the SIMD and scalar builds.
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w:xz", preset=7, format=tarfile.USTAR_FORMAT) as bundle:
        for name in sorted(names, key=lambda n: (Path(n).suffix, n)):
            body = (vendor / name).read_bytes()
            member = tarfile.TarInfo(name)
            member.size = len(body)
            bundle.addfile(member, io.BytesIO(body))
    return data.getvalue()


def restore_wasm(bundle, prepare, names):
    vendor = STUDIO / "Resources/gesture-player/vendor"
    try:
        prepare["verify"](vendor)
        return
    except (FileNotFoundError, ValueError):
        pass
    # Stage pinned, regular files only. A retry can safely finish an interrupted restore.
    with tempfile.TemporaryDirectory(dir=vendor) as scratch, tarfile.open(bundle, "r:xz") as archive:
        stage = Path(scratch)
        for name in names:
            member = archive.getmember(name)
            if not member.isfile():
                raise ValueError(f"Missing camera runtime file: {name}")
            body = archive.extractfile(member).read()
            if hashlib.sha256(body).hexdigest() != prepare["FILES"][name]:
                raise ValueError(f"Incorrect camera runtime file: {name}")
            (stage / Path(name).name).write_bytes(body)
        (vendor / "wasm").mkdir(exist_ok=True)
        for name in names:
            (stage / Path(name).name).replace(vendor / name)
    prepare["verify"](vendor)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--output", type=Path)
    mode.add_argument("--restore-wasm", type=Path, help="Prepare the extracted mobile Preview before building.")
    parser.add_argument("--vendor", type=Path)
    args = parser.parse_args()
    prepare = runpy.run_path(str(STUDIO / "scripts/prepare-hand-landmarker.py"))
    wasm = [name for name in prepare["FILES"] if name.startswith("wasm/")]
    if args.restore_wasm:
        return restore_wasm(args.restore_wasm, prepare, wasm)
    if not args.vendor:
        parser.error("--output requires --vendor")
    prepare["verify"](args.vendor)
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()
    # Read committed source, so temporary files or another checkout cannot enter the bundle.
    source = subprocess.check_output(["git", "archive", revision, "studio", "docs", "tools",
                                      "LICENSE", "LICENSE-MIT", "LICENSING.md", "README.md"], cwd=REPO)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.output, "w") as archive, tarfile.open(fileobj=io.BytesIO(source)) as tree:
        for member in tree:
            if member.isfile():
                write_file(archive, "Source/" + member.name, tree.extractfile(member).read(), member.mode & 0o111)
        write_file(archive, "Camera-WASM.tar.xz", pack_wasm(args.vendor, wasm))
        loose = [name for name in prepare["FILES"] if name not in wasm]
        for name in (*loose, "hand_landmarker.task", "NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt"):
            write_file(archive, "Source/studio/Resources/gesture-player/vendor/" + name, (args.vendor / name).read_bytes())
        write_file(archive, "Preview-Derle.command", (LAUNCHER / "Preview-Derle.command").read_bytes(), True)
        write_file(archive, "OKU.txt", (LAUNCHER / "Mobil-Yardim.txt").read_bytes())
        write_file(archive, "REVISION.txt", (revision + "\n").encode())


if __name__ == "__main__":
    main()
