"""Inspect mobile idle setup wiring at a Git revision. No GUI or MIDI activation."""
import pathlib
import subprocess
import sys
repo, rev = sys.argv[1:]
def source(path):
    return subprocess.check_output(["git", "-C", repo, "show", rev+":"+path], text=True)
view = source("studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift")
panel = view.split("private func deviceConnectionPanel(", 1)[1].split("private var gamepadRequired", 1)[0]
host = source("studio/Sources/NoSpeakerStudio/StudioController.swift")
position = panel.find("else if let notice = studio.builderDeviceRecoveryNotice")
checks = {
    "recovery precedes idle pairing": 0 <= position < panel.index('Text(mapped ? "Use the existing routes'),
    "device panel shows the notice": position >= 0 and "Text(notice)" in panel[position:],
    "device retry is scoped": "studio.retryStoppedBuilderOutput()" in panel,
    "host rechecks before retry": "guard builderDeviceRecoveryNotice != nil else { return }" in host,
}
for name, passed in checks.items():
    print(("PASS " if passed else "FAIL ")+name)
print(f"{sum(checks.values())}/{len(checks)} source wiring checks")
sys.exit(not all(checks.values()))
