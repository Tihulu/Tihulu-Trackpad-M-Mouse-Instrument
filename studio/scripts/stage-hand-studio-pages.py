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
CATALOG_URL = "https://tihulu.github.io/Tihulu-Web-Studio/"
NOTICE_NAMES = ("LICENSE", "LICENSE-MIT", "LICENSING.md", "ATTRIBUTION.md", "NOTICE")
SOURCE_PATHS = ("studio/Resources/gesture-player", "studio/Resources/shared", "studio/scripts/package-hand-studio.py",
                "studio/scripts/prepare-hand-landmarker.py", *("studio/" + name for name in NOTICE_NAMES))
POLICY = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
          "style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; "
          "worker-src 'self'; connect-src 'self' https://tihulu.github.io https://api.github.com https://raw.githubusercontent.com; "
          "base-uri 'none'; form-action 'none'")
VERSIONED_SUFFIXES = {".mjs", ".js", ".css"}
LOCAL_ASSET = re.compile(r'''(["'])(\./[^"'\r\n]+)\1''')


def entry_assets(files, entry):
    """Follow this entry's literal first-party code and stylesheet dependencies."""
    pending = [entry]
    selected = {}
    while pending:
        name = pending.pop()
        if name in selected:
            continue
        body = files[name]
        selected[name] = body
        for _, url in LOCAL_ASSET.findall(body.decode("utf-8")):
            target = url[2:]
            if not target.startswith("vendor/") and Path(target).suffix in VERSIONED_SUFFIXES:
                if target not in files:
                    raise ValueError("Missing camera dependency: " + name + " -> " + target)
                pending.append(target)
    return selected


def versioned_assets(files, revision):
    """Keep every first-party dependency in the entry page's source revision."""
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Asset filenames require the complete source revision.")
    versions = {name: str(Path(name).with_name(Path(name).stem + "." + revision + Path(name).suffix))
                for name in files if not name.startswith("vendor/") and Path(name).suffix in VERSIONED_SUFFIXES}
    references = re.compile(r'''(["'])(\./[^"'\r\n]+)\1''')

    def rewrite(body):
        def replace(match):
            name = match[2][2:]
            return match[1] + "./" + versions[name] + match[1] if name in versions else match[0]
        return references.sub(replace, body.decode("utf-8")).encode("utf-8")

    result = dict(files)
    for name in versions:
        body = rewrite(files[name])
        result[name] = body
        result[versions[name]] = body
    for name in files:
        if Path(name).suffix == ".html":
            result[name] = rewrite(files[name])
    return result, versions


def public_html(body, revision, drums=False):
    text = body.decode("utf-8")
    if drums:
        text = text.replace('<a href="/gesture/index.html">Hand Studio</a>',
                            '<a href="./">Hand Studio</a><a href="' + CATALOG_URL + '">Tihulu Studios</a>')
        text = re.sub(r'\n<p id="hostPairing"[^>]*>.*?</p>', "", text)
    else:
        text = text.replace('href="/gesture/drums.html"', 'href="./drums.html"')
        text = text.replace('<a href="/classic">Keyboard &amp; MIDI tools</a>',
                            '<a href="' + CATALOG_URL + '">Tihulu Studios</a>')
        receipt = '<p role="status" id="receipt"></p>'
        if text.count(receipt) != 1:
            raise ValueError("Could not locate the Hand Studio MIDI output controls.")
        text = text.replace(receipt, receipt + '\n<div id="midiPitchCheck" data-module="../shared/pitch-check.js"></div>')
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


def stage(ref, vendor, site_root, drums_only=False):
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
        # Keep the camera publication's entire import graph in the same revision.
        # Native hosts retain their normal ../shared paths in the source files.
        shared = package["SHARED_SONG_ASSETS"]
        files.update({name:(studio / "Resources/shared" / name).read_bytes() for name in shared})
        for name, body in files.items():
            if Path(name).suffix in VERSIONED_SUFFIXES:
                for dependency in shared:
                    body = body.replace(("../shared/" + dependency).encode(), ("./" + dependency).encode())
                files[name] = body.replace(b"../camera/scale-catalog.mjs", b"./scale-catalog.mjs")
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
        if drums_only:
            files = entry_assets(files, "drums.html")
        files, versions = versioned_assets(files, revision)
        digests = {name:hashlib.sha256(body).hexdigest() for name, body in sorted(files.items())}
        if drums_only:
            camera = site_root / "camera"
            manifest = json.loads((camera / "source.json").read_text())
            # A Hand-only publication can have a newer, independent module graph.
            # Keep its entry and dependencies while updating the Air Drums graph.
            for name, digest in manifest["files"].items():
                if re.search(r"\.[0-9a-f]{40}\.(?:mjs|js|css)$", name):
                    if hashlib.sha256((camera / name).read_bytes()).hexdigest() != digest:
                        raise ValueError("An immutable camera asset changed: " + name)
            manifest.update({"airDrumsSourceRevision":revision,
                             "airDrumsSourceURL":SOURCE_URL + "/tree/" + revision,
                             "versionedAssets":{**manifest["versionedAssets"], **versions},
                             "files":{**manifest["files"], **digests}})
        else:
            manifest = {"sourceRevision":revision, "sourceURL":SOURCE_URL + "/tree/" + revision,
                        "airDrumsSourceRevision":revision, "airDrumsSourceURL":SOURCE_URL + "/tree/" + revision,
                        "versionedAssets":versions, "files":digests}
        files["source.json"] = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
    camera = site_root / "camera"
    # Older revisioned modules remain available to tabs opened before this publish.
    for name, body in files.items():
        destination = camera / name
        if re.search(r"\.[0-9a-f]{40}\.(?:mjs|js|css)$", name) and destination.exists() and destination.read_bytes() != body:
            raise ValueError("Refusing to overwrite an existing camera generation: " + name)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(body)
    (site_root / ".nojekyll").touch()
    home = site_root / "index.html"
    if home.is_file():
        text = home.read_text(encoding="utf-8")
        directory = site_root / "studios" / "index.html"
        directory_links_camera = (directory.is_file() and 'href="./studios/"' in text
                                  and 'href="../camera/"' in directory.read_text(encoding="utf-8"))
        embedded_stage = 'src="./performance/desk.js' in text
        if 'id="cameraPlayerLink"' not in text and not directory_links_camera and not embedded_stage:
            link = ('<a id="cameraPlayerLink" href="./camera/" style="display:block;padding:14px 20px;'
                    'text-align:center;background:#18382a;color:#c5f6d8;font:600 16px system-ui;'
                    'line-height:1.4">Open Hand Studio · camera, local sound &amp; Air Drums</a>')
            text, count = re.subn(r"(<body[^>]*>)", lambda match:match.group(1) + link, text, count=1, flags=re.I)
            if count != 1:
                raise ValueError("Could not add the camera link to the current Pages home.")
            home.write_text(text, encoding="utf-8")
    print(json.dumps({"sourceRevision":revision, "cameraDirectory":str(camera), "files":len(files),
                      "preservedHandEntry":drums_only}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", required=True, help="Committed source revision to publish.")
    parser.add_argument("--vendor", required=True, type=Path, help="Verified local model and MediaPipe runtime.")
    parser.add_argument("--site-root", required=True, type=Path, help="Existing gh-pages/docs checkout directory.")
    parser.add_argument("--drums-only", action="store_true", help="Update Air Drums while retaining the existing Hand entry and immutable graph.")
    args = parser.parse_args()
    stage(args.ref, args.vendor, args.site_root, args.drums_only)


if __name__ == "__main__":
    main()
