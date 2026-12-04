# Region-isolated camera Helper Preview verification

3 December 2026. All four required exact-head jobs passed for #533. Both experimental mobile jobs skipped. The camera Helper is served by the Mac package. The browser test host and video scene were simulated. See [the source and three-perspective review](session.md).

| | Candidate #533 | Fallback #532 |
| --- | --- | --- |
| Source SHA | `c230c88abc9ac45652885ed8838a56b036d27048` | `5808e0c62fb32d082eae1268b3a93511c980c1c4` |
| Tree | `8035bf668919e2a7aaebbd10697097fcb969806f` | `31858bde8bbeab6a2ac9a0b750466c78d1560cc3` |
| Product | [47096536570](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536570) | [47086806298](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806298) |
| Retrieval | [47096536666](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536666) | [47086806337](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806337) |
| Mac artifact | [15714022294](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536570/artifacts/15714022294) | [15709473929](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806298/artifacts/15709473929) |
| Outer ZIP bytes | 10038826 | 10038267 |
| Outer SHA-256 | `40b9d73f26d397446df41c8e98829824842675eb8cd2e6419d438a3851a8ab73` | `63dd1df2e9d58fffc48668eb03104c519e30e38a118183e17fc147c9d2890cff` |
| Inner DMG bytes | 10179210 | 10179278 |
| Inner SHA-256 | `5957e7325da23d37943f6c6a50ad3193cc442eb1f72f0a11a851c2418c0ebae0` | `7f5ddee998c988748b6cd90682a911b5ab11f1b71ac56c6a2bd8219733748f04` |

Each exact installer selected its successful product run and Mac artifact from live GitHub metadata. Both downloaded ZIPs passed size, digest and member verification, and both inner DMGs matched the expected checksum, run, checkout and Git tree. Both images contained the expected disk-image trailer. Installation on the owner's Mac and actual hardware rehearsal remain separate.

Candidate Mac installer (authenticated GitHub CLI and Python 3):

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/c230c88abc9ac45652885ed8838a56b036d27048/install-preview.sh | TIHULU_PREVIEW_REF=c230c88abc9ac45652885ed8838a56b036d27048 sh
```

Fallback:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/5808e0c62fb32d082eae1268b3a93511c980c1c4/install-preview.sh | TIHULU_PREVIEW_REF=5808e0c62fb32d082eae1268b3a93511c980c1c4 sh
```

The existing physical Mac/Logic rehearsal sequence and the [overnight installer pins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334) are preserved. No new physical or independent UX acceptance was recorded.
