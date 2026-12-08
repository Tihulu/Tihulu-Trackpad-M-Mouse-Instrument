#!/bin/bash
# Integration test on a disposable Apple Silicon macOS account.
set -euo pipefail
[[ $# -eq 2 ]] || { echo "Usage: $0 INSTALLER.command VERIFIED_RELEASE.zip" >&2; exit 2; }
[[ $(uname -s) == Darwin && $(sysctl -n hw.optional.arm64) == 1 ]] || { echo "Apple Silicon macOS required." >&2; exit 2; }
[[ -x $1 && -f $2 ]] || { echo "Supply the executable installer and its release ZIP." >&2; exit 2; }

plugins="$HOME/Library/Audio/Plug-Ins"
names=("Tihulu Scale Piano" "Tihulu Touch Bar" "Tihulu Lid Pedal")
types=(aumu aumi aumi)
codes=(TScP TTBr TLid)
destinations=()
for name in "${names[@]}"; do
    destinations+=("$plugins/Components/$name.component" "$plugins/VST3/$name.vst3")
done
for dest in "${destinations[@]}"; do
    [[ ! -e $dest && ! -L $dest ]] || { echo "Test requires a clean account: $dest already exists." >&2; exit 2; }
done

temp=$(mktemp -d)
cleanup() {
    for dest in "${destinations[@]}"; do rm -rf "$dest"; done
    rm -rf "$temp"
}
trap cleanup EXIT
folder="$temp/Downloaded installer with spaces"
mkdir -p "$folder/Payload" "$temp/expected"
installer="$folder/$(basename "$1")"
payload="$folder/Payload/Tihulu-DAW-Plugins-macOS-arm64.zip"
/usr/bin/ditto "$1" "$installer"
/usr/bin/ditto "$2" "$payload"
/usr/bin/ditto -x -k "$payload" "$temp/expected"
expected="$temp/expected/Tihulu-DAW-Plugins-macOS-arm64"
verify_files() {
    local dest original plist executable
    for dest in "${destinations[@]}"; do
        original="$expected/${dest#"$plugins"/}"
        /usr/bin/diff -rq "$original" "$dest"
        plist="$dest/Contents/Info.plist"
        executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist")
        [[ -x "$dest/Contents/MacOS/$executable" ]] || return 1
        /usr/bin/lipo -verify_arch arm64 "$dest/Contents/MacOS/$executable"
        /usr/bin/codesign --verify --strict "$dest"
    done
}

# Invoke the copied command exactly as an executable, from a different directory.
(cd "$temp" && "$installer" </dev/null)
verify_files
for i in 0 1 2; do
    plist="$plugins/Components/${names[$i]}.component/Contents/Info.plist"
    [[ $(/usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:type' "$plist") == "${types[$i]}" ]]
    [[ $(/usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:subtype' "$plist") == "${codes[$i]}" ]]
    [[ $(/usr/libexec/PlistBuddy -c 'Print :AudioComponents:0:manufacturer' "$plist") == TiHu ]]
    log="$temp/auval-${codes[$i]}.log"
    if ! /usr/bin/arch -arm64 /usr/bin/auval -v "${types[$i]}" "${codes[$i]}" TiHu >"$log" 2>&1; then
        cat "$log" >&2; exit 1
    fi
    grep -q 'AU VALIDATION SUCCEEDED' "$log"
done

(cd "$temp" && "$installer" </dev/null)
verify_files

# Back up an older/modified Tihulu bundle before repairing it.
prior="${destinations[0]}/Installer test marker"
printf 'prior local version' > "$prior"
(cd "$temp" && "$installer" </dev/null)
verify_files
find "$HOME/Library/Application Support/Tihulu/DAW Plug-in Installer/Backups" -name 'Installer test marker' | grep -q .

# A different product using a Tihulu filename must survive the failed installation.
collision="${destinations[5]}"
mv "$collision" "$temp/installed-lid"
mkdir -p "$collision"
printf 'other product' > "$collision/marker"
if (cd "$temp" && "$installer" </dev/null); then
    echo "Installer replaced an unrelated directory." >&2; exit 1
fi
[[ $(cat "$collision/marker") == 'other product' ]]
rm -rf "$collision"
mv "$temp/installed-lid" "$collision"
verify_files

printf '%s\n' 'damaged offline package' >"$payload"
if (cd "$temp" && "$installer" </dev/null); then
    echo "Installer accepted a damaged bundled release." >&2; exit 1
fi
verify_files
echo "Passed first install, all three AU validations, repeat install, repaired bundle, collision and damaged payload checks."
