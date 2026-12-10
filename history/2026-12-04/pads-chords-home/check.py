"""Check Play Setup navigation wiring. Pass the NoSpeakerStudio source directory."""
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
builder = (root / "InstrumentBuilderView.swift").read_text()
shell = (root / "ContentView.swift").read_text()
editor = (root / "CustomSurfacePadEditor.swift").read_text()
chooser = builder.split("private var instrumentChooser:", 1)[1].split("private func jumpToInstrument", 1)[0]
menu = chooser.partition('Menu("Pads & Chords") {')[2].partition('.background(StudioLayoutMarker')[0]
expected_action = r'Button\("Design custom pads"\)\s*\{\s*customPadsExpanded = true\s+jumpToInstrument\("builder-custom-pads"\)\s*\}'
cases = {
    "open and scroll on every custom-pad selection": bool(re.search(expected_action, menu)),
    "existing editor and disclosure share expansion state": (
        builder.count("CustomSurfacePadEditor(") == 1
        and bool(re.search(r'CustomSurfacePadEditor\(expanded: \$customPadsExpanded\)\s*\.id\("builder-custom-pads"\)', builder))
        and "@Binding var expanded: Bool" in editor and "isExpanded:$expanded" in editor
    ),
    "show existing chord strip idempotently": (
        'Button("Show chord pads", action: openChordPads)' in menu
        and 'InstrumentBuilderView(openChordPads: { showChordStrip = true }' in shell
        and "if showChordStrip && mode != .chords" in shell
        and "ChordPadPanel(compact: true).padding(8)" in shell
    ),
    "hosted window audit measures chooser entry": (
        'StudioLayoutMarker("play-setup-pads-chords")' in chooser
        and '("play-setup-pads-chords", "PADS_CHORDS_ENTRY")' in shell
        and "StudioLayoutGeometry.contains(window.contentLayoutRect, frame)" in shell
    ),
}
for label, passed in cases.items():
    print("PASS" if passed else "FAIL", label)
sys.exit(0 if all(cases.values()) else 1)
