# Mobile note-off send exception · 4 December 2026, Europe/Berlin

The [#559 handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405176004) identified the synchronous send exception as the next input-lifecycle check. [#560](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/560) `91de2f0958bcb8855e557ef1514cd80454f1b25d` has parent `315f0282f26f2048e4a6fb256a658af8a8deccfa`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405976457), [tested commit and CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405988817).

The shared browser frame sender sets its pending flag and records the outgoing mask before calling WebSocket.send. The catch used generic disconnect copy even when the new mask would have released a previously acknowledged note. Use the existing recovery function so the connection is cleared, local controls reset, and the player knows to check the Mac. The invitation-key send is a separate, pre-admission call. The edit covers all admitted performance frames that use this sender.

```mermaid
flowchart TD
  A[Player lifts contact] --> B[Send release frame]
  B -->|Throws| C[Close local session and warn player]
  B -->|Queued| D{Mac acknowledges?}
  D -->|Yes| E[Continue playing]
  D -->|Timeout| C
```

**Tests.** Injecting a throw on the zero drum mask reproduced the missing warning: 8/9 focused cases before, 9/9 after. The full local Node lifecycle suite passed 277/277. The test verifies the exact attempted release, closed socket, recovery copy, reconnect availability and absence of subsequent outgoing frames. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841199) are the exact-head runs.

**Independent two-player exercise.** [Reproducible Chromium fixture](peer.py) uses the shipped browser UI and mocked socket responses. Both players held a note and sustain. The first client threw specifically on the note lift with sustain held (mask 33554432); the peer independently released sustain and then its note (2 → 33554434 → 2 → 0). All three viewport pairs passed: 390×844, 768×1024, 1024×768. An initial fixture run timed out looking for the warning and a diagnostic run observed “Unexpected response” before injection. The setup expression returned the send function to Playwright; wrapping installation in an explicit callback eliminated the spurious invocation. The corrected fixture recorded exactly one intended failure per viewport. This tests browser output and local recovery, not Mac delivery or audible release.

**Design review.** First-time player: there is a specific Mac check before reconnecting. Working musician: the UI acknowledges uncertainty about a held sound after losing the release message. UI designer: the same status region and recovery action serve timeout, socket error and synchronous failure. [Editable reconstructed notice](notice.html).

Physical owner keeps the existing #172 Mac/Logic rehearsal. Actual GUI freezes, listening, physical Xbox/Touch Bar, measured camera depth and device latency remain open. Cloud owner checks the hosted Mac, native mobile, retrieval, package digests and installer selection. Previous #559 Preview independently downloaded again: DMG SHA-256 `38c1d9a00f42e9e81c99e437b782902f152fa844ab926f707ac83e820636df29`. Planning inventories 17/44, 0/12 and 0/53, all 0 pp change.
