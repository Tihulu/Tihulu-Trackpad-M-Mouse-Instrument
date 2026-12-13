#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

[ "$(uname -s)" = "Darwin" ] || { echo "NoSpeaker Studio.app can only be built on macOS." >&2; exit 1; }
command -v swift >/dev/null 2>&1 || { echo "Swift is required. Install Xcode or Apple Command Line Tools." >&2; exit 1; }
command -v codesign >/dev/null 2>&1 || { echo "codesign is required." >&2; exit 1; }

python3 scripts/sync-midi-panel.py --check

BUILD_SHA="${NOSPEAKER_STUDIO_BUILD_SHA:-unknown}"
BUILD_CHANNEL="${TIHULU_BUILD_CHANNEL:-stable}"
case "$BUILD_CHANNEL" in
    stable)
        BUNDLE_ID="com.tihulu.trackpadmmouseinstrument"
        DISPLAY_NAME="Tihulu Trackpad &amp; M. Mouse Instrument"
        APP_VERSION="0.2.3"
        BUILD_VERSION="5"
        ;;
    preview)
        BUNDLE_ID="com.tihulu.trackpadmmouseinstrument.preview"
        DISPLAY_NAME="Tihulu Instrument Preview"
        APP_VERSION="0.3.0"
        BUILD_VERSION="6"
        ;;
    *) echo "Invalid TIHULU_BUILD_CHANNEL" >&2; exit 1 ;;
esac

# Build the same private-LAN ensemble capability into downloaded and source-built Previews.
set --
if [ "$BUILD_CHANNEL" = preview ]; then
    set -- -Xswiftc -DTIHULU_GROUP_REMOTE_LIVE
fi

if [ "${NOSPEAKER_STUDIO_SKIP_TESTS:-0}" = "1" ]; then
    echo "==> Tests skipped for installer build"
else
    echo "==> Tests"
    swift test "$@"
fi

echo "==> Release build (Studio product only)"
# The standalone developer CLI is not part of the app bundle or installer.
if ! swift build -c release --product NoSpeakerStudio "$@"; then
    echo >&2
    echo "NoSpeaker Studio release build failed." >&2
    echo "Developer directory: $(xcode-select -p 2>/dev/null || echo unavailable)" >&2
    echo "SDK path: $(xcrun --sdk macosx --show-sdk-path 2>/dev/null || echo unavailable)" >&2
    echo >&2
    echo "If Command Line Tools are incomplete, install/update Xcode or reinstall the tools:" >&2
    echo "  xcode-select --install" >&2
    echo >&2
    exit 1
fi

BIN_DIR=$(swift build -c release --show-bin-path "$@")
BIN="$BIN_DIR/NoSpeakerStudio"
[ -x "$BIN" ] || { echo "Release binary not found at $BIN" >&2; exit 1; }

APP="dist/Tihulu Trackpad & M. Mouse Instrument.app"
CONTENTS="$APP/Contents"
MACOS="$CONTENTS/MacOS"
RESOURCES="$CONTENTS/Resources"
rm -rf "$APP"
mkdir -p "$MACOS" "$RESOURCES"
cp "$BIN" "$MACOS/NoSpeakerStudio"
cp LICENSE LICENSE-MIT LICENSING.md NOTICE ATTRIBUTION.md "$RESOURCES/"
sed 's|(Resources/gesture-player/SONG_DATA_LICENSE.md)|(gesture-player/SONG_DATA_LICENSE.md)|g' LICENSING.md > "$RESOURCES/LICENSING.md"
ICON_SOURCE="Resources/TihuluTrackpadMouseIcon.svg"
[ -s "$ICON_SOURCE" ] || {
    echo "ERROR: the approved TIHULU SVG logo is missing; refusing an unbranded app bundle." >&2
    exit 1
}
cp "$ICON_SOURCE" "$RESOURCES/TihuluTrackpadMouseIcon.svg"

# The release CI has librsvg, but source builds previously *silently omitted*
# the icon when librsvg was missing (Dock then showed the blank app icon).
# Never publish or locally install a branded app with a missing .icns.
if ! command -v rsvg-convert >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
        echo "==> SVG renderer missing; installing Homebrew librsvg for the approved macOS icon"
        brew install librsvg || {
            echo "ERROR: could not install librsvg. Run 'brew install librsvg' then try again." >&2
            exit 1
        }
    else
        echo "ERROR: rsvg-convert is required to render the approved icon." >&2
        echo "Install Homebrew and run 'brew install librsvg', then retry the source build." >&2
        exit 1
    fi
fi
command -v rsvg-convert >/dev/null 2>&1 || {
    echo "ERROR: rsvg-convert was not found after installing librsvg." >&2
    exit 1
}
command -v iconutil >/dev/null 2>&1 || {
    echo "ERROR: macOS iconutil is required to create an .icns icon." >&2
    exit 1
}

echo "==> Rendering and verifying the approved TIHULU vector icon"
. ./scripts/render-app-icon.sh
cp -R Resources/gamepad-studio "$RESOURCES/gamepad-studio"
cp -R Resources/mobile-studio Resources/scale-piano Resources/published-studio-camera "$RESOURCES/"
mkdir -p "$RESOURCES/shared"
for asset in world-scales.js performance-embed.js pitch-check.js song-import.mjs song-import-core.mjs song-import.css song-search.mjs; do
    cp "Resources/shared/$asset" "$RESOURCES/shared/$asset"
