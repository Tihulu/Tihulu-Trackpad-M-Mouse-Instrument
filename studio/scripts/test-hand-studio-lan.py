#!/usr/bin/env python3
"""Exercise the lightweight server using local TLS and simultaneous simulated clients."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import importlib.util
from pathlib import Path
import posixpath
import re
import runpy
import socket
import ssl
import tempfile
from threading import Thread
import unittest

LAUNCHER = Path(__file__).resolve().parents[1] / "Resources/mac-camera-launcher"
STUDIO = LAUNCHER.parents[1]


def load(name, directory=LAUNCHER):
    spec = importlib.util.spec_from_file_location(name, directory / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


lan, serve = load("lan"), load("serve")


class LocalCameraLAN(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scratch = tempfile.TemporaryDirectory()
        cls.directory = Path(cls.scratch.name)
        cls.certificate, cls.key, cls.root = lan.prepare_identity("192.168.10.2", cls.directory)

    @classmethod
    def tearDownClass(cls):
        cls.scratch.cleanup()

    def test_only_canonical_private_ipv4_is_accepted(self):
        for value in ("192.168.10.2", "10.0.0.3", "172.16.0.2", "172.31.9.4"):
            self.assertEqual(lan.private_address(value), value)
        for value in ("127.0.0.1", "0.0.0.0", "8.8.8.8", "172.32.0.1", "192.168.01.2", "localhost", "::1"):
            with self.assertRaises(ValueError):
                lan.private_address(value)

    def test_identity_is_valid_for_private_address_and_reused(self):
        context = ssl.create_default_context(cafile=str(self.directory / "root.pem"))
        self.assertTrue(context.check_hostname)
        detail = ssl._ssl._test_decode_cert(str(self.certificate))
        self.assertIn(("IP Address", "192.168.10.2"), detail["subjectAltName"])
        before = self.root.read_bytes()
        lan.prepare_identity("192.168.10.2", self.directory)
        self.assertEqual(self.root.read_bytes(), before)
        self.assertEqual(self.key.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.directory.stat().st_mode & 0o777, 0o700)
        self.assertFalse((self.directory / "root.key").exists())

    def test_parallel_https_players_keep_assets_isolated(self):
        page = self.directory / "index.html"
        page.write_text("<html>Hand Studio</html>")
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.load_cert_chain(self.certificate, self.key)
        server = serve.PlayerServer(("127.0.0.1", 0), serve.Player)
        server.authority = "192.168.10.2:" + str(server.server_port)
        server.assets = {"/gesture/index.html": ("text/html; charset=utf-8", page),
                         "/Camera-Root.cer": ("application/x-x509-ca-cert", self.root)}
        server.socket = context.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        trusted = ssl.create_default_context(cafile=str(self.directory / "root.pem"))

        def request(path="/gesture/index.html", host=None):
            raw = socket.create_connection(("127.0.0.1", server.server_port), timeout=5)
            with trusted.wrap_socket(raw, server_hostname="192.168.10.2") as stream:
                stream.sendall(("GET " + path + " HTTP/1.1\r\nHost: " + (host or server.authority) +
                                "\r\nConnection: close\r\n\r\n").encode("ascii"))
                result = http.client.HTTPResponse(stream)
                result.begin()
                return result.status, result.getheaders(), result.read()

        try:
            # Keep one TLS handshake pending while twelve independent clients load.
            with socket.create_connection(("127.0.0.1", server.server_port), timeout=5):
                with ThreadPoolExecutor(max_workers=12) as clients:
                    responses = list(clients.map(lambda _: request(), range(12)))
            self.assertTrue(all(result[0] == 200 and result[2] == page.read_bytes() for result in responses))
            headers = dict(responses[0][1])
            self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
            self.assertIn("connect-src 'self' https://tihulu.github.io https://api.github.com https://raw.githubusercontent.com;",
                          headers["Content-Security-Policy"])
            self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
            self.assertEqual(request("/Camera-Root.cer")[2], self.root.read_bytes())
            self.assertEqual(request("/server.key")[0], 404)
            self.assertEqual(request("/gesture/../../server.key")[0], 404)
            self.assertEqual(request(host="unrelated.example")[0], 404)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(5)

    def test_packaged_module_graph_and_song_credit_are_reachable(self):
        package = runpy.run_path(str(STUDIO / "scripts/package-hand-studio.py"))
        names = set(package["GESTURE_ASSETS"])
        source = (STUDIO / "Sources/NoSpeakerCore/RemotePageRequest.swift").read_text()
        # Swift permits several raw-value cases in one declaration. Read every
        # assignment while keeping the package/native inventory equality exact.
        declarations = re.findall(r'\bcase\s+(?:\w+\s*=\s*"[^\"]+"\s*,\s*)*\w+\s*=\s*"[^\"]+"', source)
        native = {name for declaration in declarations
                  for name in re.findall(r'=\s*"([^\"]+)"', declaration)}
        self.assertEqual(names, {name for name in native if not name.startswith("vendor/")})
        build = (STUDIO / "scripts/build-app.sh").read_text()
        asset_loop = re.search(
            r'for asset in ([^;]+);\s*do\s*cp "\$hand_source/\$asset" "\$hand_dest/\$asset"\s*done', build)
        self.assertIsNotNone(asset_loop)
        self.assertEqual(names, set(asset_loop.group(1).split()))
        player = STUDIO / "Resources/gesture-player"
        shared = set(package["SHARED_SONG_ASSETS"])
        package_files = {"gesture/" + name: player / name for name in names}
        package_files.update({"shared/" + name: STUDIO / "Resources/shared" / name for name in shared})
        package_files["camera/scale-catalog.mjs"] = player / "scale-catalog.mjs"
        for name, file in package_files.items():
            if not name.endswith((".mjs", ".js")):
                continue
            module = file.read_text()
            for imported in re.findall(r'''(?:\bfrom\s+|\bimport\s*(?:\(\s*)?|\bnew\s+URL\(\s*)["'](\.{1,2}/[^"']+)["']''', module):
                relative = posixpath.normpath((Path(name).parent / imported).as_posix())
                self.assertTrue(relative in package_files or relative.startswith("gesture/vendor/"), (name, imported))

        with tempfile.TemporaryDirectory() as scratch:
            directory = Path(scratch)
            (directory / "serve.py").write_bytes((LAUNCHER / "serve.py").read_bytes())
            for name, source in package_files.items():
                file = directory / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(source.read_bytes())
            (directory / "gesture/README.md").write_text("This is not a public asset.")
            local = load("serve", directory)
            server = local.PlayerServer(("127.0.0.1", 0), local.Player)
            server.authority = "127.0.0.1:" + str(server.server_port)
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()

            def request(path):
                connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                try:
                    connection.request("GET", path)
                    response = connection.getresponse()
                    return response.status, response.getheader("Content-Type"), response.read()
                finally:
                    connection.close()

            try:
                for name, source in package_files.items():
                    status, content_type, body = request("/" + name)
                    self.assertEqual(status, 200, name)
                    self.assertEqual(body, source.read_bytes(), name)
                    if name.endswith((".mjs", ".js")):
                        self.assertEqual(content_type, "text/javascript; charset=utf-8", name)
                for path in ("/shared/song-import.mjs?proxy=1", "/shared/private.mjs", "/camera/../serve.py"):
                    self.assertEqual(request(path)[0], 404)
                status, content_type, body = request("/gesture/SONG_DATA_LICENSE.md")
                self.assertEqual(status, 200)
                self.assertEqual(content_type, "text/plain; charset=utf-8")
                self.assertIn(b"Attribution-NonCommercial-ShareAlike", body)
                for path in ("/gesture/README.md", "/gesture/SONG_DATA_LICENSE.md?raw=1",
                             "/SONG_DATA_LICENSE.md", "/gesture/../serve.py"):
                    self.assertEqual(request(path)[0], 404, path)
            finally:
                server.shutdown()
                server.server_close()
                thread.join(5)

    def test_simultaneous_launches_reuse_one_consistent_identity(self):
        with tempfile.TemporaryDirectory() as scratch:
            directory = Path(scratch)
            with ThreadPoolExecutor(max_workers=4) as launchers:
                results = list(launchers.map(lambda _: lan.prepare_identity("192.168.10.2", directory), range(4)))
            self.assertTrue(all(result == results[0] for result in results))
            certificate, key, root = results[0]
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(certificate, key)
            self.assertTrue(root.is_file())
            key.write_text("interrupted key write")
            certificate, key, root = lan.prepare_identity("192.168.10.2", directory)
            context.load_cert_chain(certificate, key)


if __name__ == "__main__":
    unittest.main()
