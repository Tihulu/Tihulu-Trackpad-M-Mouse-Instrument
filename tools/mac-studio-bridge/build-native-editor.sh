#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
cd "$(dirname "$0")"
app="$1"
ref=a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812
cache="build/source-$ref.git"
if [[ -n "${TIHULU_MAC_EDITOR_SOURCE:-}" ]]; then
  cache="$TIHULU_MAC_EDITOR_SOURCE"
elif ! git --git-dir="$cache" cat-file -e "$ref^{commit}" 2>/dev/null; then
  git init --bare "$cache" >/dev/null
  git --git-dir="$cache" fetch --depth=1 --no-tags https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git "$ref"
fi
work="build/native-editor-$ref"
mkdir -p "$work"
git -C "$cache" archive "$ref" studio/Package.swift studio/Sources studio/Resources studio/logic studio/NOTICE studio/ATTRIBUTION.md studio/LICENSE-MIT studio/LICENSING.md studio/LICENSE LICENSE | tar -xf - -C "$work"
# Build a dynamic product from the same sources. Only the top-level app entry and
# the initial instrument selection differ. All device views and engines stay original.
python3 - "$work/studio" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
def replace(path, old, new):
    txt=path.read_text()
    if txt.count(old)!=1: raise SystemExit('Unexpected pinned source in '+str(path))
    path.write_text(txt.replace(old,new))
pkg=root/'Package.swift'
replace(pkg,'.executable(name: "NoSpeakerStudio", targets: ["NoSpeakerStudio"])',
            '.library(name: "MacStudioDeviceEditor", type: .dynamic, targets: ["NoSpeakerStudio"])')
replace(pkg,'.executableTarget(\n            name: "NoSpeakerStudio"', '.target(\n            name: "NoSpeakerStudio"')
# Never run two application delegates in the same process.
entry=root/'Sources/NoSpeakerStudio/StudioApp.swift'
entry.write_text(entry.read_text().split('@main\nstruct NoSpeakerStudioApp: App')[0]+'\n#endif\n')
controller=root/'Sources/NoSpeakerStudio/StudioController.swift'
inspection='Bundle.main.object(forInfoDictionaryKey: "TIHULUInspectUI") as? Bool == true\n        #else\n        false'
replace(controller,inspection,inspection[:-len('false')]+'CommandLine.arguments.contains("--verify-mac-studio-editors")')
view=root/'Sources/NoSpeakerStudio/ContentView.swift'
replace(view,'@State private var mode: StudioMode? = .performance',
             '@State private var mode: StudioMode? = MacStudioDeviceEditor.initialMode')
replace(view,'@State private var touchDraft = TouchDraft()',
             '@State private var touchDraft = TouchDraft(surfaceSelection: MacStudioDeviceEditor.initialSurface)')
# Preserve the shared native page, but select the requested physical control on arrival.
replace(view,'@State private var setupExpanded: Bool?',
             '@State private var setupExpanded: Bool? = MacStudioDeviceEditor.initialTiltPanel.map { $0 == .touchBar }')
replace(view,'@State private var hingeExpanded: Bool?',
             '@State private var hingeExpanded: Bool? = MacStudioDeviceEditor.initialTiltPanel.map { $0 == .lid }')
tilt_header='VStack(alignment: .leading, spacing: 18) {\n                PageHeader(\n                    title: "Touch Bar & Tilt"'
replace(view,'ScrollView {\n            '+tilt_header,'MacStudioTiltScroll {\n            '+tilt_header)
for body, panel in (('setupDetails','touchBar'),('tiltControls','lid')):
    original=body+'.padding(.top, 8)\n                    }'
    replace(view,original,body+'.padding(.top, 8).background(StudioLayoutMarker("panel-'+panel+'"))\n                    }.id("'+panel+'")')
picker='.frame(width: 310)\n                    .disabled(studio.touchRunning)'
replace(view,picker,picker+'\n                    .background(StudioLayoutMarker("surface-" + surfaceSelection.rawValue))')
# SwiftPM checks that tests referenced by the manifest have directories.
for name in ('NoSpeakerCoreTests','NoSpeakerMacTests'):
    target=root/'Tests'/name
    target.mkdir(parents=True,exist_ok=True)
    (target/'Placeholder.swift').write_text('// Device editor distribution package.\n')
PY
cp NativeEditor.swift "$work/studio/Sources/NoSpeakerStudio/"
swift build --package-path "$work/studio" -c release --product MacStudioDeviceEditor -Xswiftc -DTIHULU_GROUP_REMOTE_LIVE
bin=$(swift build --package-path "$work/studio" -c release --show-bin-path)
mkdir -p "$app/Contents/Frameworks" "$app/Contents/Resources"
cp "$bin/libMacStudioDeviceEditor.dylib" "$app/Contents/Frameworks/"
codesign --force --sign - "$app/Contents/Frameworks/libMacStudioDeviceEditor.dylib"
mkdir -p "$app/Contents/Resources/NativeEditor-Licenses"
cp "$work/studio/LICENSE" "$work/studio/LICENSING.md" "$work/studio/NOTICE" "$work/studio/ATTRIBUTION.md" "$work/studio/LICENSE-MIT" "$app/Contents/Resources/NativeEditor-Licenses/"
cp -R "$work/studio/Resources/." "$app/Contents/Resources/"
cp "$work/studio/logic/Tihulu-World-Live.js" "$app/Contents/Resources/"
