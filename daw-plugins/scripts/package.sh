#!/usr/bin/env bash
set -euo pipefail

# Usage: bash daw-plugins/scripts/package.sh BUILD_DIR OUTPUT_DIR
build=$(cd "${1:?pass the CMake build directory}" && pwd)
mkdir -p "${2:?pass an output directory}"
out=$(cd "$2" && pwd)
repo=$(cd "$(dirname "$0")/../.." && pwd)
rev=$(git -C "$repo" rev-parse HEAD)
os=$(uname -s)
arch=$(uname -m)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
case "$os" in
  Darwin) platform=macOS ;;
  Linux) platform=Linux ;;
  *) echo "Unsupported packaging platform: $os" >&2; exit 1 ;;
esac
name="Tihulu-DAW-Plugins-$platform-$arch"
bundle="$stage/$name"
mkdir -p "$bundle/VST3" "$bundle/Source"
if [[ $os == Darwin ]]; then mkdir "$bundle/Components"; fi
targets=(TihuluScalePiano TihuluTouchBar TihuluLidPedal TihuluHandStudioFX TihuluPocketStudioFX TihuluGamepadStudioFX TihuluTouchInstrument TihuluTouchHelper TihuluVocalHaptics)
titles=("Tihulu Scale Piano" "Tihulu Touch Bar" "Tihulu Lid Pedal" "Tihulu Hand Studio FX" "Tihulu Pocket Studio FX" "Tihulu Gamepad Studio FX" "Tihulu Touch Instrument" "Tihulu MIDI Helper" "Tihulu Vocal Haptics")
for i in "${!targets[@]}"; do
    artefacts="$build/${targets[i]}_artefacts/Release"
    vst="$artefacts/VST3/${titles[i]}.vst3"
    test -d "$vst"
    cp -R "$vst" "$bundle/VST3/"
    if [[ $os == Darwin ]]; then
        au="$artefacts/AU/${titles[i]}.component"
        test -d "$au"
        cp -R "$au" "$bundle/Components/"
        for item in "$bundle/Components/${titles[i]}.component" "$bundle/VST3/${titles[i]}.vst3"; do
            codesign --force --sign - "$item"
            codesign --verify --strict "$item"
        done
    fi
done

cp "$repo/daw-plugins/README.md" "$repo/daw-plugins/README.tr.md" "$bundle/"
cp "$repo/LICENSE" "$repo/LICENSE-MIT" "$repo/LICENSING.md" "$bundle/"
mkdir -p "$bundle/Third-Party"
cp -R "$repo/studio/Resources/gesture-player/licenses/." "$bundle/Third-Party/"
cp "$repo/studio/Resources/gesture-player/SONG_DATA_LICENSE.md" "$bundle/Third-Party/"
cp "$repo/studio/Resources/scale-piano/samples/CREDITS.md" "$bundle/Third-Party/Scale-Piano-Sample-Credits.md"
printf 'Revision %s\nPlatform %s %s\nJUCE 8.0.14 2cdfca8feb300fb424002ba2c2751569e5bacb64\n' "$rev" "$platform" "$arch" > "$bundle/BUILD.txt"
git -C "$repo" archive --format=zip --prefix=Tihulu-Plugin-Source/ -o "$bundle/Source/Tihulu-Plugin-Source.zip" \
    "$rev" daw-plugins .github/workflows/daw-plugins.yml LICENSE LICENSE-MIT LICENSING.md \
    studio/Resources/gesture-player studio/Resources/mobile-studio studio/Resources/gamepad-studio studio/Resources/scale-piano \
    studio/Resources/shared studio/Resources/published-studio-camera studio/scripts/prepare-hand-landmarker.py \
    studio/Package.swift studio/Sources studio/Tests
juce_archive="$bundle/Source/JUCE-8.0.14.tar.gz"
if [[ -n ${TIHULU_JUCE_ARCHIVE:-} ]]; then
    cp "$TIHULU_JUCE_ARCHIVE" "$juce_archive"
else
    curl --fail --silent --show-error --location --retry 3 \
        https://codeload.github.com/juce-framework/JUCE/tar.gz/2cdfca8feb300fb424002ba2c2751569e5bacb64 -o "$juce_archive"
fi
python3 - "$juce_archive" <<'PY'
import hashlib, pathlib, sys
if hashlib.sha256(pathlib.Path(sys.argv[1]).read_bytes()).hexdigest() != "814019716960a16f8f850a1593eeb56e2f21910aff2d673f7d3513b4ebaf251d":
    raise SystemExit("Incorrect JUCE source archive")
PY
if [[ $os == Darwin ]]; then
    python3 - "$bundle" "$repo/daw-plugins/scripts/Install Tihulu.command" <<'PY_MANIFEST'
import hashlib
from pathlib import Path
import sys

root, template = map(Path, sys.argv[1:])
lines = []
for directory in ("Components", "VST3"):
    for item in sorted((root / directory).rglob("*")):
        if item.is_file():
            digest = hashlib.sha256(item.read_bytes()).hexdigest()
            lines.append(f"{digest}  {item.relative_to(root).as_posix()}\n")
manifest = "".join(lines).encode("utf-8")
(root / "Bundle-checksums.sha256").write_bytes(manifest)
installer = root / template.name
installer.write_text(template.read_text().replace(
    "@TIHULU_PAYLOAD_MANIFEST_SHA256@", hashlib.sha256(manifest).hexdigest()
))
installer.chmod(0o755)
PY_MANIFEST
    ditto -c -k --sequesterRsrc --keepParent "$bundle" "$stage/package.zip"
else
    (cd "$stage" && zip -qry "$stage/package.zip" "$name")
fi
mv "$stage/package.zip" "$out/$name.zip"
echo "$out/$name.zip"
