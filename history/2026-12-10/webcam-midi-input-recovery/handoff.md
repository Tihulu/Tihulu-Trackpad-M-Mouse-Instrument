# Exact-head CI pickup · 10 December 2026

Source [#631](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/631) `f412acc1249aa5be70fda8536cbfe869976c6980`, parent `22de8798605fe19d4a2374af60226280183e85c0`. Both modified files matched the locally exercised content on readback. The 349/349 local browser tests include the five highlighted paths. Replaying the [three-note keyboard and two-zone Helper fixture](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/cf85214519e2bc5cf4a1bedebca07beee94c2286/history/2026-12-04/webcam-play-setup-recovery/chord-rehearsal.cjs) on that source passed 1/1. This was simulated MIDI I/O and camera input.

[Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769269) succeeded. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339) and [plug-ins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769778) were still pending at this checkpoint.

| Job | State or current step |
|---|---|
| [Android mobile sensor compile and unit tests (experimental)](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339/job/149007738598) | Compile library and run local tests |
| [macOS build](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339/job/149007738944) | queued |
| [Shared core tests](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339/job/149007738964) | Remote browser lifecycle tests |
| [iOS mobile sensor compile (experimental)](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339/job/149007738981) | queued |
| [Build and play Pocket and Gamepad VST3 · Windows x64](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769778/job/149007739997) | in_progress |
| [Build and play · ubuntu-24.04](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769778/job/149007740262) | in_progress |
| [Build and play · macos-latest](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769778/job/149007740666) | queued |

Cloud owner: resume from these run IDs, inspect failed steps, and verify the completed product run against the exact installer selectors before promoting a Preview. Download the artifact and check ZIP digest, extracted DMG digest, run and source checkout, and both Git trees. Until then use the independently rechecked #573 package. Its pinned installer selected run 47393660646 and artifact 15872713213 from live GitHub data. Keep existing physical assignments. No new hardware receipt or acceptance count.
