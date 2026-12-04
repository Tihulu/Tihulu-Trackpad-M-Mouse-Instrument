## Verified #554 Preview · 4 December 2026

Play Setup → Devices & Presets now opens the current device connection, saved instrument controls or the expanded instrument templates. Browsing preserves the draft. Revert retains the existing replacement confirmation. No physical test was performed during this cloud run.

| Build | Source and tree | Verified downloaded DMG |
|---|---|---|
| [#554](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/554) | `2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c`, tree `82206bf031dd0d7587e8836c7857b9682c17a79c` | [15806233123](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251310/artifacts/15806233123), 10250021 bytes, SHA-256 `de1dd46596c60f927b65642db4b8bf3663952003e9184601c6836e802c3f847b`, ZIP SHA-256 `9f94403f624df77793bd328dfe104b78d5de33e628ec49bdece0e805c117e119` |
| Fallback [#553](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/553) | `e4af48176e5c2ccc0ec9a6b41ab16b5603427c18`, tree `2d5e8a3ddd955dc4afdbc963d207e93388da97e2` | [15801704174](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755622/artifacts/15801704174), 10218290 bytes, SHA-256 `9ac6219b9c38da76cd631d271a965e3140a38b365ca55d49beea71d328ea1e1c`, ZIP SHA-256 `89a326bf82700ba23315969fd6df50e4e14decdabc728248fb916024fef0852e` |

Both pinned installers selected their expected product run and artifact on replay. Both downloaded ZIPs matched size and digest, passed CRC, and contained matching DMG manifests, image trailers, checkout SHAs and source trees. macOS installation and listening remain physical steps.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c/install-preview.sh | TIHULU_PREVIEW_REF=2b3eddbe79f001fa6b12c7e8395fb9f8e2a9cc5c sh
```

[Previous installer and fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7399248576).

[#554 product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251310) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251371) passed on the exact head. Four applicable checks succeeded; the two experimental mobile jobs skipped. The [downloaded native geometry receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47259251310/artifacts/15806660222) matched `sha256:69dee1a8fd08bc60f80fa0fdc554fe08302cd206c129c41395f704f0fa0a088d`. 48/48 window scenarios passed; the menu was visible in 6 Basic and 6 Pro cases. The runner substituted 958×629 and 1016×666 for the two largest requested frames. The hosted audit measures visibility; menu routing and replacement guards were checked in source.

[Source regression, independent rendered two-finger piano rehearsal and editable design archive](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/0747095fdb43dbc41da000c44ddb563bae87baba/history/2026-12-04/devices-presets/session.md). Local routing 0/4 on the parent → 4/4 on the draft. Mobile 6/6 in rendered Chromium with simulated Mac replies. No change in ledgers: 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX.

Cloud pickup: inspect an Advanced Builder shortcut to the existing route editor and diagnostics while keeping the active session reachable. Recheck live claims. Mac/Logic owner retains the existing pinned rehearsal order, including actual Helper/fretless freeze, audible notes, wheel/CC1, pedal and releases.