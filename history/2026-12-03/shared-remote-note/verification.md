# Shared remote note Preview verification

3 December 2026, Europe/Berlin. Primary #536 and fallback #535 were both downloaded. Each pinned installer selected the successful workflow and artifact for its commit. The ZIP digest and byte count matched GitHub; CRC and member checks passed. The inner DMG checksum, trailer, run, checkout and Git tree matched the expected build. Installing requires macOS, authenticated GitHub CLI and Python 3.

### #536

Source and checkout `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, tree `3a501a8ab71ad58af662af0a96cba8df6a940f95`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126822057) · [artifact 15733838707](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643/artifacts/15733838707). Outer ZIP 10038332 bytes, SHA-256 `b20724df22e380c2eb6941fc25742941fb7890ddd510b3d482cf883f6fcaf9ed`. Inner DMG 10179504 bytes, SHA-256 `c4dfe1764d23fd1a490bde0abcaf669419eab6215156e8d377c2082b33e56b5e`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/d4f52e3ce79af5bf86dfadee3ce896c1b8b50591/install-preview.sh | TIHULU_PREVIEW_REF=d4f52e3ce79af5bf86dfadee3ce896c1b8b50591 sh
```

### #535

Source and checkout `1eb1456fa93e42c1c616853d923abf7609563bb2`, tree `5cb600c4636c704ce768c808d1a1976c147f16c6`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702394) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702581) · [artifact 15724673013](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702394/artifacts/15724673013). Outer ZIP 10039018 bytes, SHA-256 `99b6b9623365991e01f76539b536c099d7d0e9dde10e32ea59e20a68a3c408f5`. Inner DMG 10179993 bytes, SHA-256 `e460948647218cfad6803d26ab4a6e0c52e148ea50020b1a47139e012b2a64c5`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/1eb1456fa93e42c1c616853d923abf7609563bb2/install-preview.sh | TIHULU_PREVIEW_REF=1eb1456fa93e42c1c616853d923abf7609563bb2 sh
```

[Shared core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643/job/144325399709) logged successful execution of both new regressions. Eight paired-owner cases emitted exactly one attack and one final release in the same group; partial-map rejection and complete mapping decisions passed 782/782. Its main Swift Testing run passed 1,558 tests. [Mac job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643/job/144325398940) passed unit tests, isolated native MIDI fixtures, Studio window regression, build and packaging. Four required jobs passed overall and two experimental mobile jobs skipped. The earlier [#519/#517 pins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334) remain available via their original handoff. No new physical or audible acceptance. See [the source review, browser loss replay and operation-count comparison](session.md).
