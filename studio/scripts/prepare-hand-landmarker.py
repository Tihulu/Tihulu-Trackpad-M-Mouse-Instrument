#!/usr/bin/env python3
"""Populate gesture-player/vendor from pinned upstream packages for offline use."""
import argparse
import hashlib
import io
import shutil
import tarfile
import tempfile
import urllib.request
from pathlib import Path
from zipfile import ZipFile

STUDIO = Path(__file__).resolve().parents[1]
RESOURCE = STUDIO / "Resources" / "gesture-player"
RUNTIME_URL = "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.21.tgz"
RUNTIME_SHA = "343736570f433c0100ffc360dbe70f09cc502a5fc573f5cd95954692edc9cfde"
MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
MODEL_SHA = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"
FILES = {
    "vision_bundle.mjs": "40f4123dfcd75cfa58add046919cc6f52fde66f009ff582997c09ba54c6ba27c",
    "wasm/vision_wasm_internal.js": "4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb",
    "wasm/vision_wasm_internal.wasm": "f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7",
    "wasm/vision_wasm_nosimd_internal.js": "927def7b465c51b86e4b3060f93646aca4e27121f4b8fc0483786e407ea9cf1f",
    "wasm/vision_wasm_nosimd_internal.wasm": "3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4",
}


def download(url, digest):
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read(16 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected file digest at {url}")
    return data


def verify(directory):
    for name, digest in {**FILES, "hand_landmarker.task": MODEL_SHA}.items():
        if hashlib.sha256((directory / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Incorrect dependency: {name}")
    for name in ("NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt"):
        if (directory / name).read_bytes() != (RESOURCE / "licenses" / name).read_bytes():
            raise ValueError(f"Incorrect attribution: {name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=RESOURCE / "vendor")
    parser.add_argument("--from-player-zip", type=Path, help="Use the pinned runtime in a local Mac player ZIP.")
    parser.add_argument("--verify", action="store_true", help="Check existing local assets without a download.")
    args = parser.parse_args()
    if args.verify or args.output.exists():
        verify(args.output)
        return
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as scratch:
        stage = Path(scratch) / "vendor"
        (stage / "wasm").mkdir(parents=True)
        if args.from_player_zip:
            with ZipFile(args.from_player_zip) as archive:
                for name in (*FILES, "hand_landmarker.task"):
                    with archive.open("Tihulu-Mac-Kamera/Player/gesture/vendor/" + name) as member:
                        (stage / name).write_bytes(member.read())
        else:
            with tarfile.open(fileobj=io.BytesIO(download(RUNTIME_URL, RUNTIME_SHA)), mode="r:gz") as archive:
                for name in FILES:
                    with archive.extractfile("package/" + name) as member:
                        (stage / name).write_bytes(member.read())
            (stage / "hand_landmarker.task").write_bytes(download(MODEL_URL, MODEL_SHA))
        for name in ("NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt"):
            shutil.copyfile(RESOURCE / "licenses" / name, stage / name)
        verify(stage)
        stage.rename(args.output)


if __name__ == "__main__":
    main()
