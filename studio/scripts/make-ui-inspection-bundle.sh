#!/bin/sh
set -eu

if [ "$#" -ne 1 ] || [ ! -x "$1" ]; then
    echo "Usage: sh $0 /absolute/path/to/debug/NoSpeakerStudio" >&2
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
