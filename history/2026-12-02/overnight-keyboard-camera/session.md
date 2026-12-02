# Overnight keyboard and camera rehearsal

On 2 December 2026 in Berlin the owner requested a separate playable Mac Preview for 03:00 on 3 December and continued development through the 20:00 work target and beyond. The hourly task continues until the agreed project criteria close. This record covers the keyboard and camera work claimed in the evening. [Work claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7357585469)

Draft [#506](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/506) builds on #505 at `460b5a499d35c4ff6d6ef05be88c17d53d6996da`. The candidate is `1a46196112aa71b3b734e36dcd2f3035fc5640d1`, tree `74c1dcee6e408341b440bac1a6fc0b6b5dcc79ae`. The current round began with 17/44 formal criteria accepted (38.6%), 27/44 open (61.4%), and no new physical observation. The separate physical/DAW/first-sound inventory remains 0/12. Independent UX closures remain 0/53.

## What changed for a player

| Route | Playing behavior |
|---|---|
| Standard keyboard | An explicit first pedal-up clears a receiving track that was already sustaining. A duplicate is quiet. A Helper holding sustain keeps its pedal. Output uses the selected keyboard channel. |
| Native MPE + Helpers | An explicit wheel center, modulation off, foot control off and filter control zero now reach master channel 1 on their first input. An occupied Helper retains ownership. Per-note tuning uses member channels. Pedal ownership stays local. |
| World Logic | Select Tihulu World Keyboard Logic Out on the instrument track, receive all channels and use the bundled Scripter before the instrument. Physical CC64, pitch wheel and supported CCs are independent of member tuning. |
| Keyboard screen | The running session identifies the DAW input and channel. A player on the legacy route sees which receiver options enable the wheel and Helpers. |
| Camera Helper on a browser remote | Luminance and differences reuse two small buffers during each capture. The displayed value changes when the player's control changes. |

For a first-time user the named DAW input and legacy receiver explanation are visible in the running session. The musician review exercised held notes, competing pedals, rejoin and input ownership. The UI review used the shipped browser markup in Chrome at 320×568, 390×844, 667×375, 768×1024, 1024×768 and 390×844. Release remained reachable at all six sizes; the bar measured 101 pixels on the narrow phones and 53 on the wider screens.

## How to reproduce

From the candidate checkout with Swift 6.2.1 or a compatible toolchain, Node and Chrome available, run the following. The standalone camera replay takes the path to the product checkout. It needs the candidate and its parent in the Git object store.

```sh
studio/scripts/verify.sh
node --test studio/scripts/test-remote-browser.cjs studio/scripts/test-remote-layout.cjs
swift test --package-path studio --filter 'worldPerformanceFirstPhysicalNeutrals|standardFirstPedalUp'
node /path/to/this/archive/replay-camera.cjs .
```

| Evidence | Observation on #506 |
|---|---|
| Swift keyboard regressions | Both did fail on #505. Four first neutral controls were lost on each of 16 Native MPE input channels. Standard MIDI lost its initial pedal release. All five focused Swift tests passed after the repair, including ownership and scoped cleanup. |
| Full portable verification | 1,531/1,531 Swift tests passed. The external engine consumer, CLI checks, source boundary, entrypoint modes and eight Logic script replay groups passed. |
| Browser checks | 168/168 passed with Chrome for Testing. The stationary label regression failed on the parent. After the first baseline frame the old code made 63 label writes for 63 identical frames. The new code makes one and continues to show attack and release. |
| Camera replay | 512 input frames across two sessions, with illumination compensation off and on. Measured 1,022 allocations of 192-entry analysis arrays on the parent and four on the candidate. All 196 outgoing pedal frames, including releases, matched byte for byte after serialization (SHA-256 `7cefad73b2b941ef853bb3fa28a9ab1301d671d4a7274c28d86517823aca3724`). This counter excludes canvas readback, other allocations and device latency. |
| Touch Bar, Xbox, camera and Jam | Eight selected portable tests passed. They covered rapid Touch Bar piano and sustain, distinct Xbox assignments and effect ownership, pinch/loss and all four simulated quartet disconnects and rejoins. |
| Retrieval | Local lexical benchmarks found the expected files for all 10 engine/app/docs queries. No embedding model was selected for this run. |

The local environment initially had a Chromium launcher without its browser binary. The same layout test subsequently passed using the real Chrome executable. The portable suite was rerun on the published commit. The [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46963505888) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46963505732) record the hosted results.

## Preview and musician acceptance

At the start of this checkpoint the verified installer was [#501](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7355467191). This session independently downloaded its 9,816,318-byte ZIP and checked archive CRCs, source and checkout, Git tree, workflow and the 9,950,917-byte DMG. The inner SHA-256 is `5c397c7357a7e6fb32415b34364599652faf350145ff94b5a570af2b4f1c7b81`.

The local keyboard sink and browser camera fixture cannot establish an audible pitch or measure USB, camera-to-sound, LiDAR or end-to-end delay. The physical rehearsal pairs a held chord with the wheel, CC1, Helper bend and both pedal owners, then checks the release tail in Logic. A second player can use the existing Xbox drums and the mobile presets for the independent-device rehearsal. Direct Touch Bar attachment to the active World keyboard remains an integration item. The Mac webcam Air Theremin and supported native rear-depth XYZ paths have separate sensor checks.
