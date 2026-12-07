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
targets=(TihuluScalePiano TihuluTouchBar TihuluLidPedal)
titles=("Tihulu Scale Piano" "Tihulu Touch Bar" "Tihulu Lid Pedal")
for i in 0 1 2; do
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

cp "$repo/daw-plugins/README.md" "$bundle/README.md"
cp "$repo/LICENSE" "$repo/LICENSE-MIT" "$repo/LICENSING.md" "$bundle/"
printf 'Revision %s\nPlatform %s %s\nJUCE 8.0.14 2cdfca8feb300fb424002ba2c2751569e5bacb64\n' "$rev" "$platform" "$arch" > "$bundle/BUILD.txt"
git -C "$repo" archive --format=zip --prefix=Tihulu-Plugin-Source/ -o "$bundle/Source/Tihulu-Plugin-Source.zip" \
    "$rev" daw-plugins .github/workflows/daw-plugins.yml studio/Resources/gesture-player/scale-catalog.mjs LICENSE LICENSE-MIT LICENSING.md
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
    ditto -c -k --sequesterRsrc --keepParent "$bundle" "$stage/package.zip"
else
    (cd "$stage" && zip -qry "$stage/package.zip" "$name")
fi
mv "$stage/package.zip" "$out/$name.zip"
echo "$out/$name.zip"
