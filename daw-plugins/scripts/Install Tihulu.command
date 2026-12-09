#!/bin/bash
# Double-click the packaged copy. The packager pins its signed bundle checksums here.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin

expected_hash=@TIHULU_PAYLOAD_MANIFEST_SHA256@
script_dir=$(cd -P "$(dirname "$0")" && pwd)
plugins="$HOME/Library/Audio/Plug-Ins"
state="$HOME/Library/Application Support/Tihulu/DAW Plug-in Installer"
txn="$state/transaction"
names=("Tihulu Scale Piano" "Tihulu Touch Bar" "Tihulu Lid Pedal" "Tihulu Hand Studio FX" "Tihulu Pocket Studio FX" "Tihulu Gamepad Studio FX" "Tihulu Touch Instrument" "Tihulu MIDI Helper" "Tihulu Vocal Haptics")
ids=(TihuluScalePiano TihuluTouchBar TihuluLidPedal TihuluHandStudioFX TihuluPocketStudioFX TihuluGamepadStudioFX TihuluTouchInstrument TihuluTouchHelper TihuluVocalHaptics)
types=(aumu aumi aumi aumi aumi aumi aumi aumi aumu)
codes=(TScP TTBr TLid THnd TPkt TGpd TTIn TMHp TVHp)
paths=()
bundle_ids=()
for i in "${!names[@]}"; do
    paths+=("Components/${names[$i]}.component" "VST3/${names[$i]}.vst3")
    bundle_ids+=("com.tihulu.plugins.${ids[$i]}" "com.tihulu.plugins.${ids[$i]}")
done

tr_locale=no
case "$(/usr/bin/defaults read -g AppleLocale 2>/dev/null || true) ${LANG:-}" in
    tr*|*" tr"*) tr_locale=yes ;;
