#!/bin/bash
# Real debug Studio scene; isolated bundle defaults, no startup hardware.
set -euo pipefail
[ "$#" -eq 2 ] || { echo "Usage: $0 debug-executable evidence-directory" >&2; exit 2; }
bin="$1"
evidence="$2"
mkdir -p "$evidence"
evidence="$(cd "$evidence" && pwd)"
previews=(play-setup studio-pocket studio-hand studio-gamepad studio-scale custom-mappings touch-bar performance-home midi-routing mac-studio-surfaces live-routes performance-stage performance-stage-focused performance-stage-native)
rm -f "$evidence/layout.txt" "$evidence/launch.log"
for preview in "${previews[@]}"; do rm -f "$evidence/$preview.png"; done
bundle="$(sh "$(dirname "$0")/make-ui-inspection-bundle.sh" "$bin" --with-stage-assets)"
root="$(dirname "$bundle")"
pid=""
cleanup() {
  if [ -n "$pid" ]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf "$root"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"$bundle/Contents/MacOS/NoSpeakerStudio" --tihulu-window-layout-audit "$evidence/layout.txt" >"$evidence/launch.log" 2>&1 &
pid=$!
for ((i=0;i<150;i++)); do
  if [ -s "$evidence/layout.txt" ]; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep 1
done
cat "$evidence/launch.log"
if [ ! -s "$evidence/layout.txt" ]; then
  echo "No real-window audit report; layout gate failed." >&2
  exit 1
fi
cat "$evidence/layout.txt"
grep -Fxq 'LAYOUT_AUDIT scenarios=48 failures=0' "$evidence/layout.txt"
grep -Fxq 'MAC_STUDIO_NATIVE_VIEWS PASS' "$evidence/layout.txt"
grep -Fxq 'SWIFT_WINDOWS_AND_CONCURRENT_INPUTS PASS' "$evidence/layout.txt"
for preview in "${previews[@]}"; do
    test -s "$evidence/$preview.png"
done
! grep -Eq '(^| )FAIL(:|$)' "$evidence/layout.txt"

# Use the shipped pairing control with an isolated, hardware-free failure fixture.
src="$(cd "$(dirname "$0")/.." && pwd)"
swiftc -parse-as-library "$src/Sources/NoSpeakerStudio/BuilderPairingAction.swift" \
    "$src/scripts/test-builder-pairing-focus.swift" -o "$root/pairing-focus"
"$root/pairing-focus" -AppleKeyboardUIMode 3 | tee "$evidence/pairing-focus.txt"
