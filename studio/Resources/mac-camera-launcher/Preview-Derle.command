#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
  echo "Bu paket Mac üzerinde derlenir. Telefon ve tablet, Mac'in verdiği HTTPS adresine bağlanır."
  exit 1
fi
test -r Source/studio/Package.swift || { echo "ZIP’in tamamını açıp yeniden dene."; exit 1; }
build_sha=$(cat REVISION.txt)
python3 Source/studio/scripts/package-hand-studio-mobile.py --restore-wasm Camera-WASM.tar.xz
TIHULU_BUILD_CHANNEL=preview NOSPEAKER_STUDIO_BUILD_SHA="$build_sha" ./Source/studio/scripts/build-app.sh
open -n "./Source/studio/dist/Tihulu Trackpad & M. Mouse Instrument.app"
