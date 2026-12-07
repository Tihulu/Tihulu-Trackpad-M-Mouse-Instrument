#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)" != Darwin ]]; then echo 'This companion needs macOS 13 or later.'; exit 1; fi
if ! xcrun --find clang >/dev/null 2>&1; then
  echo 'Apple Command Line Tools are required. Install them with xcode-select --install, then reopen this file.'
  exit 1
fi
app='build/Tihulu Mac Studio.app'
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/Info.plist"
xcrun --sdk macosx clang -O2 -fobjc-arc -fblocks -mmacosx-version-min=13.0 -Wall -Wextra \
  -Wno-unused-parameter -Wno-deprecated-declarations -Werror=implicit-function-declaration \
  -framework AppKit -framework WebKit -framework CoreGraphics -framework IOKit -framework CoreMIDI \
  main.m Hardware.m TouchBar.m MIDI.m -o "$app/Contents/MacOS/TihuluMacStudio"
bash compile-haptics.sh "$app"
bash build-native-editor.sh "$app"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "Built $PWD/$app"
if [[ "${1:-}" != --build-only ]]; then open "$app"; fi
