#!/bin/sh
set -eu

REPO="Tihulu/Tihulu-Trackpad-M-Mouse-Instrument"
REF="${NOSPEAKER_STUDIO_REF:-main}"
APP_NAME="Tihulu Trackpad & M. Mouse Instrument.app"
APP_ROOT="${NOSPEAKER_STUDIO_APP_ROOT:-$HOME/Applications}"
APP_DEST="$APP_ROOT/$APP_NAME"
BIN_ROOT="${NOSPEAKER_STUDIO_BIN_ROOT:-$HOME/.local/bin}"
CLI_DEST="$BIN_ROOT/tihulu-trackpad-instrument"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/tihulu-instrument.XXXXXX")"
cleanup() {
    if [ -d "$TMP/mounted" ]; then
        hdiutil detach "$TMP/mounted" -quiet 2>/dev/null || true
    fi
    rm -rf "$TMP"
}
trap cleanup EXIT HUP INT TERM

fail() {
    printf '\nTIHULU Instrument installer: %s\n\n' "$1" >&2
    exit 1
}

[ "$(uname -s)" = "Darwin" ] || fail "macOS is required."

MACOS_MAJOR="$(sw_vers -productVersion | awk -F. '{print $1}')"
[ "$MACOS_MAJOR" -ge 13 ] || fail "macOS 13 or later is required."

command -v curl >/dev/null 2>&1 || fail "curl is required."
command -v ditto >/dev/null 2>&1 || fail "ditto is required."

# Desktop Studio is the default. Keep explicit release/source requests on Swift.
if [ "${TIHULU_INSTRUMENT_CHANNEL:-desktop}" = desktop ]; then
    case "$(uname -m)" in
        arm64) chip=AppleSilicon ;;
        x86_64)
            chip=Intel
            if [ "$(sysctl -in sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then chip=AppleSilicon; fi ;;
        *) fail "Unsupported processor." ;;
    esac
    version=0.1.24
    previous=
    case "$chip" in
        AppleSilicon) digest=9f08328d0911a206ad745a0e5ac76a4e88bf82dfab702ee8cf9536f673738ec8 ;;
        Intel) digest=bf8330322f31989f9bfcb7335bf1a454afc3947ac7c8549afd90aeb7d7c72acf ;;
    esac
    file="Tihulu-Desktop-Studio-$version-Mac-$chip.zip"
    url="https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v$version/$file"
    dest="$APP_ROOT/Tihulu Desktop Studio.app"
    printf 'Installing Desktop Studio %s (%s) in %s\n' "$version" "$chip" "$APP_ROOT"
    if [ -L "$dest" ]; then fail "The destination is a symbolic link."; fi
    if [ -e "$dest" ]; then
        [ -f "$dest/Contents/MacOS/Tihulu Desktop Studio" ] || fail "Unexpected destination. Move it aside first."
        if pgrep -f '/Tihulu Desktop Studio[.]app/Contents/MacOS/Tihulu Desktop Studio' >/dev/null; then
            fail "Quit Desktop Studio before updating."
        fi
    fi
    curl --proto '=https' --proto-redir '=https' -fL --retry 3 --connect-timeout 15 "$url" -o "$TMP/desktop.zip"
    actual="$(shasum -a 256 "$TMP/desktop.zip" | awk '{print $1}')"
    [ "$actual" = "$digest" ] || fail "Desktop Studio checksum mismatch."
    mkdir -p "$APP_ROOT"
    stage="$(mktemp -d "$APP_ROOT/.tihulu-desktop.XXXXXX")"
    trap 'rm -rf "$stage"; cleanup' EXIT
    trap 'exit 1' INT HUP TERM
    ditto -x -k "$TMP/desktop.zip" "$stage"
    bundle="$stage/Tihulu Desktop Studio.app"
    [ -x "$bundle/Contents/MacOS/Tihulu Desktop Studio" ] || fail "Missing application."
    codesign --verify --deep --strict "$bundle"
    if [ -d "$dest" ]; then
        previous="$(mktemp -d "$APP_ROOT/.tihulu-previous.XXXXXX")"
        mv "$dest" "$previous/"
    fi
    if ! mv "$bundle" "$dest"; then
        if [ -n "${previous:-}" ]; then mv "$previous/Tihulu Desktop Studio.app" "$dest"; fi
        fail "Installation failed."
    fi
    if [ -n "${previous:-}" ]; then printf 'Previous version kept in %s\n' "$previous"; fi
    printf 'Installed %s\n' "$dest"
    open "$dest"
    exit 0
fi

mkdir -p "$APP_ROOT" "$BIN_ROOT"

install_app() {
    SRC_APP="$1"
    [ -d "$SRC_APP" ] || fail "The app bundle was not found after preparation."

    # A running macOS process keeps executing the old mapped binary even after the
    # app bundle on disk is replaced. Stop it first so reopening always launches
    # the freshly installed build.
    pkill -x NoSpeakerStudio 2>/dev/null || true
    sleep 0.2

    # Stage the complete app before replacing a working version.
    STAGED="$APP_ROOT/.tihulu-instrument.staged.$"
    BACKUP="$APP_ROOT/.tihulu-instrument.backup.$"
    rm -rf "$STAGED" "$BACKUP"
    ditto "$SRC_APP" "$STAGED"
    if [ -d "$APP_DEST" ]; then
        mv "$APP_DEST" "$BACKUP"
    fi
    if mv "$STAGED" "$APP_DEST"; then
        rm -rf "$BACKUP"
    else
        [ ! -d "$BACKUP" ] || mv "$BACKUP" "$APP_DEST"
        fail "Could not install the new app. The previous version was restored."
    fi

    cat > "$CLI_DEST" <<EOF
#!/bin/sh
exec "$APP_DEST/Contents/MacOS/NoSpeakerStudio" "\$@"
EOF
    chmod +x "$CLI_DEST"

    INSTALLED_SHA="$(/usr/libexec/PlistBuddy -c 'Print :NoSpeakerBuildSHA' "$APP_DEST/Contents/Info.plist" 2>/dev/null || true)"
    printf '\nInstalled Tihulu Trackpad & M. Mouse Instrument:\n  App: %s\n  CLI: %s\n' "$APP_DEST" "$CLI_DEST"
    if [ -n "$INSTALLED_SHA" ]; then
        printf '  Build: %s\n' "$INSTALLED_SHA"
    fi
    printf '\nOpen it now with:\n  open "%s"\n\n' "$APP_DEST"
}

