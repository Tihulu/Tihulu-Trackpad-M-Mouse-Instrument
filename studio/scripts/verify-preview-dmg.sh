#!/bin/sh
# Read-only preview DMG inspection. Never installs, launches or kills an app.
set -eu
fail() { printf '%s\n' "Preview verification: $*" >&2; exit 1; }
[ "$#" -eq 3 ] || fail "usage: verify-preview-dmg.sh DMG CHECKSUM EXPECTED_CHECKOUT_SHA"
[ "$(uname -s)" = Darwin ] || fail "macOS is required"
DMG=$1
SUM=$2
EXPECTED_SHA=$3
case "$EXPECTED_SHA" in *[!0-9a-f]*|'') fail "invalid checkout SHA";; esac
[ "${#EXPECTED_SHA}" -eq 40 ] || fail "invalid checkout SHA length"
[ -f "$DMG" ] && [ -f "$SUM" ] || fail "missing artifact or checksum"
NAME=$(basename "$DMG")
[ "$NAME" = "Tihulu-0.3.0-preview.dmg" ] || fail "unexpected artifact name"
EXPECTED=$(awk -v name="$NAME" 'NF == 2 && $2 == name {print $1}' "$SUM")
ACTUAL=$(shasum -a 256 "$DMG" | awk '{print $1}')
[ "$EXPECTED" = "$ACTUAL" ] || fail "checksum mismatch"
# Verify once after the checksum, with narrowly scoped transient retries.
. "$(dirname "$0")/diskimage-retry.sh"
diskimage_retry hdiutil verify "$DMG"
MOUNT=$(mktemp -d "${TMPDIR:-/tmp}/tihulu-preview-check.XXXXXX")
cleanup() {
    if [ "$MOUNTED" = yes ]; then
        hdiutil detach "$MOUNT" -quiet || { echo "Could not detach preview inspection mount: $MOUNT" >&2; return 1; }
    fi
    rmdir "$MOUNT"
}
MOUNTED=no
# Preserve a verification failure; also fail a successful inspection when
# detach or removal fails. A plain EXIT trap returning 1 is not sufficient.
finish() {
    status=$?
    trap - EXIT
    cleanup || status=1
    exit "$status"
}
trap finish EXIT
trap 'exit 1' HUP INT TERM
hdiutil attach "$DMG" -readonly -nobrowse -mountpoint "$MOUNT" -quiet
MOUNTED=yes
APP="$MOUNT/Tihulu Trackpad & M. Mouse Instrument Preview.app"
[ -d "$APP" ] && [ ! -L "$APP" ] || fail "missing isolated preview app"
[ ! -e "$MOUNT/Tihulu Trackpad & M. Mouse Instrument.app" ] || fail "stable app present in preview image"
PLIST="$APP/Contents/Info.plist"
plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$PLIST"; }
plutil -lint "$PLIST"
[ "$(plist CFBundleIdentifier)" = com.tihulu.trackpadmmouseinstrument.preview ] || fail "wrong bundle identifier"
[ "$(plist TIHULUBuildChannel)" = preview ] || fail "wrong build channel"
[ "$(plist CFBundleShortVersionString)" = 0.3.0 ] || fail "wrong version"
[ "$(plist NoSpeakerBuildSHA)" = "$EXPECTED_SHA" ] || fail "wrong checkout commit"
[ "$(plist CFBundleDisplayName)" = "Tihulu Instrument Preview" ] || fail "wrong display name"
[ -x "$APP/Contents/MacOS/NoSpeakerStudio" ] || fail "missing executable"
[ -s "$APP/Contents/Resources/prepare-webcam-lan.sh" ] || fail "missing private LAN certificate setup"
HAND="$APP/Contents/Resources/gesture-player"
[ -s "$HAND/player.mjs" ] && [ -s "$HAND/paired-hands-worker.js" ] || fail "missing camera player"
python3 "$(dirname "$0")/prepare-hand-landmarker.py" --verify --output "$HAND/vendor" || fail "camera runtime or model differs from pinned assets"
# The installed file graph must match this checkout, including every ES module
# and the bridge injected by the two native Studio windows.
RESOURCE_SOURCE="$(cd "$(dirname "$0")/../Resources" && pwd)"
diff -qr "$RESOURCE_SOURCE/gamepad-studio" "$APP/Contents/Resources/gamepad-studio" || fail "Gamepad Studio differs from source"
for module in world-scales.js performance-embed.js pitch-check.js song-import.mjs song-import-core.mjs song-import.css song-search.mjs; do
    cmp -s "$RESOURCE_SOURCE/shared/$module" "$APP/Contents/Resources/shared/$module" || fail "missing or changed shared $module"
done
cmp -s "$RESOURCE_SOURCE/gesture-player/scale-catalog.mjs" "$HAND/scale-catalog.mjs" || fail "missing or changed shared scale catalog"
for module in camera-language.mjs camera-presets.mjs song-repertoire.mjs hand-voices.mjs output.mjs drums.mjs drum-player.mjs pen-tracker.mjs pen-shaft-vision.mjs pen-color-shafts.mjs pen-kit.mjs pen-camera.mjs drum-midi.mjs performance-timers.mjs drum-pattern.mjs accompaniment-clock.mjs camera-accompaniment.mjs; do
    cmp -s "$RESOURCE_SOURCE/gesture-player/$module" "$HAND/$module" || fail "missing or changed $module"
done
cmp -s "$RESOURCE_SOURCE/studio-midi.js" "$APP/Contents/Resources/studio-midi.js" || fail "missing or changed native MIDI bridge"
[ -n "$(plist NSCameraUsageDescription)" ] || fail "missing camera usage description"
[ -n "$(plist NSLocalNetworkUsageDescription)" ] || fail "missing local network usage description"
[ -s "$APP/Contents/Resources/TihuluInstrument.icns" ] || fail "missing icon"
codesign --verify --deep --strict --verbose=2 "$APP"
# Successful inspection still requires a successful detach.
trap - EXIT
cleanup || exit 1
printf 'Verified isolated preview bundle at checkout %s\n' "$EXPECTED_SHA"
