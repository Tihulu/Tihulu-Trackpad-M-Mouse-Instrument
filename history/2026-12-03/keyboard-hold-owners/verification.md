# Verified Mac-hosted performer draft

3 December 2026, 01:40 Berlin. [#520](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/520), source `1db6c39ac476972cbbeb87598e6d2acb82aa58bb`, tree `fc8bf7d29f15812d81badfafcf31f3a54ff2e156`. All four required jobs passed. The two experimental companion jobs were skipped by their branch selectors. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978211) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978215).

The independently downloaded [Mac package](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978211/artifacts/15672080558) was 9858945 bytes, ZIP SHA-256 `1be5c5d70c99d214971d3fcfda65970ca20b32488b54127e05dd2f844245f390`. The DMG inside was 10009727 bytes, SHA-256 `42a0703be7b32d4ecfc337acd105ee3c43d101492a9bc00a9e62fbc4ac575a7c`. The archive CRC, checksum manifest, image trailer, exact checkout, source tree and producing run matched. The unchanged installer selected run 47003978211 and artifact 15672080558 from live GitHub metadata. The host ran 1,642 Swift Testing and 162 XCTest cases, the isolated native MIDI fixtures and [48/48 window scenarios](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47003978211/artifacts/15670878529). Local portable verification completed with 1,538 Swift Testing, 133 XCTest and 16 repository-index tests.

For the focused Mac draft with its paired browser controller:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/1db6c39ac476972cbbeb87598e6d2acb82aa58bb/install-preview.sh | TIHULU_PREVIEW_REF=1db6c39ac476972cbbeb87598e6d2acb82aa58bb sh
```

For the 03:00 combined Mac and native mobile delivery, keep the already verified [#519 primary and #517 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334). The browser fix is available for the next combined mobile build. The physical rehearsals and 17/44, 0/12 and 0/53 inventories keep their existing status.
