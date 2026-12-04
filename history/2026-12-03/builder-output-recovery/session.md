# Recovery after a lost mobile connection

3 December 2026, Europe/Berlin. Cloud development, [work claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7384733817), [draft #538](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/538) on verified #537. This technical record covers the standard Builder and the browser page also used by the experimental mobile group receiver. The [previous receiver change](../remote-release-failure/session.md) concerned group delivery.

**Source review.** On #537 `81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e`, the send queue could exceed 256 bytes before the client transmitted a release. Its status nevertheless said “Controls released by host watchdog.” Other sensor and explicit disconnect paths implied a host release. A remote browser cannot observe the Mac's cleanup result after socket closure.

On the ordinary Builder path, StudioController.finishBuilderRemoteBatch records commands before publishing acknowledgements. A failed sink submission in recordPatchCommands stops the Builder. BuilderStopSequence invalidates publication, tries note and clock cleanup, and reports any remaining failure to the Mac. The browser has no authenticated receipt for that final operation. Guessing that a socket closure specifically means MIDI failed would also be incorrect.

**Decision.** Revision `3d7255cf5d3a009d9b0f32e5b41fb28068883dd3`, tree `6217409abf9a7a800a8da307ef4b301bedc9e691`, uses the existing close routine. The paired client identifies the local cause, reports unconfirmed MIDI release, and directs the musician to the Mac and a fresh invitation. A connection that never reached admission gets invitation guidance without suggesting it played a note.

```mermaid
flowchart TD
    Event["Transport loss, backlog, or sensor loss"] --> Admission{"Paired?"}
    Admission -->|Yes| Status["Release unconfirmed; check Mac"]
    Admission -->|No| Invite["Request invitation"]
    Status --> Invite
```

**First-time player.** The recovery instruction names the computer to check and explains how to reconnect. **Working musician.** An unsent lift can coincide with a sounding note. Check the Mac's Builder status for a retry instruction and the actual receiver for silence. **UI/UX designer.** The message uses the existing live status beside Connection, keeps the cause visible and makes no promise about the receiver. [Editable reconstructed example](status.html).

**Evidence and further work.** Five negative browser cases (blocked send, explicit disconnect, host close, stale orientation and unavailable acceleration) failed on #537 and passed on #538. The full harness passed 267/267, including recovery without stale sends. Separately, [rendered Chromium replay](recovery.cjs) checked the existing page and script with a synthetic socket at 320×568, 390×844, 768×1024 and 1024×768. Normal and doubled status text fit in all eight cases. The invitation field was cleared and focusable, and Connect remained enabled and hit-testable. Enlarging this status element is a text stress test; native accessibility settings and screen-reader announcements require a device. Run `CHROME_BIN=/path/to/chromium node recovery.cjs /path/to/checkout` with Playwright available.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47150011613) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47150011467) · [source handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7384771030). At this checkpoint retrieval passed, shared core was running and Mac was queued. #537 was independently downloaded again and matched its published receipt. Next: verify finished checks, package source, archive and image digests, then stage the verified candidate. The existing physical rehearsal owners retain the Helper/fretless, real receiver and sensor work. Inventory 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX.
