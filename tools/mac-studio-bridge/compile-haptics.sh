#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
app=${1:?Pass the path to the companion application bundle}
dst="$app/Contents/Frameworks/TihuluStudioHaptics.dylib"
mkdir -p "$app/Contents/Frameworks"
xcrun --sdk macosx swiftc -O -swift-version 5 -parse-as-library -emit-library \
  -target "$(uname -m)-apple-macosx13.0" -module-name TihuluStudioHaptics \
  -Xlinker -install_name -Xlinker @rpath/TihuluStudioHaptics.dylib \
  NativeCore/*.swift HapticMixer.swift -o "$dst"
testbin=$(mktemp -d)
trap 'rm -f "$testbin/check"; rmdir "$testbin"' EXIT
xcrun --sdk macosx swiftc -swift-version 5 -parse-as-library NativeCore/*.swift HapticMixer.swift haptic-test.swift -o "$testbin/check"
"$testbin/check"
codesign --force --sign - "$dst"
