# Verified #565 rehearsal Preview · 4 December 2026, Europe/Berlin

The pending iPhone/iPad simulator check completed successfully. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420267) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420332) passed all six checks on `979e89879560e7bb4413a3e707cc943998b02b95`. Parent #564 `d961086a3077893239e55bf2961c8e14f756be0e`. The [previous checkpoint](ci-checkpoint.md) retains the earlier pending status and native test evidence. The failed Touch Bar / gamepad fallback regression passed on Linux and macOS. Physical input, sound and latency remain with the existing rehearsal owner.

| Download | Checked source and built tree | SHA-256 |
|---|---|---|
| [#565 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420267/artifacts/15830489559) | 979e89879560e7bb4413a3e707cc943998b02b95 / d3cdd2c97737c5f8dbbf15d31c25c55b98ff8cb3 | ZIP `2f25971326c188e8227a0562753e5f9ad623c398f7648828049ee0c286db25b4` · DMG 10249625 bytes `740b1fa68d40674cefd747e5e4bcf6e6af097365326bba7edf133a2f00ffa4a5` |
| [#563 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47311573132/artifacts/15829677860) | cccbbb98a382c5dfb8408a1dbea66b87c24ec3f8 / 07de3c87f19560f1005960621e97188bf59015d7 | ZIP `ea141875313e2b78b674ab3e5816a16e42a15a934f6c45b09395176d79c96c02` · DMG 10251034 bytes `5dc02873464d2baf146c9993d78d519ba396faad50b6576bddbe677d3472a525` |

Both downloads passed their own pinned installer's successful-run and artifact selectors, ZIP digest and byte count, archive integrity, inner checksums, source/run metadata and DMG trailer. Both source and checkout Git trees matched the manifest.

**One-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/979e89879560e7bb4413a3e707cc943998b02b95/install-preview.sh | TIHULU_PREVIEW_REF=979e89879560e7bb4413a3e707cc943998b02b95 sh
```

Delivery is a draft Preview. Acceptance 17/44 overall, 0/12 physical/DAW/first-sound and 0/53 independent UX, all 0 percentage points of change. No new physical request.