done
cp Resources/studio-midi.js "$RESOURCES/studio-midi.js"
cp Resources/MacStudio-tr.json Resources/PocketDAW-de.json "$RESOURCES/"
cp Resources/prepare-webcam-lan.sh "$RESOURCES/prepare-webcam-lan.sh"
# A source Preview ships with verified loose assets. The Git checkout also has
# an offline Mac player ZIP containing the same pinned vendor runtime.
hand_source="Resources/gesture-player"
hand_dest="$RESOURCES/gesture-player"
vendor_archive="../downloads/hand-studio/Tihulu-Mac-Kamera-Canli-Takip.zip"
mkdir -p "$hand_dest"
if [ -d "$hand_source/vendor" ]; then
    python3 scripts/prepare-hand-landmarker.py --verify
    mkdir -p "$hand_dest/vendor/wasm"
    for asset in vision_bundle.mjs hand_landmarker.task LICENSE-MediaPipe.txt NOTICE-MediaPipe.txt; do
        cp "$hand_source/vendor/$asset" "$hand_dest/vendor/$asset"
    done
    for base in vision_wasm_internal vision_wasm_nosimd_internal; do
        for suffix in js wasm; do
            cp "$hand_source/vendor/wasm/$base.$suffix" "$hand_dest/vendor/wasm/$base.$suffix"
        done
    done
else
    python3 scripts/prepare-hand-landmarker.py --from-player-zip "$vendor_archive" --output "$hand_dest/vendor"
fi
for asset in midi-panel.js midi-panel.css panel-template.js panel-presets.js panel-controls.js instrument-profiles.js note-range.js index.html style.css player.mjs output.mjs hand-voices.mjs music.mjs scale-catalog.mjs practice-scales.mjs legend.mjs expressive-helpers.mjs keyboard-bridge.mjs hand-tracker.mjs standalone-tracker.mjs paired-hands-worker.js drums.html drums.css drums.mjs drum-player.mjs pen-tracker.mjs pen-shaft-vision.mjs pen-color-shafts.mjs pen-kit.mjs pen-camera.mjs drum-midi.mjs performance-timers.mjs drum-pattern.mjs accompaniment-clock.mjs camera-accompaniment.mjs chord-note-editor.mjs free-assign.mjs free-pitches.mjs camera-language.mjs camera-presets.mjs song-repertoire.mjs song-workspace.mjs song-player.mjs song-library.mjs kimseye-score.mjs kimseye-arrangement.mjs SONG_DATA_LICENSE.md; do
    cp "$hand_source/$asset" "$hand_dest/$asset"
done
python3 scripts/prepare-hand-landmarker.py --verify --output "$hand_dest/vendor"
cp logic/Tihulu-World-Live.js "$RESOURCES/Tihulu-World-Live.js"
render_app_icon "$ICON_SOURCE" "$RESOURCES/TihuluInstrument.icns"
[ -s "$RESOURCES/TihuluInstrument.icns" ] || {
    echo "ERROR: the macOS icon was not created; refusing an unbranded build." >&2
    exit 1
}

cat > "$CONTENTS/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDisplayName</key><string>$DISPLAY_NAME</string>
    <key>CFBundleExecutable</key><string>NoSpeakerStudio</string>
    <key>CFBundleIdentifier</key><string>$BUNDLE_ID</string>
    <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
    <key>CFBundleName</key><string>Tihulu Trackpad Instrument</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>$APP_VERSION</string>
    <key>CFBundleVersion</key><string>$BUILD_VERSION</string>
    <key>TIHULUBuildChannel</key><string>$BUILD_CHANNEL</string>
    <key>NoSpeakerBuildSHA</key><string>$BUILD_SHA</string>
    <key>LSMinimumSystemVersion</key><string>13.0</string>
    <key>NSHighResolutionCapable</key><true/>
    <key>NSLocalNetworkUsageDescription</key><string>Connect your paired phone or tablet to the instrument on your private network and receive its musical controls.</string>
    <key>NSBluetoothAlwaysUsageDescription</key><string>Connect a Bluetooth MIDI instrument or DAW when you open Pocket Studio pairing.</string>
    <key>NSCameraUsageDescription</key><string>Use the camera when you start Hand Studio, an Air Instrument, or a pairing QR scan. Camera frames are processed on this Mac without recording or uploading video.</string>
    <key>CFBundleIconFile</key><string>TihuluInstrument.icns</string>
    <key>NSHumanReadableCopyright</key><string>TIHULU downstream work (AGPL-3.0-only); based on nospeaker by Cody Collier (MIT).</string>
</dict>
</plist>
PLIST

# Prefer a stable local Apple Development identity so macOS TCC permissions
# survive rebuilds. Fall back to ad-hoc signing when no development identity exists.
SIGNING_IDENTITY="${NOSPEAKER_STUDIO_SIGNING_IDENTITY:-}"
if [ -z "$SIGNING_IDENTITY" ]; then
    SIGNING_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | sed -n 's/.*"\(Apple Development: [^"]*\)".*/\1/p' | head -n 1)"
fi

if [ -n "$SIGNING_IDENTITY" ]; then
    echo "==> Signing with stable identity: $SIGNING_IDENTITY"
    codesign --force --deep --sign "$SIGNING_IDENTITY" "$APP"
else
    echo "==> No Apple Development identity found; using ad-hoc signing"
    echo "    Screen & System Audio permission may need to be granted again after rebuilds."
    codesign --force --deep --sign - "$APP"
fi

echo "Built: $APP"
