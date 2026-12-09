"""Pin the Controller and Scale module graphs after shared MIDI panel changes."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

DOCS = Path(__file__).resolve().parents[1] / "docs"
IMPORT = re.compile(r"""^[ \t]*(?:import|export)\s+(?:[^;'\"]*?\bfrom\s*)?(['\"])(\.{1,2}/[^'\"]+)\1""", re.MULTILINE)
DYNAMIC = re.compile(r"""\bimport\(\s*(['\"])(\.{1,2}/[^'\"]+)\1\s*\)""")
START = "<!-- Shared panel application module revisions -->"
END = "<!-- End shared panel application module revisions -->"


def relative(path, directory):
    value = os.path.relpath(path, directory).replace(os.sep, "/")
    return value if value.startswith("../") else "./" + value


def refreshed(directory):
    def revision(path):
        return relative(path, directory) + "?v=" + sha256(path.read_bytes()).hexdigest()[:16]

    entry = directory / "app.js"
    pending, visited, aliases = [entry], set(), {}
    while pending:
        source = pending.pop()
        if source in visited:
            continue
        if not source.is_relative_to(DOCS):
            raise ValueError(f"Module outside published instruments: {source}")
        visited.add(source)
        aliases[relative(source, directory)] = revision(source)
        for pattern in (IMPORT, DYNAMIC):
            for match in pattern.finditer(source.read_text()):
                parsed = urlsplit(match[2])
                target = (source.parent / parsed.path).resolve()
                alias = relative(target, directory)
                if parsed.query:
                    alias += "?" + parsed.query
                aliases[alias] = revision(target)
                pending.append(target)
    block = "\n".join([START, '<script type="importmap">',
        json.dumps({"imports": aliases}, indent=2, sort_keys=True), "</script>", END])
    html = (directory / "index.html").read_text()
    if START in html:
        if html.count(START) != 1 or html.count(END) != 1:
            raise ValueError("Invalid shared panel asset block")
        before, tail = html.split(START)
        _, tail = tail.split(END)
        html = before + block + tail
    else:
        html = html.replace("</head>", block + "\n</head>")

    def style(match):
        url = urlsplit(match[2])
        if url.scheme or url.netloc or not url.path.startswith("."):
            return match[0]
        return match[1] + revision((directory / url.path).resolve()) + match[3]

    html = re.sub(r'(<link rel="stylesheet" href=")([^\"]+)(")', style, html)
    html, count = re.subn(r'<script type="module" src="\./app\.js(?:\?[^\"]*)?"></script>',
                         '<script type="module" src="' + revision(entry) + '"></script>', html)
    if count != 1:
        raise ValueError(f"Expected a single application entry: {directory.name}")
    return html


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for name in ("gamepad-studio", "scale-piano"):
        path = DOCS / name / "index.html"
        updated = refreshed(path.parent)
        if updated == path.read_text():
            continue
        if args.check:
            parser.exit(1, "Run python3 tools/refresh-panel-app-assets.py after editing instruments.\n")
        path.write_text(updated)
