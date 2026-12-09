#!/usr/bin/env python3
"""Collect a native backtrace after a failed CTest run, without changing its result."""
import json
from pathlib import Path
import subprocess
import sys

build = Path(sys.argv[1]).resolve()
failed = build / "Testing/Temporary/LastTestsFailed.log"
if not failed.exists():
    raise SystemExit("CTest did not record a failed native test")
names = {line.partition(":")[2].strip() for line in failed.read_text().splitlines()}
listing = json.loads(subprocess.check_output(
    ["ctest", "--test-dir", str(build), "-C", "Release", "--show-only=json-v1"], text=True))
output = build / "Testing/Temporary/native-backtrace.log"
with output.open("w") as log:
    for test in listing["tests"]:
        if test["name"] not in names or not test.get("command"):
            continue
        log.write("\nFAILED TEST " + test["name"] + "\n")
        log.flush()
        try:
            # Batch mode skips ordinary -o commands when the inferior crashes.
            # Stop before malloc's abort where possible, and use -k for any
            # other crash so the caller frames and loaded images are retained.
            subprocess.run(["lldb", "--batch", "-o", "breakpoint set --name malloc_error_break",
                            "-o", "run", "-o", "thread backtrace all", "-o", "image list", "-o", "register read",
                            "-k", "thread backtrace all", "-k", "image list", "-k", "register read",
                            "--", *test["command"]],
                           cwd=build, stdout=log, stderr=subprocess.STDOUT, timeout=180, check=False)
        except subprocess.TimeoutExpired:
            log.write("Native diagnostic exceeded its 180 second deadline.\n")
print(output.read_text())
