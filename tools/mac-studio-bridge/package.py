#!/usr/bin/env python3
"""Create the reproducible companion source download, preserving double-click script permissions."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
from io import BytesIO
import sys
here = Path(__file__).resolve().parent
repo = here.parents[1]
files = {name: here / name for name in (
    "Build and Open.command", "Info.plist", "Bridge.h", "Hardware.m", "TouchBar.m", "MIDI.m",
    "MIDIWire.h", "main.m", "wire-test.c", "README.md", "NativeEditor.swift", "NativeEditorHost.h", "build-native-editor.sh", "compile-haptics.sh", "HapticMixer.swift", "haptic-test.swift", "verify-editor.m", "verify-midi.m")}
files.update({"NativeCore/"+p.name:p for p in (here/"NativeCore").iterdir()})
files["LICENSE-AGPL-3.0.txt"] = repo / "docs/mobile-studio/LICENSE.txt"
files["LICENSE-upstream-MIT.txt"] = repo / "LICENSE"
archive = repo / "docs/mac-studio/Tihulu-Mac-Studio-Companion.zip"
data = BytesIO()
with ZipFile(data, "w", compression=ZIP_DEFLATED) as out:
    for name, path in sorted(files.items()):
        entry = ZipInfo("Tihulu Mac Studio Companion/" + name, (2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = (0o100755 if name.endswith(".command") else 0o100644) << 16
        out.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
if "--check" in sys.argv:
    if not archive.exists() or archive.read_bytes() != data.getvalue():
        raise SystemExit("Regenerate with python3 tools/mac-studio-bridge/package.py")
else:
    archive.parent.mkdir(parents=True, exist_ok=True)
    archive.write_bytes(data.getvalue())
