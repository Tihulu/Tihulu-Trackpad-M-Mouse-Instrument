## Verified Builder disconnect Preview · 4 December 2026

#558 has a verified Mac rehearsal package. Source `7d6622adb0a98e1273a9a92a9d195b0477be538e`, tree `36513a537d7e2bba2dffaa978bb524e06061a110`. [Product 47290022386](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386) and [retrieval 47290022094](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022094) passed. 4 applicable checks passed, 2 optional mobile jobs skipped. Linux 1,567/1,567 and macOS 1,672/1,672 including the new peer-release regression. [Downloaded native window audit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386/artifacts/15820110687) 48/48. Physical disconnect and audible release remain open.

Exact installer replay selected [artifact 15818784697](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386/artifacts/15818784697). Downloaded ZIP 10090633 bytes, SHA-256 `84a2ef407bb5b9ee981d239a5f4de7d30659993a55f5fe52a1db0904ebdca8ad`; inner DMG 10246893 bytes, SHA-256 `01e32185024e87e6cd53c3267c6c4421459fdbf0de7d0242117b5ce42cb3243d`. 3 manifest members, CRC, provenance, both Git trees and koly trailer checked. [Independently rechecked #557 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7403758154).

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/7d6622adb0a98e1273a9a92a9d195b0477be538e/install-preview.sh | TIHULU_PREVIEW_REF=7d6622adb0a98e1273a9a92a9d195b0477be538e sh
```

#559 includes this change and its mobile jobs are running. Keep the existing physical rehearsal assignment and delivery pins.

[Coordination receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405035149). [Source and three review perspectives](session.md). A synthetic native window test does not unplug a pad. No listening or physical acceptance was recorded. Ledgers 17/44, 0/12 and 0/53, all 0 pp change.
