#!/usr/bin/env python3
"""Verify private JUCE tables and the public VST3 factory in the built Mac pair."""
from pathlib import Path
import shlex
import subprocess
import sys

build = Path(sys.argv[1]).resolve()
commands = subprocess.check_output(["ninja", "-C", str(build), "-t", "commands"], text=True)
core = [line for line in commands.splitlines()
        if "TihuluScalePiano.dir" in line and "-c" in shlex.split(line)
        and any(arg.endswith("/juce_core.mm") for arg in shlex.split(line))]
if not core:
    raise SystemExit("The Scale Objective-C++ compiler command is missing")
for line in core:
    print("SCALE OBJCXX COMMAND", line, flush=True)
    if "-fvisibility=hidden" not in line or "-fvisibility-inlines-hidden" not in line:
        raise SystemExit("Scale Objective-C++ does not hide private JUCE symbols")

binaries = [
    build / "tests/TihuluPluginHostCheck_artefacts/Release/TihuluPluginHostCheck",
    build / "TihuluScalePiano_artefacts/Release/VST3/Tihulu Scale Piano.vst3/Contents/MacOS/Tihulu Scale Piano",
]
def exported(line):
    return "external" in line and "non-external" not in line and "private external" not in line

for binary in binaries:
    print("SYMBOL OWNER", binary, flush=True)
    raw = subprocess.check_output(["nm", "-m", str(binary)], text=True)
    symbols = subprocess.check_output(["c++filt"], input=raw, text=True)
    for line in symbols.splitlines():
        if any(name in line for name in ("emptyString", "attributesVoid", "defaultToString")):
            print(line, flush=True)
            if "attributesVoid" in line and exported(line):
                raise SystemExit("A private JUCE var table is externally coalescible")
    if binary == binaries[-1]:
        factory = [line for line in raw.splitlines() if line.rstrip().endswith("_GetPluginFactory")]
        if not any(exported(line) for line in factory):
            raise SystemExit("The public VST3 factory is not exported")
        print("VST3 FACTORY", "\n".join(factory), flush=True)
