# Portable timing and device handoff

The cloud runner measured the release-mode Swift 6.2.1 Linux tracker and sparse-key projection from `823a04bb935327ba867b5dc3fb9159db3761a67b`. Each workload warmed up once, then ran 21 batches of 32,768 iterations. The simulated sensor timestamps advance by 20 ms per observation and arrive 4 ms later. The loop ran at CPU speed. Elapsed monotonic time includes synthetic point creation and the output counter.

| Workload | Median batch mean, ns/iteration | 95th percentile of batch means, ns/iteration | Active projections per batch |
| --- | ---: | ---: | ---: |
| Idle tracker expiry poll | 7.6 | 8.6 | 0 |
| Moving palm inside the volume | 35.0 | 50.6 | 32,767 |
| One missing palm every 16 observations | 31.1 | 38.5 | 28,672 |

These measurements describe CPU work inside this loop. They exclude camera acquisition, ARKit/Vision, networking, scheduling, rendering, MIDI transport and audio. There is no comparable earlier run for this exact workload. Real phone heat, frame pacing, energy and gesture-to-sound latency are still unmeasured.

```sh
swift build --package-path studio -c release --target NoSpeakerCore
build_dir=$(swift build --package-path studio -c release --show-bin-path)
swiftc -O -I "$build_dir/Modules" "$record/profile-tracker.swift" "$build_dir"/NoSpeakerCore.build/*.o -o /tmp/xyz-profile
/tmp/xyz-profile
```

## During the pinned rear-device rehearsal

Use the locally signed iOS companion built from the same commit as the Mac Preview. Record model, OS, source revision, role, measured near/far and the receiver name. Keep the invitation and camera frames private.

1. With Hybrid selected and a valid control axis, set Near to 0.80 m and Far to 0.85 m. Confirm that Connect is disabled and the fields remain editable. Change Far to 0.95 m and connect using the previously entered invitation. Record what the performer sees in portrait and whether the repair instruction can be read with their accessibility size.
2. Hold a tablet note on its assigned group. With the phone, acquire the rear palm, leave the calibrated volume, return, then interrupt the camera view. Record sensor observation, receiver note-off and controller release timings separately, and whether the tablet note sustains until its own lift. A recorded command on a virtual sink cannot establish those physical timings.
3. For the listening result, name the destination patch and distinguish the note-off from its audible release tail. For profiling, record the run duration and thermal state with the same sensor and display active. Keep physical evidence in the existing #172 rehearsal thread.
