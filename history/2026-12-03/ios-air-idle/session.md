# Idle Air and LiDAR setup on iPhone and iPad

3 December 2026, 20:04 Berlin. Cloud continuation after the 20:00 package handoff. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389073925) · [draft #544](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/544) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389106314). Exact head `6478fe2aeb4f182af583aa08db49028913b5866d`, parent #543 `02effea2db6d07351b4889b54580d54c3ecbff7e`, tree `bedc7abae7ae8955d122d0a9042951a60a33223e`.

## Source and decision

The shipped Air screen attached a 50 ms Combine timer to its main view, while the separate measured LiDAR XYZ screen attached a 35 ms timer. Their poll functions always checked for a retiring capture, then queried the socket if present and drained the capture if active. On each idle screen there was no owner to service. The new views attach their existing timer only when a source, socket or retiring capture exists. A hit-test-invisible, accessibility-hidden background holds the subscription. Air-only features such as opening the scanner or waiting for camera permission do not create poll work. Permission completion uses its own callback; source assignment attaches the timer. Closing the XYZ stage can return its retiring capture to the parent, which keeps polling until the capture confirms it has stopped. Actual capture and transport engines and their timeouts are unmodified.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Polling: connect or start capture
    Polling --> Polling: connection or capture remains
    Polling --> Retiring: capture stops asynchronously
    Retiring --> Polling: socket remains
    Retiring --> Idle: last owner clears
    Polling --> Idle: socket alone closes
```

[Repeatable source replay](verify-air-poll.py) extracts the actual timer attachment expression from each revision, compiles it in Swift with a recording publisher stand-in and feeds 1,000 ticks per case. Run `python3 verify-air-poll.py REVISION` from the repository with Swift 6. The eight combinations per screen cover the ownerless idle state and every combination of socket, sensor and retiring capture. Parent passed 14/16 attachment checks, delivering 2,000 idle and 14,000 active callbacks. Draft passed 16/16, delivering 0 idle and 14,000 active callbacks. These counts describe the controlled replay. They are not measurements of iOS run-loop wakeups, energy, thermals or latency.

- **First-time player.** Leaving local setup open before choosing a camera no longer needs periodic poll work. Pairing alone still updates the Mac assignment.
- **Working musician.** An active camera keeps its existing cadence and stale-frame checks; closing an input continues to service its teardown.
- **UI/UX designer.** The observer introduces no interactive or accessible element to the transport layout. [Prior Android and iOS geometry](../device-retry-focus/ios-receipt.md) establishes the earlier boundary. Use the #544 simulator result for exact-head geometry.

[Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837379) · [Mac](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/job/144519343178) · [iPhone and iPad simulator](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/job/144519342602). At this checkpoint Mac/iOS were queued. The dedicated 20:00 delivery kept [#539/#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388910929). The existing real-device owners retain depth, latency, heat and listening checks. Acceptance 17/44, 0/12, 0/53.
