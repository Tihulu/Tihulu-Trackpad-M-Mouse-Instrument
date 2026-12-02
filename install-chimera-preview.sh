#!/bin/bash
# Install only the separately identified, CI-validated Apple Silicon preview.
set -euo pipefail
repo='Tihulu/Tihulu-Trackpad-M-Mouse-Instrument'
artifact='15568670061'
digest='4b3ee2c2096eb7136a34e2b3dbff0a0c16e8d0c7b87e2445293e2d69a941ba55'
run='46803619229'
checkout='9eea9a0c799944f725eb26361ee7b9601cbcf8b1'
upstream='9ce7771455630d616f29a4aa5cf1e152643ddb75'
name='Tihulu CHIMERA Preview.component'
fail() { printf 'CHIMERA Preview: %s\n' "$*" >&2; exit 1; }
[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || fail 'Native Apple Silicon macOS is required.'
for cmd in gh shasum unzip ditto plutil codesign lipo; do
  command -v "$cmd" >/dev/null 2>&1 || fail "Required command missing: $cmd"
done
gh auth status >/dev/null 2>&1 || fail 'Authenticate GitHub CLI with gh auth login first.'
parent="$HOME/Library/Audio/Plug-Ins/Components"
dest="$parent/$name"
[ ! -e "$dest" ] && [ ! -L "$dest" ] || fail 'Preview already exists; no files were replaced. Move that exact preview aside in Finder before retrying.'
work=$(mktemp -d)
pending=0
cleanup() {
  if [ "$pending" = 1 ]; then rm -rf -- "$dest"; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
gh api "repos/$repo/actions/artifacts/$artifact/zip" > "$work/artifact.zip"
printf '%s  %s\n' "$digest" "$work/artifact.zip" | shasum -a 256 -c -
mkdir "$work/files" "$work/au"
unzip -q "$work/artifact.zip" -d "$work/files"
(
  cd "$work/files"
  shasum -a 256 -c SHA256SUMS
  printf 'upstream_commit=%s\ntihulu_checkout=%s\nrun_id=%s\n' "$upstream" "$checkout" "$run" > "$work/expected-provenance"
  cmp -s PROVENANCE.txt "$work/expected-provenance" || fail 'Build provenance does not match the successful CI run.'
  ditto -x -k Tihulu-CHIMERA-Preview-arm64.zip "$work/au"
)
component="$work/au/$name"
plist="$component/Contents/Info.plist"
[ -d "$component" ] && [ ! -L "$component" ] || fail 'Expected Audio Unit bundle missing.'
[ "$(plutil -extract CFBundleIdentifier raw -o - "$plist")" = com.tihulu.chimera.preview.component ] || fail 'Unexpected bundle identifier.'
[ "$(plutil -extract AudioComponents.0.subtype raw -o - "$plist")" = ThVo ] || fail 'Unexpected Audio Unit subtype.'
[ "$(plutil -extract AudioComponents.0.manufacturer raw -o - "$plist")" = Tihu ] || fail 'Unexpected Audio Unit manufacturer.'
[ "$(plutil -extract AudioComponents.0.type raw -o - "$plist")" = aumu ] || fail 'Expected instrument Audio Unit.'
codesign --verify --deep --strict "$component"
lipo "$component/Contents/MacOS/CHIMERA" -verify_arch arm64
mkdir -p "$parent"
# Create the destination exclusively; never merge into an existing bundle.
mkdir "$dest" || fail 'Destination exists or could not be created.'
pending=1
ditto "$component" "$dest"
codesign --verify --deep --strict "$dest"
pending=0
printf '\nInstalled separate, ad-hoc-signed Preview: %s\n' "$dest"
printf 'Official CHIMERA was not replaced. Restart Logic and validate with: auval -v aumu ThVo Tihu\n'
