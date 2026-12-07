#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -r Player/serve.py ] || [ ! -r Player/lan.py ]; then
    echo "Player klasörü eksik. ZIP’i yeniden aç ve bu dosyayı Player klasörünün yanında çalıştır." >&2
    exit 1
fi
for python in python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    if command -v "$python" >/dev/null 2>&1 &&
        "$python" -c 'from http.server import ThreadingHTTPServer; import ssl' >/dev/null 2>&1; then
        exec "$python" Player/serve.py --lan "$@"
    fi
done
echo "Yerel kamera sunucusu için Python 3.7 veya üstü gerekiyor." >&2
exit 1
