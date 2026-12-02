#!/usr/bin/env bash
set -euo pipefail

image="system-images;android-35;google_apis;x86_64"
sdkmanager "emulator" "$image"
export ANDROID_AVD_HOME="$RUNNER_TEMP/air-avds"
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --force --name air-geometry --package "$image"
# A hosted runner needs only enough device storage for the two test APKs.
sed -i '/^disk.dataPartition.size=/d' "$ANDROID_AVD_HOME/air-geometry.avd/config.ini"
echo 'disk.dataPartition.size=2048M' >>"$ANDROID_AVD_HOME/air-geometry.avd/config.ini"
df -h "$HOME/.android" "$ANDROID_HOME"
adb start-server
sudo setfacl -m "u:$(id -un):rw" /dev/kvm
"$ANDROID_HOME/emulator/emulator" -avd air-geometry -no-window -no-snapshot -no-boot-anim \
    -port 5554 -memory 2048 -cores 2 -noaudio -gpu software -camera-back none -camera-front none >"$RUNNER_TEMP/air-emulator.log" 2>&1 &
emulator_pid=$!
trap 'rc=$?; if [[ $rc != 0 ]]; then tail -100 "$RUNNER_TEMP/air-emulator.log"; fi; kill "$emulator_pid" 2>/dev/null || true' EXIT
export ANDROID_SERIAL=emulator-5554
for attempt in {1..120}; do
    kill -0 "$emulator_pid" || exit 1
    if adb devices | grep -q '^emulator-5554[[:space:]]device'; then break; fi
    sleep 2
done
timeout 15 adb wait-for-device
for attempt in {1..120}; do
    if [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]; then break; fi
    sleep 2
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell wm dismiss-keyguard
adb install -r preview/build/outputs/apk/debug/preview-debug.apk
adb install -r -t preview/build/outputs/apk/androidTest/debug/preview-debug-androidTest.apk
report="$RUNNER_TEMP/android-air-geometry.txt"
printf 'head=%s\ntree=%s\napi=%s\n' "$(git rev-parse HEAD)" "$(git rev-parse HEAD^{tree})" "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" >"$report"
# One API 35 emulator, two logical viewport sizes at 2 physical pixels per dp.
adb shell wm density 320
for size in phone tablet; do
    if [[ "$size" == phone ]]; then adb shell wm size 720x1600; else adb shell wm size 1600x2400; fi
    for scale in 1.0 2.0; do
        adb shell settings put system font_scale "$scale"
        for orientation in portrait landscape; do
            if [[ "$orientation" == portrait ]]; then rotation=0; else rotation=1; fi
            adb shell am force-stop com.tihulu.mobile.preview
            adb shell wm user-rotation lock "$rotation"
            # The rotation lock returns before ActivityManager publishes its configuration.
            # Start instrumentation only after the requested orientation is visible to new activities.
            if [[ "$orientation" == portrait ]]; then qualifier=port; else qualifier=land; fi
            for attempt in {1..80}; do
                config=$(adb shell am get-config | tr -d '\r')
                if grep -Eq "^config: .*-${qualifier}(-|$)" <<<"$config"; then break; fi
                sleep 0.25
            done
            if ! grep -Eq "^config: .*-${qualifier}(-|$)" <<<"$config"; then
                echo "Timed out waiting for $size $orientation font=$scale: $config" >&2
                exit 1
            fi
            output=$(timeout 100 adb shell am instrument -w -e size "$size" -e scale "$scale" \
                -e orientation "$orientation" com.tihulu.mobile.preview.test/com.tihulu.mobile.preview.TransportGeometryAudit)
            echo "$output"
            grep -q '^INSTRUMENTATION_CODE: -1' <<<"$output"
            grep '^INSTRUMENTATION_RESULT: geometry=' <<<"$output" >>"$report"
        done
    done
done
test "$(grep -c '^INSTRUMENTATION_RESULT: geometry=' "$report")" -eq 8
