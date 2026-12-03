#!/bin/sh
# Install an isolated Preview from a verified GitHub Actions artifact.
set -eu
repository=Tihulu/Tihulu-Trackpad-M-Mouse-Instrument
fail() { printf 'Tihulu Preview installer: %s\n' "$*" >&2; exit 1; }
[ "$(uname -s)" = Darwin ] || fail 'macOS is required.'
command -v gh >/dev/null || fail 'Install GitHub CLI and sign in with gh auth login.'
command -v python3 >/dev/null || fail 'Python 3 is required.'
revision="${TIHULU_PREVIEW_REF:-codex/performance-preview-installer}"
scratch=$(mktemp -d "${TMPDIR:-/tmp}/tihulu-preview-install.XXXXXX")
mounted=no
cleanup() {
    if [ "$mounted" = yes ]; then hdiutil detach "$scratch/mount" -quiet || return 1; fi
    rm -rf "$scratch"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
gh api "repos/$repository/commits/$revision" --jq .sha > "$scratch/commit"
commit=$(cat "$scratch/commit")
gh api "repos/$repository/commits/$commit/check-runs?per_page=100" > "$scratch/checks.json"
gh api "repos/$repository/actions/runs?head_sha=$commit&event=pull_request&per_page=100" > "$scratch/runs.json"
python3 - "$scratch" <<'PY'
import json, pathlib, sys
p=pathlib.Path(sys.argv[1])
checks=json.loads((p/'checks.json').read_text())['check_runs']
for name in ('Shared core tests','macOS build','Local RAG portable tests and corpus coverage'):
    matches=[c for c in checks if c['name']==name]
    assert matches and max(matches,key=lambda c:c['id'])['conclusion']=='success', f'{name} has not passed on this revision.'
gate=[c for c in checks if c['name']=='Required CI gate']
assert gate and max(gate,key=lambda c:c['id'])['conclusion']=='success', 'Required CI gate has not passed.'
runs=json.loads((p/'runs.json').read_text())['workflow_runs']
commit=(p/'commit').read_text().strip()
matching=[r for r in runs if r['name']=='TIHULU Trackpad Instrument CI' and
          r['event']=='pull_request' and r['head_sha']==commit and
          r['status']=='completed' and r['conclusion']=='success']
if not matching: sys.exit('No successful product CI run found for this Preview revision.')
run=max(matching,key=lambda r:r['id'])
(p/'run').write_text(str(run['id']))
PY
run=$(cat "$scratch/run")
gh api "repos/$repository/actions/runs/$run/artifacts" > "$scratch/artifacts.json"
python3 - "$scratch" <<'PY'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1])
a,=[a for a in json.loads((p/'artifacts.json').read_text())['artifacts'] if a['name']=='TIHULU-0.3.0-preview-DMG' and not a['expired']]
(p/'artifact').write_text(str(a['id']))
PY
artifact=$(cat "$scratch/artifact")
gh api "repos/$repository/actions/artifacts/$artifact/zip" > "$scratch/artifact.zip"
python3 - "$scratch" <<'PY'
import hashlib,json,pathlib,sys,zipfile
p=pathlib.Path(sys.argv[1])
a,=[a for a in json.loads((p/'artifacts.json').read_text())['artifacts'] if str(a['id'])==(p/'artifact').read_text()]
data=(p/'artifact.zip').read_bytes()
assert len(data)==a['size_in_bytes'] and 'sha256:'+hashlib.sha256(data).hexdigest()==a['digest'], 'Artifact checksum mismatch.'
with zipfile.ZipFile(p/'artifact.zip') as z:
    names={'Tihulu-0.3.0-preview.dmg','PREVIEW-PROVENANCE.txt','PREVIEW-SHA256SUMS'}
    assert len(z.namelist())==3 and set(z.namelist())==names and z.testzip() is None
    provenance=dict(line.split('=',1) for line in z.read('PREVIEW-PROVENANCE.txt').decode().splitlines())
    assert provenance['head_sha']==(p/'commit').read_text().strip() and provenance['run_id']==(p/'run').read_text()
    expected,name=z.read('PREVIEW-SHA256SUMS').decode().split()
    assert name=='Tihulu-0.3.0-preview.dmg'
    image=z.read(name)
    assert hashlib.sha256(image).hexdigest()==expected
    (p/name).write_bytes(image)
    (p/'checkout').write_text(provenance['checkout_sha'])
    (p/'tree').write_text(provenance['checkout_tree'])
PY
checkout=$(cat "$scratch/checkout")
gh api "repos/$repository/git/commits/$checkout" --jq .tree.sha > "$scratch/built-tree"
gh api "repos/$repository/git/commits/$commit" --jq .tree.sha > "$scratch/head-tree"
[ "$(cat "$scratch/tree")" = "$(cat "$scratch/head-tree")" ] || fail 'Artifact tree differs from the requested revision.'
[ "$(cat "$scratch/tree")" = "$(cat "$scratch/built-tree")" ] || fail 'Built tree mismatch.' 
hdiutil verify "$scratch/Tihulu-0.3.0-preview.dmg" >/dev/null
mkdir "$scratch/mount"
hdiutil attach "$scratch/Tihulu-0.3.0-preview.dmg" -readonly -nobrowse -mountpoint "$scratch/mount" -quiet
mounted=yes
app="$scratch/mount/Tihulu Trackpad & M. Mouse Instrument Preview.app"
[ "$(plutil -extract NoSpeakerBuildSHA raw -o - "$app/Contents/Info.plist")" = "$checkout" ] || fail 'Embedded build mismatch.'
[ "$(plutil -extract CFBundleIdentifier raw -o - "$app/Contents/Info.plist")" = com.tihulu.trackpadmmouseinstrument.preview ] || fail 'Unexpected app identity.'
codesign --verify --deep --strict "$app"
root="${TIHULU_PREVIEW_APP_ROOT:-$HOME/Applications/Tihulu Previews}"
mkdir -p "$root"
destination="$root/Tihulu Instrument Preview - $checkout.app"
[ ! -e "$destination" ] || fail "Preview already exists at $destination"
stage=$(mktemp -d "$root/.staging.XXXXXX")
if ! ditto "$app" "$stage/preview.app"; then rm -rf "$stage"; fail 'Copy failed.'; fi
if ! codesign --verify --deep --strict "$stage/preview.app"; then rm -rf "$stage"; fail 'Staged app verification failed.'; fi
mv "$stage/preview.app" "$destination"
rmdir "$stage"
hdiutil detach "$scratch/mount" -quiet
mounted=no
printf 'Installed Preview %s\n%s\n' "$checkout" "$destination"
open -R "$destination"
