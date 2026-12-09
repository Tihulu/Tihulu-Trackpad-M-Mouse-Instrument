#!/usr/bin/env bash
# Exercise Apple's registrar and validator against the supplied bundles.
set -eu
if [[ "$(uname -s)" != Darwin ]]; then
    echo "Apple's Audio Unit validator requires macOS." >&2
    exit 2
fi
if [[ "$#" != 9 ]]; then
    echo "Usage: check-audio-units.sh Scale.component TouchBar.component Lid.component Hand.component Pocket.component Gamepad.component TouchInstrument.component MidiHelper.component VocalHaptics.component" >&2
    exit 2
fi

components="$HOME/Library/Audio/Plug-Ins/Components"
mkdir -p "$components"
scratch=$(mktemp -d)
staged=()
cleanup() {
    # macOS ships Bash 3.2, which treats an empty array as unset with nounset.
    set +u
    for bundle in "${staged[@]}"; do
        rm -rf "$bundle"
    done
    rm -rf "$scratch"
}
trap cleanup EXIT

types=(aumu aumi aumi aumi aumi aumi aumi aumi aumu)
codes=(TScP TTBr TLid THnd TPkt TGpd TTIn TMHp TVHp)
supplied=("$@")
/usr/bin/auval -a > "$scratch/before"
for i in "${!types[@]}"; do
    src=${supplied[$i]}
    test -f "$src/Contents/Info.plist"
    /usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:type' "$src/Contents/Info.plist" | grep -Fxq "${types[$i]}"
    /usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:subtype' "$src/Contents/Info.plist" | grep -Fxq "${codes[$i]}"
    /usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:manufacturer' "$src/Contents/Info.plist" | grep -Fxq TiHu
    if [[ ${codes[$i]} == TVHp ]]; then
        # The synth starts unarmed. Verify the optional native output can load
        # from each actual bundle without opening a physical actuator.
        vst="${src%/AU/*}/VST3/Tihulu Vocal Haptics.vst3"
        for plugin in "$src" "$vst"; do
            bridge="$plugin/Contents/Frameworks/libTihuluVocalMotor.dylib"
            /usr/bin/codesign --verify --strict "$bridge"
            python3 - "$bridge" <<'PY_BRIDGE'
import ctypes
import sys
library = ctypes.CDLL(sys.argv[1])
for operation in ("open", "frame", "close"):
    getattr(library, f"tihulu_vocal_motor_{operation}")
PY_BRIDGE
        done
    fi
    if grep -Eq "^[[:space:]]*${types[$i]}[[:space:]]+${codes[$i]}[[:space:]]+TiHu([[:space:]]|$)" "$scratch/before"; then
        echo "Refusing to validate an already registered ${codes[$i]}." >&2
        exit 1
    fi
    dest="$components/TihuluValidation-$$-${codes[$i]}.component"
    test ! -e "$dest"
    staged+=("$dest")
    /usr/bin/ditto "$src" "$dest"
done
for i in "${!types[@]}"; do
    seen=0
    for attempt in {1..30}; do
        /usr/bin/auval -a > "$scratch/available"
        if grep -Eq "^[[:space:]]*${types[$i]}[[:space:]]+${codes[$i]}[[:space:]]+TiHu([[:space:]]|$)" "$scratch/available"; then
            seen=1
            break
        fi
        sleep 1
    done
    [[ $seen == 1 ]] || { echo "Registrar did not discover ${codes[$i]}" >&2; cat "$scratch/available"; exit 1; }
    log="$scratch/${codes[$i]}.log"
    if ! /usr/bin/auval -v "${types[$i]}" "${codes[$i]}" TiHu > "$log" 2>&1; then
        cat "$log"
        exit 1
    fi
    cat "$log"
    grep -q 'AU VALIDATION SUCCEEDED' "$log"
done
