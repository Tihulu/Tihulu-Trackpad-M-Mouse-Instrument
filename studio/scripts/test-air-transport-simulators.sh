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
        -derivedDataPath "$RUNNER_TEMP/tihulu-ios-ui" \
        -resultBundlePath "$RUNNER_TEMP/air-transport-$device.xcresult" test
    xcrun simctl shutdown "$device" || true
done
