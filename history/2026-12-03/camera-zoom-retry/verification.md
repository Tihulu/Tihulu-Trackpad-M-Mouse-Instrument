# Camera Helper Preview package receipt

3 December 2026. Candidate [#532](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/532) and fallback [#531](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/531) each passed 4/4 required jobs. Both experimental mobile jobs skipped on each. #531 recovered on exact-head attempt 2 after its first Mac job was cancelled and the dependent gate failed. The previously pending package pickup is complete.

| | Candidate #532 | Fallback #531 |
| --- | --- | --- |
| Source SHA | `5808e0c62fb32d082eae1268b3a93511c980c1c4` | `f234bb368970cd3d9b2a64253b9c6798b2dfcc34` |
| Tree | `31858bde8bbeab6a2ac9a0b750466c78d1560cc3` | `d10e8572a43bfbebbbcf378e6b9d75169533bd1b` |
| Product | [47086806298](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806298) | [47080296057, attempt 2](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080296057/attempts/2) |
| Retrieval | [47086806337](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806337) | [47080295738](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080295738) |
| Mac artifact | [15709473929](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806298/artifacts/15709473929) | [15709297493](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080296057/artifacts/15709297493) |
| Outer ZIP bytes | 10038267 | 10037860 |
| Outer SHA-256 | `63dd1df2e9d58fffc48668eb03104c519e30e38a118183e17fc147c9d2890cff` | `45d274b8a1122c7f6214c9f1874b4af18e5ea8ca6df0af9b2d3ee0dd4934d632` |
| Inner DMG bytes | 10179278 | 10179206 |
| Inner SHA-256 | `7f5ddee998c988748b6cd90682a911b5ab11f1b71ac56c6a2bd8219733748f04` | `3bf74c6bfcd857ca85744c9b0bb40cffcea9c8ea330c0184f47e3114304d8613` |

Each exact installer selected its successful product run and unique Mac artifact from live GitHub metadata. Both downloaded ZIPs passed size, digest and member verification, and both inner DMGs matched the published checksum, run, exact checkout and Git tree. Both images contained the expected disk-image trailer. This check ends before actual Mac installation. Native #532 CI passed 1,661 Swift Testing cases and 162 XCTest cases and reported 48 window scenarios with zero failures.

Candidate Mac installer (authenticated GitHub CLI and Python 3):

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/5808e0c62fb32d082eae1268b3a93511c980c1c4/install-preview.sh | TIHULU_PREVIEW_REF=5808e0c62fb32d082eae1268b3a93511c980c1c4 sh
```

Fallback:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/f234bb368970cd3d9b2a64253b9c6798b2dfcc34/install-preview.sh | TIHULU_PREVIEW_REF=f234bb368970cd3d9b2a64253b9c6798b2dfcc34 sh
```

[Scoped camera recovery tests and remaining hardware boundaries](session.md). Earlier overnight rehearsals and delivery pins remain recorded in [the original handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334).
