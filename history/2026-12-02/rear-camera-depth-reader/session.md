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
