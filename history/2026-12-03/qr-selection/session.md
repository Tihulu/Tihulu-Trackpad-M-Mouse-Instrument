# Keep scanning until the Mac controller address is recognized

3 December 2026, Europe/Berlin. Cloud pairing session. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7392663490) · [draft #548](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/548) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7392682003). Head `f8071532a35ff7c9f9bc4e7729326148cc439757`, parent #547 `d95092fa4db85eda1a391234b08b6b1cae8b9d60`, tree `166cd6162c2514db25c259083a5502e7f6d733c9`.

**Observed source defect.** The UIKit scanner called finish on the first QR payload containing text. The SwiftUI caller closed its sheet before validating the text. An unrelated QR beside a rehearsal Mac could therefore dismiss the scanner without filling the address. A recognized item initially missing a payload also had no update handler. The new code checks only added or updated barcodes owned by the active scanner, taking the first canonical page URL through the existing MobileLANEndpoint parser. Invalid observations leave scanning active. Single-target recognition, the explicit Cancel control, the manual address and the separate invitation stay in place. The SwiftUI caller still validates the selected address, clears the previous invitation and requires explicit Connect. Capture failure still retires the scanner.

```mermaid
stateDiagram-v2
    [*] --> Scanning
    Scanning --> Scanning: Empty or unrelated QR
    Scanning --> AddressFilled: Canonical address on add or update
    Scanning --> ManualEntry: Cancel or capture failure
    AddressFilled --> Pairing: Invitation and explicit Connect
```

[Editable reconstruction](scan-flow.svg). First-time player: an unrelated QR no longer forces reopening the sheet. Working musician: another observation can supply the address while the same scanner remains open. UI/UX designer: the address sheet dismisses on a usable selection; Cancel and manual entry retain their distinct meanings.

**Evidence.** A synthetic source-strategy comparison (one known canonical test URL) covered an empty event, an invalid-only event, invalid then valid in one event, valid then invalid in one event, a later valid event and an initially empty barcode updated with a valid payload. Parent 2/6; draft 6/6. This comparison does not execute VisionKit. A separate committed Swift regression exercises the actual canonical URL parser on empty, invalid and mixed inputs. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47205831594), [retrieval passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47205831745). The physical QR camera and networked pairing remain separate device checks.

**Concurrent receipt.** Repaired #547 passed Mac, core, Android, required gate and retrieval; its first iOS allocation cancelled with zero steps. [Retried iOS job 144609081830](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47197233623/job/144609081830). Independently downloaded [#547 Mac artifact 15769429120](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47197233623/artifacts/15769429120); ZIP 10,054,280 bytes SHA-256 `1e4020aa8423a400e7990d45f51272acba765292363f32802a76cbb9a35506b4`, inner DMG 10,193,159 bytes SHA-256 `c7bb45c42737dc1b09b773881ff0e1cab39c5763508d79ed5091c2eaa4c343c1`. The image and embedded checkout/tree match Git `f253e9072074aeef49e1a6b7ac07d66046554dbc`. This was a direct artifact check; wait for iOS before installer selection or promotion. #546 retains the older pinned transport expression and is superseded by #547.

Both [previously staged #544 and #543 installers](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389925085) freshly selected the correct unexpired artifact. Their downloaded ZIP and DMG checksums, trailer and source provenance matched. #544 DMG `ad52973be870f66a39e2ec8bd869269f4708d5ac08d31a9742bb4ef897332448`; #543 DMG `f7408536de70c93f5ae61f20bf89e189cbeddd3d16cf7adb7f7c3e6ce9380082`.

**Next cloud pickup.** Inspect the #547 retry and the exact #548 [iOS 144609603827](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47205831594/job/144609603827) and [Mac 144609603686](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47205831594/job/144609603686) jobs. Diagnose the first executed failure, verify the newest complete product and retrieval results, installer selection, downloaded companion and DMG before advancing staging. Physical owners retain their existing rehearsal order. Ledgers 17/44, 0/12, 0/53.
