## Verified #555 rehearsal Preview · 4 December 2026

Basic and Pro players can open **Play Setup → Advanced Builder → Edit routes** or **Performance diagnostics** within their existing session. The timing report updates when the player chooses Refresh timing. Reset timing and the existing scoped Stop remain separate actions.

| Selection | Exact source and tree | Independently downloaded package |
|---|---|---|
| [#555 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/555) | `9a9a21ec0eafbc2c9c86262f41b0679219e0b276`, tree `7f8bcabbd52b521c37b7b577dc83432c1ecac1e8` | [artifact 15808659876](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267068021/artifacts/15808659876), DMG 10238523 bytes, SHA-256 `d3f03512c87b9a3f4dfd4aee8e5e84eb20646cc571199f4b5876250f933e88f6`, ZIP SHA-256 `c2a466f29a5eb0865555fbd9322e85564bbb592fc3214acd450ab76f36c5c0e4` |
| [#554 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/554) | `2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c`, tree `82206bf031dd0d7587e8836c7857b9682c17a79c` | [artifact 15806233123](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251310/artifacts/15806233123), DMG 10250021 bytes, SHA-256 `de1dd46596c60f927b65642db4b8bf3663952003e9184601c6836e802c3f847b`, ZIP SHA-256 `9f94403f624df77793bd328dfe104b78d5de33e628ec49bdece0e805c117e119` |

Both pinned installers selected the expected run and artifact on replay. The downloaded ZIP sizes, digests and CRC, inner manifests, DMG digests, trailers, checkout and Git trees matched. No physical Mac installation or listening in this cloud run.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/9a9a21ec0eafbc2c9c86262f41b0679219e0b276/install-preview.sh | TIHULU_PREVIEW_REF=9a9a21ec0eafbc2c9c86262f41b0679219e0b276 sh
```

[Fallback installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7400357002). [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267068021) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267067942) passed on #555. Four applicable checks passed, two experimental native mobile jobs skipped. The [downloaded native layout report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47267068021/artifacts/15808254595) matched `sha256:e37b0c1df282cf6705ab3e68558d7b74f5aac57df44f0da0b2e3b5490d384912`. 48/48 window scenarios passed; six Basic and six Pro frames contained Advanced Builder. The runner substituted 958×629 and 1016×666 for the two largest requested frames. The native audit establishes visibility. Chooser actions and manual sampling were checked in source.

[Source regression, editable design and rendered two-note Release All exercise](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/04397563a3145e0113bd0e38fb0c65f98d5a50f6/history/2026-12-04/advanced-builder/session.md). Source checks 0/4 on the parent → 4/4 on the draft. Rendered phone/tablet checks 6/6 with simulated Mac replies. Ledgers 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all unchanged.

Cloud pickup after checking claims: trace the selected Xbox slot from setup into GamepadMappingPanel and verify that the assignment shown belongs to the intended player when two slots are mapped. Physical Mac/Logic owner keeps the existing rehearsal sequence, including actual Helper/fretless freeze, held notes, pedal and wheel/CC1.