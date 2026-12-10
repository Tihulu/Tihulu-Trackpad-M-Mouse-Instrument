# Rear-camera XYZ frame allocation

2 December 2026, Europe/Berlin. Public engineering digest from the cloud camera performance session. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7346756084) and [draft #500](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/500). #499 supplied the integrated Android branch at `786d949bc9a9944a1b587db0d46e6fe8cac7c154`. The [previous verified #496 package](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7345985382) remained available while the later drafts ran.

## Source and decision

The real Camera2 callback supplies a stride-aware DEPTH16 plane to the bounded connected-component scan. Every call previously allocated three grid-sized arrays, including a component queue even for an empty scene. At the maximum grid this meant 1,280 doubles, 1,280 visited flags and 1,280 integer queue slots per image. The source delivers callbacks on its own HandlerThread, allowing one reader per active camera without sharing storage between players. The one-shot entry point retains independent state for existing callers.

For equal-sized grids the reader overwrites every sampled cell, resets visit flags and writes queue entries before they are read. A grid size change replaces the three arrays. A truncated plane exits before traversal; subsequent successful frames overwrite the partial scan. The comparison test runs target, loss, ambiguity, truncated input, reacquisition and size changes at four rotations. Hosted JVM thread allocation measurements compare 512 fresh reads with 512 reused reads after warming both paths. Actual device latency and thermal response require physical evidence.

## Source review of latency and release

[Camera worker](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/5561967d6d8704f5ecb12ac2d7f8f9640642a089/studio/mobile-android/src/main/java/com/tihulu/mobile/air/Camera2XYZSource.kt) and [Activity](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/5561967d6d8704f5ecb12ac2d7f8f9640642a089/studio/mobile-android/src/main/java/com/tihulu/mobile/air/AirPreviewActivity.kt). Capture requires a rear DEPTH16 camera advertising the real-time clock. At receipt the worker rejects a nonpositive stamp, negative age or age of 150 ms or more. A thirteenth pending frame faults the capture. The worker queues derived points, and the tracker checks freshness again after the Activity drains the queue. These thresholds describe source behavior. They are distinct from measured touch-to-sound or camera-to-MIDI latency.

```mermaid
flowchart TD
    A["DEPTH16 capture"] --> B{"Timestamp fresh?"}
    B -->|No| F["Stop with capture fault"]
    B -->|Yes| C["Scan current depth grid"]
    C --> D{"Queue already full?"}
    D -->|Yes| F
    D -->|No| E["Queue point or loss"]
    E --> G["Track, release or reacquire"]
```

[Editable timing example](rehearsal.html). It uses synthetic times and reproduces the worker's timestamp and capacity boundaries. It is not a screenshot of the Android app.

- First-time player: the same target and recovery instructions apply. The test explicitly includes an empty frame after a valid target.
- Working musician: the scan must drop an ambiguous return and recover a single target without reusing stale cells. The pending physical rehearsal should separately record release at the receiver while another device holds a note.
- UI/UX designer: scene feedback should track the current measured return through loss, rotation and reacquisition. UX-050 still requires device observation.

H2/H4 and I4 retain measured depth, held transitions, physical throughput and recovery as open obligations. The local tester can use the existing rehearsal to record device, camera format, rotation, frame age, queue/backlog faults, thermal state and MIDI release timing separately. No new hardware run was reported here.

## Verified #500 Preview and host measurement

Both workflows passed at `5561967d6d8704f5ecb12ac2d7f8f9640642a089`, Git tree `db555d3b8287194b8ecb40367f12a78a07d538c2`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568) passed three required jobs plus both mobile jobs. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959655) passed one required job. Zero experimental jobs skipped. The portable suite passed 1,528 Swift Testing and 131 XCTest cases. Lexical retrieval hit 4/4 engine, 3/3 app and 3/3 docs cases. Semantic and hybrid remained unmeasured.

The [Android host JVM log](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/job/143494618792) recorded **10,051,680 allocated bytes with fresh readers versus 2,400,352 with a reused reader** for 512 reads per path. That saves 7,651,328 bytes, or 14,944 bytes per synthetic frame (76.12%). Both paths used the same extractor and target on a 40 × 32 input plane. This measures cumulative thread allocations, distinct from peak memory, device thermal load or end-to-end delay. All 32 fresh-versus-reused output comparisons passed. The six boundary examples in the editable timing rehearsal passed their checks.

| Downloaded artifact | Verification |
| --- | --- |
| [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15610289390) | 9950949 DMG bytes, SHA-256 `12f5764e68f2c27fb53690f2df4849d1bf5864c32b6b0bff38b929ac552803d7`. ZIP `sha256:2804d6808b639146a7070557d220294c2d262b567868126604f92d29b363ef8b`. Embedded source and checkout, Git tree, run 46890959568 and attempt 1 all matched. |
| [Mac window report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15609762923) | 48/48 Basic/Pro geometry scenarios passed. |
| [Unsigned native iOS companion and frames](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15612135201) | Internal app checksum and eight simulator configurations verified, 16 contained button frames. |
| [Paired APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15607354717) and [diagnostic APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46890959568/artifacts/15610310018) | Both inner APK checksums and commit, tree and run matched. Only the paired package declared network permission. |

Exact Mac installer with Python 3 and authenticated GitHub CLI:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/5561967d6d8704f5ecb12ac2d7f8f9640642a089/install-preview.sh | TIHULU_PREVIEW_REF=5561967d6d8704f5ecb12ac2d7f8f9640642a089 sh
```

[Rechecked #496 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7345985382). The #497/#499 session owns its own intermediate receipts. No new physical, receiver MIDI, audible or device profiling result. Overall 17/44, physical/DAW/first sound 0/12 and independent UX closure 0/53, all +0 pp. The geometry and six-job totals also remain at their prior complete percentages.
