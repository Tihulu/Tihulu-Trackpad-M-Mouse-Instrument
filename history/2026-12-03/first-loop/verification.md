# First-loop Preview verification

3 December 2026, Europe/Berlin. The primary is #535 and the freshly downloaded fallback is #534. The exact installers selected both successful product runs and both artifacts. Each downloaded ZIP matched the GitHub size/digest and passed member and CRC checks. Both inner DMGs matched the embedded checksum and disk image trailer, declared head, run, checkout and actual Git tree. Both installers require macOS, authenticated GitHub CLI and Python 3.

### #535

Source and checkout `1eb1456fa93e42c1c616853d923abf7609563bb2`, tree `5cb600c4636c704ce768c808d1a1976c147f16c6`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702394) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702581) · [artifact 15724673013](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702394/artifacts/15724673013). Outer ZIP 10039018 bytes, SHA-256 `99b6b9623365991e01f76539b536c099d7d0e9dde10e32ea59e20a68a3c408f5`. Inner DMG 10179993 bytes, SHA-256 `e460948647218cfad6803d26ab4a6e0c52e148ea50020b1a47139e012b2a64c5`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/1eb1456fa93e42c1c616853d923abf7609563bb2/install-preview.sh | TIHULU_PREVIEW_REF=1eb1456fa93e42c1c616853d923abf7609563bb2 sh
```

### #534

Source and checkout `088ec9f72406e43f13b3b18104f36ba442796816`, tree `25f1aef8491084e725f7a2d45868cf1e998aca76`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106187998) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106188007) · [artifact 15721192184](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47106187998/artifacts/15721192184). Outer ZIP 10038220 bytes, SHA-256 `6c6d4726d452a10d688337ee667dc3eb2fec73728377ee55cc07aef61a2e7bbf`. Inner DMG 10179005 bytes, SHA-256 `3eeb6d8929303c348b7ee6e23c3afb358ee12674b2279a0a065d2bf8758a7a53`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/088ec9f72406e43f13b3b18104f36ba442796816/install-preview.sh | TIHULU_PREVIEW_REF=088ec9f72406e43f13b3b18104f36ba442796816 sh
```

Four required jobs passed. Android and iOS experimental jobs skipped. Native Mac testing, MIDI fixtures, Studio window regression and packaging passed. No new physical or audible acceptance. See the [source review and tests](session.md). A [separate compatibility replay](positive.py) confirmed the default three-note arpeggio after deselecting a custom key, and a sequence with a leading rest: six of six cases on each revision, including matched releases and explicit Stop. Invoke as for viewport.py with the first three arguments only. Existing 03:00 pins remain in [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334).