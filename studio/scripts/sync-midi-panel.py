#!/usr/bin/env python3
"""Keep the paired/offline Hand player on the shared MIDI panel implementation."""
import argparse
from pathlib import Path
import sys

STUDIO = Path(__file__).resolve().parents[1]
SHARED = STUDIO / "Resources/mobile-studio"
HAND = STUDIO / "Resources/gesture-player"
PANEL_ASSETS = (
    "midi-panel.js", "midi-panel.css", "panel-template.js", "panel-presets.js",
    "panel-controls.js", "instrument-profiles.js", "note-range.js",
)


def sync(check=False):
    mismatches = []
    for name in PANEL_ASSETS:
        source, target = SHARED / name, HAND / name
        data = source.read_bytes()
        if target.is_file() and target.read_bytes() == data:
            continue
        if check:
            mismatches.append(name)
        else:
            target.write_bytes(data)
    if mismatches:
        raise ValueError("Refresh the shared Hand MIDI panel with sync-midi-panel.py: " + ", ".join(mismatches))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        sync(args.check)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
