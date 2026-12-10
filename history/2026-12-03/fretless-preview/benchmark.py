"""Compare optimized production string geometry from two git commits using the current Swift compiler."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile


def measure(repo, revision, folder):
    prefix = f"{revision}:studio/Sources/NoSpeakerCore/"

    def source(name):
        return subprocess.check_output(["git", "-C", repo, "show", prefix + name], text=True)

    folder.mkdir()
    marker = "public enum StringTuning:"
    geometry = source("SurfaceMusicRouting.swift").split(marker, 1)[1]
    (folder / "Mapping.swift").write_text("import Foundation\n" + marker + geometry)
    dependencies = ["LocalStringBend.swift", "LocalStringResponse.swift"]
    if subprocess.run(["git", "-C", repo, "cat-file", "-e", prefix + "MIDIPitchBend.swift"],
                      stderr=subprocess.DEVNULL).returncode == 0:
        dependencies.append("MIDIPitchBend.swift")
    for filename in dependencies:
        (folder / filename).write_text(source(filename))
    shutil.copyfile(Path(__file__).with_name("benchmark.swift"), folder / "main.swift")
    subprocess.run(["swiftc", "-O", "-whole-module-optimization", "Mapping.swift", *dependencies,
                    "main.swift", "-o", "measure"], cwd=folder, check=True)
    result = json.loads(subprocess.check_output(["./measure", "trace.txt"], cwd=folder))
    trace = (folder / "trace.txt").read_bytes()
    print(json.dumps({"revision": revision, **result, "trace_sha256": hashlib.sha256(trace).hexdigest()}))
    return trace


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("before")
    parser.add_argument("after")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        before = measure(args.repo.resolve(), args.before, Path(temp) / "before")
        after = measure(args.repo.resolve(), args.after, Path(temp) / "after")
        assert len(before.splitlines()) == 32768 and before == after
        print("32768/32768 string, pitch, anchor, range and bend records matched byte for byte.")
