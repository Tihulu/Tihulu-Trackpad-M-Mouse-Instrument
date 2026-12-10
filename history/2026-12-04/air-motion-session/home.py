"""Check the first navigation choice in the shared Basic/Pro SwiftUI source."""
from pathlib import Path
import re
import sys

source = Path(sys.argv[1]).read_text()
home = source.split('Text("Play Setup").font(.largeTitle.bold())', 1)[1].split('deviceConnectionPanel {', 1)[0]
if 'instrumentChooser' in home:
    home = source.split('private var instrumentChooser: some View {', 1)[1].split('private func jumpToInstrument', 1)[0]
def button(label):
    match = re.search(r'Button\("' + re.escape(label) + r'"\)\s*\{([^}]+)\}', home)
    return match.group(1).strip() if match else ''
def destination(label, anchor, setup=''):
    body = button(label)
    return setup in body and ('jumpToInstrument("' + anchor + '")') in body and source.count('.id("' + anchor + '")') == 1

cases = {
    'Air Drums existing guarded sheet': button('Open Air Drums Studio') == 'showAirDrumStudio = true' and '.disabled(studio.patchRunning || studio.groupGamepadsRunning)' in home,
    'Gamepad existing preset and recovery panel': destination('Gamepad','builder-device-setup','setupDevice = .gamepad') and 'gamepadQuickSetup' in source,
    'MIDI Keyboard existing expanded panel': destination('MIDI Keyboard','builder-keyboard-setup','keyboardSetupExpanded = true') and 'isExpanded: $keyboardSetupExpanded' in source,
    'Jam existing ensemble panel': destination('Jam Session','builder-jam-setup') and 'GroupBox("Orchestra & Jam' in source,
}
cases['Air & Motion existing camera helper'] = destination('Air & Motion','builder-air-motion') and bool(re.search(r'AirHandsHelperPanel\(patch: \$draft, physical: \$physical\)\s*\.disabled\(studio.patchRunning\)\.id\("builder-air-motion"\)', source))
for name, passed in cases.items():
    print('PASS' if passed else 'FAIL', name)
assert all(cases.values())
