"""Package the shared chord importer for Scale Piano's per-instance browser session."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
RESOURCES = HERE.parents[1] / "studio/Resources"


def pack(output):
    files = {"scale-library/" + file.name: file for file in (HERE / "song-import").iterdir() if file.is_file()}
    for name in ("song-import.mjs", "song-import-core.mjs", "song-import.css", "world-scales.js"):
        files["shared/" + name] = RESOURCES / "shared" / name
    files["camera/scale-catalog.mjs"] = RESOURCES / "gesture-player/scale-catalog.mjs"
    files["bridge.js"] = HERE.parent / "studios/bridge.js"
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name, file in sorted(files.items()):
            archive.write(file, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    pack(parser.parse_args().out)
