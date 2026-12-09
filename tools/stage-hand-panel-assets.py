"""Pin the Hand entry and shared panel graph to a published source commit.

Air Drums keeps its existing entry and immutable modules. The shared panel is
copied from its common source into this camera generation because the camera's
strict CSP does not allow an inline import map. Older tabs keep all old URLs.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
CAMERA = ROOT / "docs/camera"
SUFFIXES = {".js", ".mjs", ".css"}
LOCAL = re.compile(r'''(["'])(\.{1,2}/[^"'\r\n]+)\1''')
REVISION = re.compile(r"\.[a-f0-9]{40}(?=\.(?:mjs|js|css)$)")
SHARED = {"midi-panel.js", "panel-controls.js", "panel-template.js", "panel-presets.js",
          "instrument-profiles.js", "note-range.js", "midi-panel.css"}
SOURCE_URL = "https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument"


def stage(revision):
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("Use the complete published source commit.")
    subprocess.run(["git", "cat-file", "-e", revision + "^{commit}"], cwd=ROOT, check=True)
    manifest = json.loads((CAMERA / "source.json").read_text())
    old_revision = manifest["sourceRevision"]
    old_versions = manifest["versionedAssets"]
    available = set(subprocess.check_output(
        ["git", "ls-tree", "--name-only", revision + ":docs/camera"], cwd=ROOT, text=True).splitlines())

    def source(name, shared=False):
        folder = "docs/mobile-studio/" if shared else "docs/camera/"
        return subprocess.check_output(["git", "show", revision + ":" + folder + name], cwd=ROOT).decode()

    def reference(url):
        if url.startswith("../mobile-studio/"):
            name = url.removeprefix("../mobile-studio/")
            return (name, True) if name in SHARED else None
        if not url.startswith("./") or url.startswith("./vendor/"):
            return None
        name = REVISION.sub("", url[2:])
        if name in SHARED:
            return name, True
        if Path(name).suffix in SUFFIXES and name in available:
            return name, False
        return None

    entry = source("index.html")
    files = {}
    provenance = {}
    pending = [("player.mjs", False)]
    pending.extend(item for _, url in LOCAL.findall(entry) if (item := reference(url)))
    while pending:
        name, shared = pending.pop()
        if name in files:
            continue
        body = source(name, shared)
        files[name] = body
        if shared:
            provenance[name] = "docs/mobile-studio/" + name
        for _, url in LOCAL.findall(body):
            if shared and url.startswith("./") and url[2:] in SHARED:
                pending.append((url[2:], True))
            elif item := reference(url):
                pending.append(item)
    if not SHARED.issubset(files):
        raise ValueError("The published source does not contain the complete shared panel graph.")
    versions = {name: str(Path(name).with_name(Path(name).stem + "." + revision + Path(name).suffix))
                for name in files}

    def rewrite(body):
        def replace(match):
            url = match[2]
            name = REVISION.sub("", url.removeprefix("./")) if url.startswith("./") else None
            if url.startswith("../mobile-studio/"):
                name = url.removeprefix("../mobile-studio/")
            return match[1] + "./" + versions[name] + match[1] if name in versions else match[0]
        return LOCAL.sub(replace, body)

    # Check all already-published immutable bytes before generating any files.
    for name, digest in manifest["files"].items():
        if REVISION.search(name) and hashlib.sha256((CAMERA / name).read_bytes()).hexdigest() != digest:
            raise ValueError("An immutable camera asset changed: " + name)
    updates = {}
    for name, body in files.items():
        encoded = rewrite(body).encode()
        updates[name] = encoded
        updates[versions[name]] = encoded
    entry = re.sub(re.escape(SOURCE_URL) + r'/tree/[a-f0-9]{40}(?:/docs/camera)?(?=">Source code</a>)',
                   SOURCE_URL + "/tree/" + revision + "/docs/camera", rewrite(entry))
    updates["index.html"] = entry.encode()
    for name, body in updates.items():
        destination = CAMERA / name
        if REVISION.search(name) and destination.exists() and destination.read_bytes() != body:
            raise ValueError("Refusing to overwrite an existing camera generation: " + name)
        destination.write_bytes(body)
    manifest.update({"sourceRevision": revision, "sourceURL": SOURCE_URL + "/tree/" + revision + "/docs/camera",
                     "upstreamSourceRevision": manifest.get("upstreamSourceRevision", old_revision),
                     "sharedSources": provenance,
                     "versionedAssets": {**old_versions, **versions},
                     "files": {**manifest["files"], **{name: hashlib.sha256(body).hexdigest() for name, body in updates.items()}}})
    # Retain hashes for all immutable generations, while refreshing changed
    # canonical documentation such as the expanded song source credits.
    for name in manifest["files"]:
        if not REVISION.search(name):
            manifest["files"][name] = hashlib.sha256((CAMERA / name).read_bytes()).hexdigest()
    (CAMERA / "source.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    print(json.dumps({"sourceRevision": revision, "handAssets": len(versions),
                      "sharedAssets": sorted(provenance), "preservedDrumEntry": True}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision", help="Published commit containing the canonical source graph")
    stage(parser.parse_args().revision)