printf 'Tihulu Trackpad & M. Mouse Instrument installer\n'
printf 'Repository: https://github.com/%s\n' "$REPO"
printf 'Install destination: %s\n\n' "$APP_DEST"

# Prefer an explicitly published DMG. Source builds remain available through
# TIHULU_INSTRUMENT_CHANNEL=source (for development or the newest main head).
CHANNEL="${TIHULU_INSTRUMENT_CHANNEL:-release}"
if [ "$CHANNEL" = "release" ]; then
    RELEASE_URL="https://github.com/$REPO/releases/latest/download/Tihulu-Trackpad-M-Mouse-Instrument-macOS.dmg"
    if curl -fL --retry 2 --connect-timeout 10 "$RELEASE_URL" -o "$TMP/release.dmg" 2>/dev/null; then
        printf 'Installing the latest macOS DMG release...\n'
        CHECKSUM_URL="https://github.com/$REPO/releases/latest/download/SHA256SUMS"
        curl -fsSL --retry 2 --connect-timeout 10 "$CHECKSUM_URL" -o "$TMP/SHA256SUMS" \
            || fail "The release checksum is unavailable."
        EXPECTED="$(awk '$2 == "Tihulu-Trackpad-M-Mouse-Instrument-macOS.dmg" {print $1}' "$TMP/SHA256SUMS")"
        ACTUAL="$(shasum -a 256 "$TMP/release.dmg" | awk '{print $1}')"
        [ -n "$EXPECTED" ] && [ "$EXPECTED" = "$ACTUAL" ] \
            || fail "DMG checksum mismatch: installation stopped before mounting."
        mkdir -p "$TMP/mounted"
        hdiutil attach "$TMP/release.dmg" -readonly -nobrowse -mountpoint "$TMP/mounted" -quiet \
            || fail "Cannot mount the downloaded DMG."
        RELEASE_APP="$TMP/mounted/$APP_NAME"
        if [ ! -d "$RELEASE_APP" ]; then
            hdiutil detach "$TMP/mounted" -quiet 2>/dev/null || true
            fail "The release DMG does not contain $APP_NAME."
        fi
        install_app "$RELEASE_APP"
        hdiutil detach "$TMP/mounted" -quiet 2>/dev/null || true
        exit 0
    fi
    printf 'No packaged DMG release was found.\n'
elif [ "$CHANNEL" != "source" ]; then
    fail "Invalid TIHULU_INSTRUMENT_CHANNEL: choose release or source."
fi

printf 'Building from exact source commit.\n'
printf 'This fallback requires Apple Command Line Tools or Xcode.\n\n'

if ! xcode-select -p >/dev/null 2>&1 || ! command -v swift >/dev/null 2>&1; then
    fail "Apple Command Line Tools are required for the source-build fallback. Install them with: xcode-select --install"
fi

COMMIT_JSON="$(curl -fsSL --retry 2 --connect-timeout 10 "https://api.github.com/repos/$REPO/commits/$REF" 2>/dev/null || true)"
SOURCE_SHA="$(printf '%s\n' "$COMMIT_JSON" | sed -n 's/^[[:space:]]*"sha":[[:space:]]*"\([0-9a-f][0-9a-f]*\)".*/\1/p' | head -n 1)"
[ "${#SOURCE_SHA}" -eq 40 ] || fail "Could not resolve source ref '$REF' to an exact Git commit."

printf 'Resolved source ref %s -> %s\n' "$REF" "$SOURCE_SHA"
ARCHIVE_URL="https://codeload.github.com/$REPO/tar.gz/$SOURCE_SHA"
if ! curl -fL --retry 2 --connect-timeout 10 "$ARCHIVE_URL" -o "$TMP/source.tar.gz"; then
    fail "Could not download exact source commit '$SOURCE_SHA' from GitHub."
fi

mkdir -p "$TMP/source"
tar -xzf "$TMP/source.tar.gz" -C "$TMP/source"
SOURCE_ROOT="$(find "$TMP/source" -mindepth 1 -maxdepth 1 -type d -print -quit)"
[ -n "$SOURCE_ROOT" ] || fail "The source archive could not be unpacked."
[ -x "$SOURCE_ROOT/studio/scripts/build-app.sh" ] || fail "The downloaded ref does not contain TIHULU Studio."

(
    cd "$SOURCE_ROOT/studio"
    NOSPEAKER_STUDIO_SKIP_TESTS=1 NOSPEAKER_STUDIO_BUILD_SHA="$SOURCE_SHA" ./scripts/build-app.sh
)

install_app "$SOURCE_ROOT/studio/dist/$APP_NAME"
