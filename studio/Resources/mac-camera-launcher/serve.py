"""Serve the bundled players on loopback or the Mac's private HTTPS address."""
import argparse
import errno
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import ssl
import sys
from threading import BoundedSemaphore, Thread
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
shared_songs = ("shared/song-import.mjs", "shared/song-import-core.mjs", "shared/song-import.css",
                "shared/song-search.mjs", "shared/world-scales.js", "camera/scale-catalog.mjs")
for name in shared_songs:
    file = root / name
    if file.is_file():
        assets["/" + name] = (types[file.suffix], file)
song_license = root / "gesture/SONG_DATA_LICENSE.md"
if song_license.is_file():
    assets["/gesture/SONG_DATA_LICENSE.md"] = ("text/plain; charset=utf-8", song_license)


class Player(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def log_request(self, code="-", size="-"):
        # Keep the launch URL visible in Terminal when the player loads its assets.
        if code != 200 and code != 302:
            super().log_request(code, size)

    def do_GET(self):
        if self.headers.get_all("Host") != [self.server.authority]:
            self.send_error(404)
            return
        if self.path == "/":
            self.send_response(302)
            self.send_header("Location", "/gesture/index.html")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        available = self.server.assets
        if self.path not in available:
            self.send_error(404)
            return
        mime,file = available[self.path]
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
        connects = "'self' https://tihulu.github.io https://api.github.com https://raw.githubusercontent.com" if gesture else "'none'"
        self.send_header("Content-Security-Policy",
                         f"default-src 'none'; script-src {scripts}; style-src 'self' 'unsafe-inline'; "
                         f"media-src 'self' blob:; worker-src {workers}; connect-src {connects}; frame-ancestors 'none'; "
                         "base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)


class PlayerServer(ThreadingHTTPServer):
    # Enough parallel file transfers for a room of phones, with a bounded worker set.
    daemon_threads = True
    request_queue_size = 64

    def __init__(self, address, handler):
        self.slots = BoundedSemaphore(48)
        super().__init__(address, handler)
        self.assets = dict(assets)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        # A browser may cancel a large model transfer or leave before trusting TLS.
        error = sys.exc_info()[1]
        if not isinstance(error, (ConnectionError, TimeoutError, ssl.SSLError)):
            super().handle_error(request, client_address)


def open_player(url):
    try:
        opened = webbrowser.open(url)
    except (webbrowser.Error, OSError):
        opened = False
    if not opened:
        print("Tarayıcı otomatik açılamadı. Bu adresi tarayıcıya yapıştır: " + url, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lan", action="store_true", help="Serve phones and tablets on private HTTPS.")
    parser.add_argument("--address", help="Mac private IPv4 address, selected automatically by default.")
    parser.add_argument("--port", type=int, default=47813, help="Keep the same browser origin for saved presets (default 47813). Use 0 for a temporary origin.")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if args.address and not args.lan:
        parser.error("--address requires --lan")
    if not 0 <= args.port <= 65535:
        parser.error("Choose a port between 0 and 65535.")
    required_files = (
        "gesture/index.html", "gesture/player.mjs", "gesture/style.css",
        "gesture/midi-panel.js", "gesture/midi-panel.css", "gesture/panel-template.js",
        "gesture/panel-presets.js", "gesture/panel-controls.js", "gesture/instrument-profiles.js", "gesture/note-range.js",
        "gesture/standalone-tracker.mjs", "gesture/paired-hands-worker.js",
        "gesture/music.mjs", "gesture/scale-catalog.mjs", "gesture/practice-scales.mjs",
        "gesture/legend.mjs", "gesture/expressive-helpers.mjs",
        "gesture/keyboard-bridge.mjs", "gesture/output.mjs", "gesture/hand-voices.mjs", "gesture/hand-tracker.mjs",
        "gesture/drums.html", "gesture/drums.css", "gesture/drums.mjs", "gesture/drum-player.mjs",
        "gesture/pen-tracker.mjs", "gesture/pen-shaft-vision.mjs", "gesture/pen-color-shafts.mjs", "gesture/pen-kit.mjs", "gesture/pen-camera.mjs", "gesture/drum-midi.mjs", "gesture/performance-timers.mjs", "gesture/drum-pattern.mjs", "gesture/accompaniment-clock.mjs", "gesture/camera-accompaniment.mjs",
        "gesture/camera-language.mjs", "gesture/camera-presets.mjs", "gesture/song-repertoire.mjs",
        "gesture/chord-note-editor.mjs", "gesture/free-assign.mjs", "gesture/free-pitches.mjs",
        "gesture/song-workspace.mjs", "gesture/song-player.mjs",
        "gesture/song-library.mjs", "gesture/kimseye-score.mjs", "gesture/kimseye-arrangement.mjs",
        "gesture/SONG_DATA_LICENSE.md",
        "gesture/vendor/hand_landmarker.task", "gesture/vendor/vision_bundle.mjs",
        "gesture/vendor/wasm/vision_wasm_internal.js",
        "gesture/vendor/wasm/vision_wasm_nosimd_internal.js",
        "gesture/vendor/wasm/vision_wasm_internal.wasm",
        "gesture/vendor/wasm/vision_wasm_nosimd_internal.wasm",
    )
    for name in (*required_files, *shared_songs):
        if not (root / name).is_file():
            print("Paket eksik. ZIP’i yeniden aç ve içindeki Mac-Kamera.command dosyasına çift tıkla.", file=sys.stderr)
            print("Eksik dosya: Player/" + name, file=sys.stderr)
            return 1
    address, protocol = "127.0.0.1", "http"
    try:
        if args.lan:
            from lan import find_address, openssl, prepare_identity, private_address
            address = private_address(args.address) if args.address else find_address()
            certificate, key, public_root = prepare_identity(address)
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.minimum_version = ssl.TLSVersion.TLSv1_2
            context.load_cert_chain(certificate, key)
            protocol = "https"
        server = PlayerServer((address, args.port), Player)
        if args.lan:
            # Defer handshakes into the request worker so one waiting browser cannot
            # block other phones while a certificate trust dialog is open.
            server.socket = context.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
            server.assets["/Camera-Root.cer"] = ("application/x-x509-ca-cert", public_root)
    except (OSError, ValueError) as error:
        if isinstance(error, OSError) and error.errno == errno.EADDRINUSE:
            print("Port zaten kullanımda. Açık Hand Studio Terminal penceresindeki adresi kullan "
                  "veya portu kullanan uygulamayı kapatıp tekrar dene.", file=sys.stderr)
        else:
            print("Bu Mac’te yerel çalım sayfası başlatılamadı: " + str(error), file=sys.stderr)
        return 1
    with server:
        server.authority = address + ":" + str(server.server_port)
        url = protocol + "://" + server.authority + "/"
        print("Hand Studio · " + url, flush=True)
        if args.lan:
            print("Aynı özel Wi-Fi ağındaki telefon ve tabletlerde bu HTTPS adresini aç.", flush=True)
            print("Her cihaz kendi kamerasını ve ses çıkışını kullanır. Bateri için davul ve iki kalemli kamera setini aç.", flush=True)
            print("İlk bağlantı için Telefon-Tablet.txt içindeki sertifika güven adımlarını tamamla.", flush=True)
            print("Sertifika · " + str(public_root), flush=True)
            print(openssl("x509", "-inform", "DER", "-in", public_root, "-noout", "-fingerprint", "-sha256").strip(), flush=True)
            print("Sertifika adresi · " + url + "Camera-Root.cer", flush=True)
        else:
            print("Bu adresi bu Mac’te aç. Tarayıcı açılmazsa yukarıdaki adresin tamamını kopyalayıp yapıştır.", flush=True)
        print("Çalarken bu Terminal penceresi açık kalsın. Bitirmek için Control-C.", flush=True)
        if not args.no_browser:
            Thread(target=open_player, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
