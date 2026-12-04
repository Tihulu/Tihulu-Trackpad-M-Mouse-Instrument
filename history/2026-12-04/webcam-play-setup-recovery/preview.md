# Verified Webcam Music Play Setup Preview · 4 December 2026, Europe/Berlin

The primary Webcam Music action opens the local player. The menu takes two players to the existing Duo template and explains shared channels and named inputs. This build also distinguishes how to recover from an ended or muted camera while playing locally or in a Jam. [Source findings, design review and editable chooser](session.md).

| Download | Checked source and built tree | SHA-256 |
|---|---|---|
| [#570 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15842275720) | 887103fad0a40c259384f8a416e42ee32e4b4f57 / 8d486c1635086eca00e23b459f7da94c3b3151bf | ZIP `e47b0e7968198fd5bea4e8763a3eeb8f8bf31b77951f6db17f407b598bf9664e` · DMG 10281836 bytes `54ab0cae54cd134ade7674bdce27834ea5ed4d305b06a75406b8e2a68969d72f` |
| [#569 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47330192145/artifacts/15838809674) | f1a89a95d6399963404dd89bf9baa0aca4883e5e / 9cf15eabd0263d834eb208e8c6c8e40f9e6a0780 | ZIP `dbb3ff4a179a3034fbcb3c5dbdd5026d55c91703fa6a44f1a37807af8ef21275` · DMG 10277922 bytes `cd6f52bd2398e5c64a4e8db986119c69afaef42e98c156b0136f31d8f784b016` |

Both downloads passed their own pinned installer's successful-run and artifact selectors, ZIP digest and length, inner checksums, source/run metadata, source and built tree comparison, archive integrity and DMG trailer inspection. Primary source `887103fad0a40c259384f8a416e42ee32e4b4f57` has parent `facbfa08f68922b464b2e3bb3b70a44f049e262a`, stacked on #569 `f1a89a95d6399963404dd89bf9baa0aca4883e5e`.

**One-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/887103fad0a40c259384f8a416e42ee32e4b4f57/install-preview.sh | TIHULU_PREVIEW_REF=887103fad0a40c259384f8a416e42ee32e4b4f57 sh
```

[Product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211) and [retrieval workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818213) passed all six checks. Linux 1,576/1,576 and macOS 1,681/1,681 Swift tests. The two new ended/muted camera regressions passed in hosted and local browser runs. 292 browser lifecycle + 4 Chromium layout tests = 296/296. Native MIDI, 48/48 window scenarios, iPhone/iPad simulator and Android checks passed. The optional native mobile checks ran on this head. Local layouts verified controls on desktop, phone and tablet. Browser frames and camera track events were simulated.

**Additional digital rehearsal.** The exact-source [audio replay](../webcam-music/render-audio.py) observed RMS 0.02351 with two zones, 0.03835 with one and zero after both released. A 48 kHz offline render measured 439.99 Hz centered and 493.87 Hz at full upward bend. Each of four tone/bend trials ended at zero RMS. These are digital samples from generated camera input, not an acoustic listening test.

[Three-note keyboard and camera Helper replay](chord-rehearsal.cjs) passed. Append this file to a temporary copy of studio/scripts/test-remote-browser.cjs in the same scripts directory and run Node with --test --test-name-pattern='rehearsal:'. It uses the two real client code paths with mock MIDI I/O. Three keyboard notes on channel 2 received CC1, a two-zone camera Helper supplied bend and sustain to the same simulated instrument, and all three notes remained held after key-up. On camera loss the Helper sent centered bend and CC64 off to the original port. The receiving synth released all three voices and the independent Jam client kept its note mask. This supplements the receiver-level named-port fixtures. It does not measure simultaneous hardware, real hand tracking, Logic listening, measured depth or latency.

| Supporting download | Verified checksum |
|---|---|
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15843550024) | TihuluAirPreview-unsigned.zip `d016d6258e01182d98cf8a6c5cc82ac635b7e232c46ad821cb77a7d3679486e0` |
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15842185278) | paired-debug.apk `16aeea3da4cb295e0cb8fc95475b71ad540836fcbfacec4089c96d72763a1d33` |
| [TIHULU-Android-native-transport-geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15841522654) | ZIP `sha256:b99fcff1a3ae196aaccf2f24a112ccf43f8c3c0a5e96994023ba14cb4b2fc561` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15841422748) | preview-debug.apk `a4189f6ac8560ee902a3f8bfa6c5acc91607a8a4135cefc029263826214c32bb` |
| [TIHULU-native-window-layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211/artifacts/15840802776) | ZIP `sha256:44c5a34afdb32efa89e15fc5497a08afa460330feedaa98783269ce3812b6dd6` |

**Handoff.** Cloud owner: inspect the next unfinished Play Setup first-sound step, especially MIDI output readiness after loading the Duo template. `prepareNativeInput` in `InstrumentBuilderView.swift` switches both outputs off and navigates to `builder-remote-pairing`. Inspect what the player sees after pairing before changing this deliberate monitor-only default. The existing physical owner retains the already requested two-player camera and USB keyboard rehearsal, spatial tracking, Logic, latency and acoustic checks. Use the existing #172 assignment. Overall 17/44 (38.64% complete, 61.36% remaining), physical/DAW/first sound 0/12 (0% complete, 100% remaining), independent UX 0/53 (0% complete, 100% remaining). All three changes 0 percentage points.
