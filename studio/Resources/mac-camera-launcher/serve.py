"""Serve the two bundled players on this computer."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from threading import Thread
import webbrowser

root = Path(__file__).resolve().parent
assets = {"/classic": ("text/html; charset=utf-8", root / "index.html"),
          "/control.js": ("text/javascript; charset=utf-8", root / "control.js")}
types = {".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8",
         ".mjs":"text/javascript; charset=utf-8", ".js":"text/javascript; charset=utf-8",
         ".wasm":"application/wasm", ".task":"application/octet-stream"}
for file in (root / "gesture").rglob("*"):
    if file.is_file() and file.suffix in types:
        assets["/" + file.relative_to(root).as_posix()] = (types[file.suffix], file)


class Player(BaseHTTPRequestHandler):
    def log_request(self, code="-", size="-"):
        # Keep the launch URL visible in Terminal when the player loads its assets.
        if code != 200 and code != 302:
            super().log_request(code, size)

    def do_GET(self):
        if self.headers.get("Host") != self.server.authority:
            self.send_error(404)
            return
        if self.path == "/":
            self.send_response(302)
            self.send_header("Location", "/gesture/index.html")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        if self.path not in assets:
            self.send_error(404)
            return
        mime,file = assets[self.path]
        body = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
        gesture = self.path.startswith("/gesture/")
        scripts = "'self' 'wasm-unsafe-eval'" if gesture else "'self'"
        workers = "'self'" if gesture else "'none'"
        connects = "'self'" if gesture else "'none'"
        self.send_header("Content-Security-Policy",
                         f"default-src 'none'; script-src {scripts}; style-src 'self' 'unsafe-inline'; "
                         f"media-src 'self' blob:; worker-src {workers}; connect-src {connects}; frame-ancestors 'none'; "
                         "base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)


def open_player(url):
    try:
        opened = webbrowser.open(url)
    except (webbrowser.Error, OSError):
        opened = False
    if not opened:
        print("Tarayıcı otomatik açılamadı. Bu adresi tarayıcıya yapıştır: " + url, flush=True)


def main():
    required_files = (
        "gesture/index.html", "gesture/player.mjs", "gesture/style.css",
        "gesture/standalone-tracker.mjs", "gesture/paired-hands-worker.js",
        "gesture/music.mjs", "gesture/scale-catalog.mjs", "gesture/practice-scales.mjs",
        "gesture/legend.mjs", "gesture/expressive-helpers.mjs",
        "gesture/keyboard-bridge.mjs", "gesture/output.mjs", "gesture/hand-tracker.mjs",
        "gesture/vendor/hand_landmarker.task", "gesture/vendor/vision_bundle.mjs",
        "gesture/vendor/wasm/vision_wasm_internal.js",
        "gesture/vendor/wasm/vision_wasm_nosimd_internal.js",
        "gesture/vendor/wasm/vision_wasm_internal.wasm",
        "gesture/vendor/wasm/vision_wasm_nosimd_internal.wasm",
    )
    for name in required_files:
        if not (root / name).is_file():
            print("Paket eksik. ZIP’i yeniden aç ve içindeki Mac-Kamera.command dosyasına çift tıkla.", file=sys.stderr)
            print("Eksik dosya: Player/" + name, file=sys.stderr)
            return 1
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 0), Player)
    except OSError as error:
        print("Bu Mac’te yerel çalım sayfası başlatılamadı: " + str(error), file=sys.stderr)
        return 1
    with server:
        server.authority = "127.0.0.1:" + str(server.server_port)
        url = "http://" + server.authority + "/"
        print("Hand Studio · " + url, flush=True)
        print("Bu adresi bu Mac’te aç. Tarayıcı açılmazsa yukarıdaki adresin tamamını kopyalayıp yapıştır.", flush=True)
        print("Çalarken bu Terminal penceresi açık kalsın. Bitirmek için Control-C.", flush=True)
        Thread(target=open_player, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
