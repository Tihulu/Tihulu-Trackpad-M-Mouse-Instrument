# 4 December 2026 · Europe/Berlin

## Verified rehearsal Preview #553

A player in Basic or Pro can open **Play Setup → Pads & Chords → Design custom pads** to expand the existing offline editor, or **Show chord pads** to expose the shared strip above Play Setup. The strip stays visible on repeat selection. The player explicitly arms chord output. Current mappings and the open Builder draft remain in their original views.

| Selection | Exact source | Mac package |
|---|---|---|
| Primary [#553](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/553) | `e4af48176e5c2ccc0ec9a6b41ab16b5603427c18`, tree `2d5e8a3ddd955dc4afdbc963d207e93388da97e2` | [DMG artifact 15801704174](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755622/artifacts/15801704174), 10,218,290 bytes inside the ZIP, DMG SHA-256 `9ac6219b9c38da76cd631d271a965e3140a38b365ca55d49beea71d328ea1e1c`, ZIP SHA-256 `89a326bf82700ba23315969fd6df50e4e14decdabc728248fb916024fef0852e` |
| Fallback [#552](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/552) | `2e6e066f16e4b5dd2a5214e50f414c549e91a2a8`, tree `f92893e3f38b905c2180c8555a1569450cc93aec` | [DMG artifact 15794067095](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828/artifacts/15794067095), 10,214,968 bytes inside the ZIP, DMG SHA-256 `c18ef89338297c2993082c46c85db452a8436cdd294b73f25a0f9ae0a59fb294`, ZIP SHA-256 `fe85f3310d8db3cee57f9b988296b8e672f99254643cbe201dae61620f32a366` |

### Install the primary on Mac

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/e4af48176e5c2ccc0ec9a6b41ab16b5603427c18/install-preview.sh | TIHULU_PREVIEW_REF=e4af48176e5c2ccc0ec9a6b41ab16b5603427c18 sh
```

[Fallback installer and previous pin](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7398508987).

### Evidence and pickup

- [Product run 47251755622](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755622) and [retrieval run 47251755611](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755611) succeeded. Four applicable checks passed. Both experimental native mobile jobs skipped.
- On both exact source revisions the pinned installer's actual selection blocks picked the expected product run and artifact. The independent downloads matched the ZIP digests and sizes, CRC, inner manifests, DMG sizes and SHA-256, image trailer, checkout and Git tree. Local verification stopped before the Darwin mount and installation steps.
- [Downloaded native window evidence](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47251755622/artifacts/15802021726), ZIP SHA-256 `91c113ecf4754ed6a67c949d11ac62573a1762eac78444bee3731e6fe00fce93`. 48/48 window scenarios passed. Pads & Chords and Air & Motion each appeared in 12/12 tested Basic/Pro views. The two larger requested sizes used runner-supported substitute frames. Menu selection was checked in source; the native window audit measured the entry.
- [Source regression and architecture](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/b75c42d11186110474d8eaf86603bb682fa0988c/history/2026-12-04/pads-chords-home/session.md). New wiring 0/4 on the parent → 4/4 on this head. The existing five routes passed. Full browser-harness suite with eight mixed hold/acknowledgement cases 281/281. [Rendered mobile rehearsal](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/7da5c9898ac875b73521b6ea5875cfec29a3ac81/history/2026-12-04/pads-chords-home/rendered.md): six releases across phone portrait and both tablet orientations. Physical Mac/Logic listening, actual Helper/fretless freeze, Touch Bar, Xbox, real depth and latency retain their existing rehearsal boundaries.
- Cloud pickup: continue the partial Devices/My Presets path from the instrument chooser, using the existing device panel and a guarded saved workspace/draft entry. Recheck active claims first. Physical owner: follow the existing pinned rehearsal in order. Audited inventories remain 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX.
