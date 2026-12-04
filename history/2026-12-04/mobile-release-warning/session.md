# Mobile MIDI release warning · 4 December 2026, Europe/Berlin

The [Builder disconnect rehearsal](../xbox-disconnect/session.md) uncovered a second transport path on phones and tablets. [Draft #559](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/559) `315f0282f26f2048e4a6fb256a658af8a8deccfa` builds on [#558](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/558) `7d6622adb0a98e1273a9a92a9d195b0477be538e`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7404853843) and [tested commit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7404873043).

## What the player sees

A browser can report a socket error before its close event. The old error handler closed the socket and cleared the close handler. After admission, a player who had held a note would only see certificate troubleshooting. The other reproduced path sent a zero release mask but never received the Mac's acknowledgement. Its deadline reported a connection timeout without explaining that MIDI release was unconfirmed.

The change routes both conditions through the shipped recovery function. Before admission the player still receives certificate guidance for a transport error. After admission, the status asks the player to check the Mac and obtain a new invitation. It does not assert what the receiver played. No timing threshold or protocol field changed. The 220 ms message deadline and the 5 s invitation deadline use the same helper. [Editable reconstructed statuses](statuses.html). In the preceding Builder layout example the illustrative “Xbox 1” corresponds to the actual generated label “Controller 1”.

```mermaid
flowchart TD
  A[Transport error or deadline] --> B{Admitted?}
  B -->|Yes| C[Warn MIDI release unconfirmed]
  B -->|No| D[Explain pairing failure or timeout]
  C --> E[Clear local controls]
  D --> E
  E --> F[Offer fresh invitation]
```

## Source, tests and acceptance

- Node recovery tests on the parent with new assertions: **6/8**, with precisely socket-error-then-close and missing release acknowledgement failing. On #559: **8/8**, entire browser lifecycle **276/276**. Assertions include pre-admission certificate guidance, local close, cleared outgoing traffic and reconnect availability.
- With two Chromium contexts and simulated independent admissions, both players held piano + sustain. Injecting the first client's socket error followed by close left the peer able to release its sustain and note; outgoing masks **2 → 33554434 → 2 → 0**. Passed at **390×844, 768×1024, 1024×768**. [Runnable reproduction](error.py). A browser fixture cannot confirm the receiver cleared its notes.
- [#558 Linux results](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386/job/144895906359): **1,567/1,567 Swift tests** including `disconnectWithSharedNoteAndPedalKeepsPeerUntilLastOwnerLifts`. #558 retrieval passed. [#559 product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590208) record the successor. This mobile branch also requests iOS and Android jobs.
- First-time player: the pairing message preserves certificate guidance. Working musician: after a lost release ACK the screen directs attention to the Mac. UI designer: the existing connection status and reconnect control carry the warning without a new modal.
- Cloud owner checks the complete jobs, exact installer selection, downloaded image and tree. The existing physical owner retains audible Logic, Helper/fretless freeze, real Xbox unplug/rebind, Touch Bar, measured camera depth and device latency rehearsals. No repeat request. Inventories inherited: 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX, all 0 percentage-point change.
