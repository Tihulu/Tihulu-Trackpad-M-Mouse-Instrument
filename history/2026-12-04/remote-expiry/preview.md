## Verified #561 rehearsal Preview · 4 December 2026

The host now checks each binding against the existing peer dictionary. A surviving player retains the shared piano note and sustain when a peer expires. The final pedal-off that fails submission remains in the output ledger for retry.

| Selection | Source and tree | Verified ZIP and DMG SHA-256 |
|---|---|---|
| [#561 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15827117590) | 873931b5222203c208256089135e2fe9a9ff9353 / 96d2fda425aa6eea5afe84dd7b5ea0aba60bcaf1 | ZIP 10090722 bytes `700a117ad8f29367e68b2907fc1e9f8c511163cbc9ff1fd420573ac5bcc2308c`; DMG 10247499 bytes `6e89b118ae23a1b6fb7454ad996ba3727ddcab561c040acb18de9c53337afc32` |
| [#560 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15823676673) | 91de2f0958bcb8855e557ef1514cd80454f1b25d / e9c080b9a16bc7b851fef5bfe4db4006827106fb | ZIP 10090665 bytes `72e1cd166148597d8761e8cc6f517031395d4f8d9195b710c24d20724cc65cbb`; DMG 10246780 bytes `5430caeceb89d79baa7ec31bd68be4f0d292e31d9500d7f225ddadf5dcf46458` |

Both downloads passed the pinned installer's successful-run and artifact selectors, exact ZIP byte count and hash, CRC, inner manifests and image hashes, source/run provenance, expected and built Git tree checks, and DMG trailer inspection.

**One-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/873931b5222203c208256089135e2fe9a9ff9353/install-preview.sh | TIHULU_PREVIEW_REF=873931b5222203c208256089135e2fe9a9ff9353 sh
```

[Product 47306572651](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651) and [retrieval 47306572690](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572690) succeeded on the exact head; 6/6 checks. Linux 1,568/1,568 Swift tests and macOS 1,673/1,673. Shared piano/sustain expiry and the scoped failed-pedal retry passed on both hosts. Browser/layout 280/280; native MIDI fixtures and window scenarios 48/48 passed. Both native mobile jobs succeeded.

| Supporting download | Verified checksum |
|---|---|
| [TIHULU-Android-native-transport-geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15827096403) | ZIP `sha256:11f472d420315a10e2119291283ea265b27477c960c3e110a0d62eb9524ae9f6` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15826123526) | preview-debug.apk `2eb06acd05c3fc69d4b6f4e466a49cbdd87ada5b76e795372ad498d50b445114` |
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15825749618) | paired-debug.apk `09627ee0cf7fb9363f297f37699f25164fac484433090c16a802de53f8b91989` |
| [TIHULU-native-window-layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15826268808) | ZIP `sha256:d38a433549db452eadda56f2f273d0e426652b174b9864b912545c7f7d102393` |
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15827487778) | TihuluAirPreview-unsigned.zip `3c4a34963c6cf1ebbfef341c02679e31bb632d61aca5189679e92edf4f9218a7` |

[Source, model, UI example and review](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/4c059603d5f45fa70df443d1572d9b051fc0afed/history/2026-12-04/remote-expiry/session.md). [Fallback installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7406375440). Cloud owner is verifying #562, which adds single decoding for accepted mobile frames. Hardware acceptance remains 0/12. Overall 17/44 (38.64% complete, 61.36% remaining); independent UX findings 0/53. All three inventories changed by 0 percentage points. The existing physical owner retains the Mac/Logic and device rehearsals. Native GUI-freeze reproduction, audible cents, pedal tails, Touch Bar, Xbox, real depth and latency still require physical evidence.