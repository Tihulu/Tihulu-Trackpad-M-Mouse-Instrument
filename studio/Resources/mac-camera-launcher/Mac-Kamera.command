#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -r Player/serve.py ]; then
    echo "Player klasörü bulunamadı. ZIP’i yeniden aç ve Mac-Kamera.command dosyasını Player klasörünün yanındayken çalıştır." >&2
    exit 1
fi

# Terminal opened by Finder can have a different PATH from an interactive shell.
for python in python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    if command -v "$python" >/dev/null 2>&1 &&
        "$python" -c 'from http.server import ThreadingHTTPServer' >/dev/null 2>&1; then
        exec "$python" Player/serve.py "$@"
    fi
done
echo "Hand Studio için Python 3.7 veya üstü gerekiyor. Mac için Python 3’ü kurduktan sonra Mac-Kamera.command dosyasını yeniden aç." >&2
exit 1
