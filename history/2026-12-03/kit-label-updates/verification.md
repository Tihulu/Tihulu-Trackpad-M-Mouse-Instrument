# Verified kit-label Preview, 3 December 2026

[Product CI attempt 2](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066788015/attempts/2) passed on the same head after the first hosted Chrome timeout. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066787747) passed. All four required jobs passed. The two experimental companion jobs were skipped. macOS ran 1,650 Swift Testing cases and 162 XCTest cases with zero failures, and 48 native window scenarios with zero failures. The separately run [label refresh replay](labels-refresh.cjs) passed 16/16 assigned-name and disconnect cases including visibly identical names with different accessibility descriptions.

Both installer selections and both fresh downloads were checked against live successful workflow and artifact metadata. The published installer’s selection and verification code checked the ZIPs, contents, checksums and provenance. The source and built Git tree matched each manifest. Each DMG had the expected trailer. A local macOS mount, code-sign verification on the installed copy, external MIDI, listening and real sensor performance are outside this cloud receipt.

| Package | #526 candidate | #525 fallback |
| --- | --- | --- |
| Source SHA | `3dc040d146eb076f849b207ceb86bf9a9026df6d` | `db9aafe77d44b8638968a8f15b1b6e1e5329ce3a` |
| Tree | `e0682aba30ed8e10115f1710918c678edfb3a444` | `9c66ea59476d1cfdf08e7e05de5cad765e5a4ffe` |
| Mac artifact | [15701030741](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066788015/artifacts/15701030741) | [15696287447](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425569/artifacts/15696287447) |
| Outer ZIP bytes | 9993975 | 9993594 |
| Outer ZIP SHA-256 | `1766447a86b89a910a5c05dba8b4db522e5a9e3bf19883b491b9e6cb27478385` | `bbf5baf86066521db07c377760a4044b8e5db3e2ef21a4e1b20166f8f80bdc2c` |
| DMG bytes | 10131104 | 10131197 |
| DMG SHA-256 | `fd93d2dc6957cb255e54bf70be40b303c32a5bcdc3f2ba88286c0ff904320feb` | `ee817333ff4bc9fc22874096bf27a3234c8e8bbc07f1303a1ba413f7d634b2c8` |

Candidate installer on macOS with authenticated GitHub CLI and Python 3:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/3dc040d146eb076f849b207ceb86bf9a9026df6d/install-preview.sh | TIHULU_PREVIEW_REF=3dc040d146eb076f849b207ceb86bf9a9026df6d sh
```

Fallback:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/db9aafe77d44b8638968a8f15b1b6e1e5329ce3a/install-preview.sh | TIHULU_PREVIEW_REF=db9aafe77d44b8638968a8f15b1b6e1e5329ce3a sh
```

The host Web page and Mac package are covered by this checkpoint. The latest candidate does not provide new experimental mobile binaries. Preserve the overnight staging and physical rehearsal order. [Initial engineering record and performer replay](session.md).
