#!/usr/bin/env python3
"""Stage the committed camera player into an existing GitHub Pages document root."""
import argparse
import hashlib
import html
import io
import json
from pathlib import Path
import re
import runpy
import subprocess
import tarfile
import tempfile

REPO = Path(__file__).resolve().parents[2]
SOURCE_URL = "https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument"
NOTICE_NAMES = ("LICENSE", "LICENSE-MIT", "LICENSING.md", "ATTRIBUTION.md", "NOTICE")
SOURCE_PATHS = ("studio/Resources/gesture-player", "studio/scripts/package-hand-studio.py",
                "studio/scripts/prepare-hand-landmarker.py", *("studio/" + name for name in NOTICE_NAMES))
POLICY = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
          "style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; "
          "worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'")


def public_html(body, revision, drums=False):
    text = body.decode("utf-8")
    if drums:
        text = text.replace('href="/gesture/index.html"', 'href="./"')
        text = re.sub(r'\n<p id="hostPairing"[^>]*>.*?</p>', "", text)
    else:
        text = text.replace('href="/gesture/drums.html"', 'href="./drums.html"')
        text = text.replace('<a href="/classic">Keyboard &amp; MIDI tools</a>',
                            '<a href="../">Tihulu home</a>')
    if re.search(r'(?:href|src)="/(?!/)', text):
        raise ValueError("The public player still contains a server-root URL.")
    meta = '<meta http-equiv="Content-Security-Policy" content="' + html.escape(POLICY, quote=True) + '">\n'
    meta += '<meta name="referrer" content="no-referrer">\n<link rel="stylesheet" href="./pages.css">\n'
    text = text.replace("</head>", meta + "</head>", 1)
    footer = ('<footer class="publicInfo"><p>Camera processing and sound run on this device. '
              '<a href="' + SOURCE_URL + '/blob/' + revision + '/docs/HAND_STUDIO.md">Help</a> · '
              '<a href="' + SOURCE_URL + '/tree/' + revision + '">Source code</a> · '
              '<a href="./LICENSING.md">Licenses</a></p></footer>\n')
    return text.replace("</body>", footer + "</body>", 1).encode("utf-8")


def stage(ref, vendor, site_root):
    revision = subprocess.check_output(["git", "rev-parse", "--verify", ref + "^{commit}"],
                                       cwd=REPO, text=True).strip()
    source = subprocess.check_output(["git", "archive", revision, *SOURCE_PATHS], cwd=REPO)
    with tempfile.TemporaryDirectory(prefix="tihulu-pages-source-") as scratch:
        checkout = Path(scratch)
        with tarfile.open(fileobj=io.BytesIO(source)) as archive:
            for entry in archive:
                if entry.isfile():
                    destination = checkout / entry.name
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(archive.extractfile(entry).read())
        studio = checkout / "studio"
        prepare = runpy.run_path(str(studio / "scripts/prepare-hand-landmarker.py"))
        prepare["verify"](vendor)
        package = runpy.run_path(str(studio / "scripts/package-hand-studio.py"))
        resources = studio / "Resources/gesture-player"
        files = {name:(resources / name).read_bytes() for name in package["GESTURE_ASSETS"]}
        for name in (*prepare["FILES"], "hand_landmarker.task", "NOTICE-MediaPipe.txt", "LICENSE-MediaPipe.txt"):
            files["vendor/" + name] = (vendor / name).read_bytes()
        for name in NOTICE_NAMES:
            files[name] = (studio / name).read_bytes()
        files["LICENSING.md"] = files["LICENSING.md"].replace(
            b"(Resources/gesture-player/SONG_DATA_LICENSE.md)", b"(./SONG_DATA_LICENSE.md)")
        files["index.html"] = public_html(files["index.html"], revision)
        files["drums.html"] = public_html(files["drums.html"], revision, drums=True)
        files["pages.css"] = (".publicInfo{max-width:1240px;margin:auto;padding:0 clamp(15px,4vw,60px) 24px;"
                              "color:#bdcdc3;font-size:.85rem;line-height:1.55}.publicInfo a{white-space:nowrap}\n").encode()
        manifest = {"sourceRevision":revision, "sourceURL":SOURCE_URL + "/tree/" + revision,
                    "files":{name:hashlib.sha256(body).hexdigest() for name, body in sorted(files.items())}}
        files["source.json"] = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
    camera = site_root / "camera"
    for name, body in files.items():
        destination = camera / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(body)
    (site_root / ".nojekyll").touch()
    home = site_root / "index.html"
    if home.is_file():
        text = home.read_text(encoding="utf-8")
        if 'id="cameraPlayerLink"' not in text:
            link = ('<a id="cameraPlayerLink" href="./camera/" style="display:block;padding:14px 20px;'
                    'text-align:center;background:#18382a;color:#c5f6d8;font:600 16px system-ui;'
                    'line-height:1.4">Open Hand Studio · camera, local sound &amp; Air Drums</a>')
            text, count = re.subn(r"(<body[^>]*>)", lambda match:match.group(1) + link, text, count=1, flags=re.I)
            if count != 1:
                raise ValueError("Could not add the camera link to the current Pages home.")
            home.write_text(text, encoding="utf-8")
    print(json.dumps({"sourceRevision":revision, "cameraDirectory":str(camera), "files":len(files)}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", required=True, help="Committed source revision to publish.")
    parser.add_argument("--vendor", required=True, type=Path, help="Verified local model and MediaPipe runtime.")
    parser.add_argument("--site-root", required=True, type=Path, help="Existing gh-pages/docs checkout directory.")
    args = parser.parse_args()
    stage(args.ref, args.vendor, args.site_root)


if __name__ == "__main__":
    main()