esac
say_line() { if [[ $tr_locale == yes ]]; then printf '%s\n' "$2"; else printf '%s\n' "$1"; fi; }
fail() { say_line "$1" "$2" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }
bundle_id() { /usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$1/Contents/Info.plist" 2>/dev/null; }
is_ours() { [[ -d $1 && ! -L $1 && $(bundle_id "$1") == "$2" ]]; }
is_executable_bundle() {
    local executable
    executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$1/Contents/Info.plist") || return 1
    [[ -f "$1/Contents/MacOS/$executable" && -x "$1/Contents/MacOS/$executable" ]]
}

say_line "Tihulu · Logic Pro and VST3 quick install" "Tihulu · Logic Pro ve VST3 hızlı kurulum"
[[ $(uname -s) == Darwin ]] || fail "This installer requires macOS." "Bu kurucu macOS gerektirir."
[[ $(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || true) == 1 ]] ||
    fail "This download is for Apple Silicon Macs." "Bu paket Apple Silicon işlemcili Mac'ler içindir."
if [[ $(uname -m) != arm64 ]]; then exec /usr/bin/arch -arm64 /bin/bash "$script_dir/$(basename "$0")" "$@"; fi
version=$(/usr/bin/sw_vers -productVersion)
[[ ${version%%.*} -ge 13 ]] || fail "macOS 13 or later is required." "macOS 13 veya üstü gerekir."
[[ $(id -u) != 0 ]] || fail "Open the installer from your own Mac account." "Kurucuyu kendi Mac kullanıcı hesabından aç."

mkdir -p "$state"
# The shell keeps fd 9 open. The kernel releases this advisory lock even after a crash.
exec 9>>"$state/install.lock"
if ! /usr/bin/perl -MFcntl=:flock -e 'flock(STDIN, LOCK_EX | LOCK_NB) or exit 1' <&9; then
    fail "Another Tihulu installation is running." "Başka bir Tihulu kurulumu çalışıyor."
fi

# Roll back only bundles touched by this transaction. Keep old versions until every bundle is in place.
rollback() {
    local i rel dest old
    for ((i=${#paths[@]}-1; i>=0; i--)); do
        rel=${paths[$i]}; dest="$plugins/$rel"; old="$txn/old/$rel"
        if exists "$old" || [[ -f $txn/add-$i && ! -e "$txn/new/$rel" ]]; then
            if exists "$dest"; then
                is_ours "$dest" "${bundle_ids[$i]}" || return 1
                mkdir -p "$txn/undo/$(dirname "$rel")" || return 1
                mv "$dest" "$txn/undo/$rel" || return 1
            fi
            if exists "$old"; then mv "$old" "$dest" || return 1; fi
        fi
    done
    rm -rf "$txn"
}
finish_transaction() {
    if [[ -d "$txn/old" ]]; then
        mkdir -p "$state/Backups" || return 1
        local backup
        backup=$(mktemp -d "$state/Backups/prior-$(date +%Y%m%d-%H%M%S)-XXXXXX") || return 1
        mv "$txn/old" "$backup/Plug-Ins" || return 1
        say_line "Previous Tihulu bundles saved in $backup" "Önceki Tihulu eklentilerinin yedeği: $backup"
    fi
    rm -rf "$txn"
}
recover() {
    [[ -d $txn ]] || return 0
    if [[ -f $txn/complete ]]; then finish_transaction; else rollback; fi
}
recover || fail "Previous installation needs attention. Backups: $txn" "Önceki kurulumun kontrol edilmesi gerekiyor. Yedekler: $txn"

# Recover a three-plug-in install first. Its paths occupy indices 0–5 above.
# Keep the new transaction separate so an older installer cannot discard its backups.
txn="$state/studio-fx-transaction"
recover || fail "Previous installation needs attention. Backups: $txn" "Önceki kurulumun kontrol edilmesi gerekiyor. Yedekler: $txn"

# Earlier six-product installers cannot recover the three additional bundle pairs.
txn="$state/touch-vocal-transaction"
recover || fail "Previous installation needs attention. Backups: $txn" "Önceki kurulumun kontrol edilmesi gerekiyor. Yedekler: $txn"

work=$(mktemp -d "${TMPDIR:-/tmp}/tihulu-install.XXXXXXXX")
cleanup() {
    local status=$?
    trap - EXIT HUP INT TERM
    if ! recover; then
        say_line "Could not complete recovery. Previous files are in $txn" "Geri alma tamamlanamadı. Önceki dosyalar: $txn" >&2
        status=1
    fi
    rm -rf "$work"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' HUP INT TERM

src="$script_dir"
manifest="$src/Bundle-checksums.sha256"
[[ -f $manifest ]] || fail "Extract the entire ZIP, then open its Install Tihulu.command." "ZIP’in tamamını çıkarıp içindeki Install Tihulu.command dosyasını aç."
say_line "Checking the package and plug-in bundles…" "Paket ve eklentiler doğrulanıyor…"
actual=$(/usr/bin/shasum -a 256 < "$manifest" | /usr/bin/awk '{ print $1 }')
[[ $actual == "$expected_hash" ]] && (cd "$src" && /usr/bin/shasum -a 256 -c "$manifest" > "$work/checksums") ||
    fail "Package checksum mismatch. Download the ZIP again." "Paketin sağlama toplamı eşleşmedi. ZIP’i yeniden indir."

for i in "${!paths[@]}"; do
    rel=${paths[$i]}; dest="$plugins/$rel"
    is_ours "$src/$rel" "${bundle_ids[$i]}" || fail "Invalid bundle: $rel" "Geçersiz eklenti: $rel"
    is_executable_bundle "$src/$rel" || fail "Missing executable: $rel" "Çalıştırılabilir dosya eksik: $rel"
    /usr/bin/codesign --verify --strict "$src/$rel"
    if exists "$dest" && ! is_ours "$dest" "${bundle_ids[$i]}"; then
        fail "An unrelated file already uses this name: $dest" "Bu ad başka bir dosya tarafından kullanılıyor: $dest"
    fi
done

mkdir -p "$plugins/Components" "$plugins/VST3" "$txn/new/Components" "$txn/new/VST3"
for i in "${!paths[@]}"; do
    rel=${paths[$i]}; dest="$plugins/$rel"
    if [[ -d $dest ]] && is_executable_bundle "$dest" && /usr/bin/diff -qr "$src/$rel" "$dest" >/dev/null && /usr/bin/codesign --verify --strict "$dest"; then
        say_line "Already installed: $rel" "Zaten kurulu: $rel"
        continue
    fi
    /usr/bin/ditto "$src/$rel" "$txn/new/$rel"
    /usr/bin/codesign --verify --strict "$txn/new/$rel"
done
for i in "${!paths[@]}"; do
    rel=${paths[$i]}; dest="$plugins/$rel"
    [[ -d "$txn/new/$rel" ]] || continue
    if exists "$dest"; then
        mkdir -p "$txn/old/$(dirname "$rel")"
        mv "$dest" "$txn/old/$rel"
    else
        touch "$txn/add-$i"
    fi
    mv "$txn/new/$rel" "$dest"
    say_line "Installed: $rel" "Kuruldu: $rel"
done
touch "$txn/complete"
finish_transaction

say_line "Registering and validating the Audio Units for Logic…" "Logic için Audio Unit eklentileri kaydediliyor ve doğrulanıyor…"
log_dir="$HOME/Library/Logs/Tihulu"
mkdir -p "$log_dir"
log=$(mktemp "$log_dir/DAW-Install-$(date +%Y%m%d-%H%M%S)-XXXXXX")
for ((attempt=0; attempt<20; attempt++)); do
    /usr/bin/auval -a >"$work/registered" 2>>"$log" || true
    ready=1
    for i in "${!names[@]}"; do
        /usr/bin/grep -Eq "^[[:space:]]*${types[$i]}[[:space:]]+${codes[$i]}[[:space:]]+TiHu([[:space:]]|$)" "$work/registered" || ready=0
    done
    [[ $ready == 0 ]] || break
    sleep 1
done
ok=1
for i in "${!names[@]}"; do
    if /usr/bin/auval -v "${types[$i]}" "${codes[$i]}" TiHu >"$work/auval" 2>&1 &&
       /usr/bin/grep -q 'AU VALIDATION SUCCEEDED' "$work/auval"; then
        printf '  OK   %s\n' "${names[$i]}"
    else
        printf '  !!   %s\n' "${names[$i]}"; ok=0
    fi
    cat "$work/auval" >>"$log"
done
if [[ $ok != 1 ]]; then
    say_line "Files installed. Reopen Logic, then use Settings → Plug-in Manager → Reset & Rescan Selection. Log: $log" "Dosyalar kuruldu. Logic'i yeniden açıp Settings → Plug-in Manager → Reset & Rescan Selection seç. Kayıt: $log"
    exit 2
fi
say_line "Ready: nine Audio Units and nine VST3 plug-ins." "Hazır: dokuz Audio Unit ve dokuz VST3 eklentisi kurulu."
say_line "Logic → Software Instrument track → Instrument: Tihulu Vocal Haptics or Scale Piano. Add Tihulu Touch Instrument or MIDI Helper in a MIDI FX slot above it." "Logic → Software Instrument kanalı → Instrument: Tihulu Vocal Haptics veya Scale Piano. Üstündeki MIDI FX yuvasına Tihulu Touch Instrument veya MIDI Helper ekle."
if /usr/bin/pgrep -x 'Logic Pro' >/dev/null 2>&1 || /usr/bin/pgrep -x 'Logic Pro X' >/dev/null 2>&1; then
    say_line "Logic is open. Save your project and reopen Logic to refresh its plug-in list." "Logic açık. Projeni kaydettikten sonra eklenti listesini yenilemek için Logic'i yeniden aç."
elif [[ -t 0 && -t 1 ]]; then
    /usr/bin/open -a 'Logic Pro' 2>/dev/null || say_line "Open your DAW to play." "Çalmak için DAW’ını aç."
fi
