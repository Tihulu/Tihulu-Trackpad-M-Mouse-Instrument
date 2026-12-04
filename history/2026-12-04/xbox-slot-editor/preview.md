## Verified #556 rehearsal Preview · 4 December 2026

Xbox role setup and the assignment editor share the selected player. With multiple mapped slots, Customize assignments lets the musician select a player before inspecting or changing the control. The separate group draft keeps an independent selection. Applying a mapping, saving and starting a session are still explicit.

| Selection | Exact source and tree | Independently downloaded package |
|---|---|---|
| [#556 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/556) | `7cf2de13f2e4d496f0f7115431ef9bf75395640a`, tree `51a67455b4a7c86db0a7f65ceb8412e65b4aef54` | [artifact 15813052119](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149171/artifacts/15813052119), DMG 10241714 bytes, SHA-256 `1ef15bc42f8bc828ebea114a0292cd8f15284e375e388ecaf63f522e31d7ab0c`, ZIP SHA-256 `6b7998df970c92d0a4b15a13968f1b0c6120f8541cb06844932795f45fdd385e` |
| [#555 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/555) | `9a9a21ec0eafbc2c9c86262f41b0679219e0b276`, tree `7f8bcabbd52b521c37b7b577dc83432c1ecac1e8` | [artifact 15808659876](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267068021/artifacts/15808659876), DMG 10238523 bytes, SHA-256 `d3f03512c87b9a3f4dfd4aee8e5e84eb20646cc571199f4b5876250f933e88f6`, ZIP SHA-256 `c2a466f29a5eb0865555fbd9322e85564bbb592fc3214acd450ab76f36c5c0e4` |

Both pinned installers selected the expected run and artifact on replay. The downloaded ZIP sizes, digests and CRC, inner manifests, DMG digests, trailers, checkout and Git trees matched. No physical Mac installation or listening in this cloud run.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/7cf2de13f2e4d496f0f7115431ef9bf75395640a/install-preview.sh | TIHULU_PREVIEW_REF=7cf2de13f2e4d496f0f7115431ef9bf75395640a sh
```

[Fallback installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7401505766). [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149171) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149162) passed on #556. Four applicable checks passed, two experimental native mobile jobs skipped. [Shared core run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149171/job/144843709489) explicitly logged the new two-player edit regression passing: A on player 4 changed to G4/channel 4, while A on player 2 stayed C5/channel 2. Swift Testing reported 1,565 passes in 26 suites. The [downloaded general window report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47274149171/artifacts/15813465189) matched `sha256:7c4981375a94def6fc33aef4a344afc1397cf2408f06f65670456021b71ba5af` and recorded 48/48 window scenarios passing. That report does not exercise two physical Xbox devices.

[Source regression, editable design and rendered two-note re-arm exercise](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c3a6d18a31866e70dcc2d46b9a1b1014900a17f2/history/2026-12-04/xbox-slot-editor/session.md). Source checks 0/4 on the parent → 4/4 on the draft. Rendered phone/tablet checks 6/6 with simulated Mac replies. Ledgers 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all unchanged.

Cloud pickup after rechecking claims: exercise copy versus replace between two mapped Xbox players, including cancelling a pending replacement after a draft edit. Keep the existing Mac/Logic rehearsal sequence, including actual Xbox pairing/feel, Helper/fretless freeze, held notes, pedal and wheel/CC1.