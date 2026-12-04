#!/bin/sh
set -eu
repo=${1:-.}
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
revision=a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c
for path in studio/scripts/test-remote-browser.cjs studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift; do
    mkdir -p "$tmp/$(dirname "$path")"
    git -C "$repo" show "$revision:$path" > "$tmp/$path"
done
cat "$here/cases.cjs" >> "$tmp/studio/scripts/test-remote-browser.cjs"
node --test "$tmp/studio/scripts/test-remote-browser.cjs"
