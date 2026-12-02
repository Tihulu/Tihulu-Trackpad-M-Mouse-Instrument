#!/bin/bash
set -euo pipefail

# Prefer the newest available runtime containing both form factors.
devices=$(xcrun simctl list devices available --json | python3 -c '
import json, sys
runtimes = json.load(sys.stdin)["devices"]
ios = [(key, devices) for key, devices in runtimes.items() if ".iOS-" in key]
for key, devices in sorted(ios, key=lambda pair: tuple(map(int, pair[0].split(".iOS-")[1].split("-"))), reverse=True):
    phone = next((d for d in devices if d["name"].startswith("iPhone")), None)
    tablet = next((d for d in devices if d["name"].startswith("iPad")), None)
    if phone and tablet:
        for device in (phone, tablet):
            print(device["udid"])
            print(key, device["name"], device["udid"], file=sys.stderr)
        break
else:
    sys.exit("No available iOS runtime with both iPhone and iPad simulators")
')
for device in $devices; do
    xcodebuild -project mobile-ios/TihuluAirPreview.xcodeproj -scheme TihuluAirPreview \
        -configuration Debug -destination "id=$device" -parallel-testing-enabled NO \
        ONLY_ACTIVE_ARCH=YES ARCHS="$(uname -m)" \
        -derivedDataPath "$RUNNER_TEMP/tihulu-ios-ui" \
        -resultBundlePath "$RUNNER_TEMP/air-transport-$device.xcresult" test
    attachments="$RUNNER_TEMP/air-transport-attachments-$device"
    xcrun xcresulttool export attachments --path "$RUNNER_TEMP/air-transport-$device.xcresult" --output-path "$attachments"
    python3 - "$attachments" "$RUNNER_TEMP/tihulu-ios-artifact" "$device" <<'PY'
from pathlib import Path
import subprocess
import sys

source, output = map(Path, sys.argv[1:3])
reports = []
for item in source.iterdir():
    if item.is_file() and item.stat().st_size <= 16384:
        data = item.read_bytes()
        if data.startswith(b"Air transport accessibility frames (points)"):
            reports.append(data.decode("utf-8"))
if len(reports) != 1 or reports[0].count("AIR_TRANSPORT ") != 4:
    sys.exit("Expected four native geometry observations from one simulator")
output.mkdir(exist_ok=True)
model = subprocess.check_output(["xcrun", "simctl", "getenv", sys.argv[3], "SIMULATOR_MODEL_IDENTIFIER"], text=True).strip()
# The model and build identify a hosted simulator. Include no simulator UUID.
record = "model=" + model + "\nhead=" + subprocess.check_output(["git", "rev-parse", "HEAD"], text=True) + reports[0]
(output / ("air-transport-" + model + ".txt")).write_text(record + "\n")
print(record)
PY
    xcrun simctl shutdown "$device" || true
done
