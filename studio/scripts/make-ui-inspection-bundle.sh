#!/bin/sh
set -eu

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ ! -x "$1" ] || { [ "$#" -eq 2 ] && [ "$2" != "--with-stage-assets" ]; }; then
    echo "Usage: sh $0 /absolute/path/to/debug/NoSpeakerStudio [--with-stage-assets]" >&2
    exit 2
fi
if [ "$(uname -s)" != Darwin ]; then
    echo "Studio UI inspection requires macOS." >&2
    exit 2
fi

# Release builds omit this marker with the debug inspection branch. Refuse
# to package a binary that would take the normal hardware startup path.
if ! strings -a "$1" | grep -Fx 'TIHULUInspectUI' >/dev/null; then
    echo "The binary does not include the debug inspection marker." >&2
    exit 2
fi

umask 077
root=$(mktemp -d "${TMPDIR:-/tmp}/tihulu-ui-inspection.XXXXXXXX")
bundle="$root/Tihulu Instrument UI Inspection.app"
plist="$bundle/Contents/Info.plist"
mkdir -p "$bundle/Contents/MacOS"
cp "$1" "$bundle/Contents/MacOS/NoSpeakerStudio"
if [ "${2:-}" = "--with-stage-assets" ]; then
    src="$(cd "$(dirname "$0")/.." && pwd)"
    assets="$bundle/Contents/Resources"
    mkdir -p "$assets"
    cp -R "$src/Resources/mobile-studio" "$src/Resources/scale-piano" "$src/Resources/published-studio-camera" "$src/Resources/gamepad-studio" "$src/Resources/gesture-player" "$src/Resources/shared" "$assets/"
    cp "$src/Resources/studio-midi.js" "$src/Resources/MacStudio-tr.json" "$src/Resources/PocketDAW-de.json" "$assets/"
    if [ ! -d "$assets/gesture-player/vendor" ]; then
        python3 "$src/scripts/prepare-hand-landmarker.py" \
            --from-player-zip "$src/../downloads/hand-studio/Tihulu-Mac-Kamera-Canli-Takip.zip" \
            --output "$assets/gesture-player/vendor" >&2
    fi
fi

plutil -create xml1 "$plist"
plutil -insert CFBundleExecutable -string NoSpeakerStudio "$plist"
plutil -insert CFBundleIdentifier -string "com.tihulu.instrument.ui-inspection.${root##*.}" "$plist"
plutil -insert CFBundleName -string 'Tihulu Instrument UI Inspection' "$plist"
plutil -insert CFBundlePackageType -string APPL "$plist"
plutil -insert CFBundleVersion -string 1 "$plist"
plutil -insert TIHULUInspectUI -bool YES "$plist"
plutil -lint -s "$plist"
codesign --force --sign - "$bundle" >&2
codesign --verify "$bundle"
printf '%s\n' "$bundle"
