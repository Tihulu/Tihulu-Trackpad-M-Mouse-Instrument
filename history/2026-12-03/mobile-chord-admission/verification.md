# #534 playable Preview and fallback

3 December 2026, Europe/Berlin. The focused [source and receiver checkpoint](session.md) has finished product CI. The hosted Mac passed unit tests, isolated native MIDI observer and playback fixtures, actual Studio window geometry, app build, branding and Preview packaging. Shared core, macOS build, required gate and retrieval all passed on the candidate. Both experimental mobile jobs skipped. Native companion apps were not exercised in this change.

| Item | Primary #534 | Fallback #533 |
| --- | --- | --- |
| Source and actual checkout | `088ec9f72406e43f13b3b18104f36ba442796816` | `c230c88abc9ac45652885ed8838a56b036d27048` |
| Git tree | `25f1aef8491084e725f7a2d45868cf1e998aca76` | `8035bf668919e2a7aaebbd10697097fcb969806f` |
| Product | [47106187998](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106187998) | [47096536570](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536570) |
| Retrieval | [47106188007](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106188007) | [47096536666](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536666) |
| Mac artifact | [15721192184](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106187998/artifacts/15721192184) | [15714022294](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536570/artifacts/15714022294) |
| Outer ZIP bytes | 10038220 | 10038826 |
| ZIP SHA-256 | `6c6d4726d452a10d688337ee667dc3eb2fec73728377ee55cc07aef61a2e7bbf` | `40b9d73f26d397446df41c8e98829824842675eb8cd2e6419d438a3851a8ab73` |
| Inner DMG bytes | 10179005 | 10179210 |
| DMG SHA-256 | `3eeb6d8929303c348b7ee6e23c3afb358ee12674b2279a0a065d2bf8758a7a53` | `5957e7325da23d37943f6c6a50ad3193cc442eb1f72f0a11a851c2418c0ebae0` |

Each exact installer selected its successful product run and Mac artifact from live GitHub metadata. Independently downloaded both ZIPs. Compared byte counts and GitHub digests, checked all ZIP members and CRCs, recalculated inner DMG SHA-256, checked disk image trailer, and matched build run, checkout and Git tree to source. The cloud verifier did not install either app on a physical Mac.

Primary one-line installer (signed-in GitHub CLI and Python 3 on macOS):

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/088ec9f72406e43f13b3b18104f36ba442796816/install-preview.sh | TIHULU_PREVIEW_REF=088ec9f72406e43f13b3b18104f36ba442796816 sh
```

Fallback:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/c230c88abc9ac45652885ed8838a56b036d27048/install-preview.sh | TIHULU_PREVIEW_REF=c230c88abc9ac45652885ed8838a56b036d27048 sh
```

## Held-note timing and sparse layouts

Additional Chromium checks used a simulated paired host on 390×844, 768×1024 and 1024×768 viewports. On #533, using either the Chord pads picker or Piano shortcut with only logical keys 1 and 5 mapped dropped the held key before key-up. All six showed the Chord pads screen and a zero mask during the hold. On #534, all six stayed in Piano and sent only held-key masks during the 100 ms observation period, then sent zero on key-up: 0/6 to 6/6. With the same sparse mapping, custom Arpeggiator and Sequencer on both revisions produced the transitions 1 → 0 → 16 → 0 after explicit Start. Those six positive controls passed on both revisions.

Run [playing.py](playing.py) with Python Playwright, a repository checkout, the served Swift page source from the revision under test, an available Chromium executable and the expected held-note outcome (`fail` for #533, `pass` for #534). Application source is the production controller embedded in `studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift`. The two viewport rehearsals use browser dimensions and injected host acknowledgements. Actual Logic listening, physical input responsiveness and the reported Helper/fretless freeze retain their earlier handoffs. Global ledgers remain 17/44, 0/12 and 0/53. [Overnight installer and hardware boundaries](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334).
