#!/usr/bin/env python3
"""Apply a bounded, reviewed patch to one exact CHIMERA source revision."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()

def blob_sha(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--check", action="store_true", help="validate all edits without writing")
    a = parser.parse_args()
    root = a.checkout.resolve()
    expected = "9ce7771455630d616f29a4aa5cf1e152643ddb75"
    if git(root, "rev-parse", "HEAD") != expected:
        raise SystemExit("Incorrect pinned upstream revision")
    if git(root, "status", "--porcelain", "--untracked-files=all"):
        raise SystemExit("Checkout must be clean; do not overwrite local edits")
    staged = {}
    for manifest_name in ("backend.patch.json", "editor.patch.json"):
        manifest = json.loads(Path(__file__).with_name(manifest_name).read_text())
        if manifest["schema"] != 1 or manifest["upstream_commit"] != expected:
            raise SystemExit("Incorrect patch schema or provenance")
        for entry in manifest["files"]:
            path = (root / entry["path"]).resolve()
            if path == root or not path.is_relative_to(root) or path in staged:
                raise SystemExit("Invalid or duplicate patch path")
            data = path.read_bytes()
            if blob_sha(data) != entry["blob"]:
                raise SystemExit(f"Source blob differs: {entry['path']}")
            value = data.decode("utf-8")
            for edit in entry["edits"]:
                if set(edit) == {"before", "after"}:
                    before = edit["before"]
                    if not before or value.count(before) != 1:
                        raise SystemExit(f"Nonunique patch anchor: {entry['path']}")
                    value = value.replace(before, edit["after"], 1)
                elif set(edit) == {"append"}:
                    value += edit["append"]
                else:
                    raise SystemExit("Unsupported edit")
            new = value.encode("utf-8")
            if new == data:
                raise SystemExit(f"Unchanged patch file: {entry['path']}")
            staged[path] = new
    # No writes until every original blob and anchor has been validated.
    if not a.check:
        for path, data in staged.items():
            path.write_bytes(data)
        subprocess.run(["git", "-C", str(root), "diff", "--check"], check=True)
    print(f"{'Validated' if a.check else 'Applied'} {len(staged)} files at {expected}")

if __name__ == "__main__":
    main()
