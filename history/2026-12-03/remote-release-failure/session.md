# Failed final release from a paired performer

3 December 2026, Europe/Berlin. Cloud development run, draft [#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/537). [Work claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7383017256). This entry reconstructs the technical discussion from the public source, run and coordination notes. The preceding [shared-note rehearsal](../shared-remote-note/session.md) covers successful sends.

The musician needs accurate feedback when a lift cannot reach its MIDI output, and a second instrument group needs to stay playable. At #536 `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, the all-neutral branch in `PerformanceGroupGamepadSession.receiveRemoteValidated` cleared the lease before disconnecting. A failed send retired the output and could leave an outstanding note in its wire ledger. The session still rearmed the phone. The bridge converted that ready status into a positive acknowledgement.

[#537 source](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e) uses the reports from that specific lease disconnect. A failed group retires this peer through the existing source-retirement function. The bridge's existing negative acknowledgement closes the connection via `RemoteLoopbackTransport.acknowledge`. Successful lifts still rearm. Looking at the session's entire pending cleanup set would incorrectly reject the tablet's successful lift when only the phone has debt. We retained the existing retry mechanism and timing fences.

```mermaid
flowchart TD
    Lift["Final phone lift"] --> Send{"MIDI release accepted?"}
    Send -->|Yes| Ready["Acknowledge phone"]
    Send -->|No| Retire["Retire affected output"]
    Retire --> Clean{"Immediate cleanup accepted?"}
    Clean -->|Yes| Close["Close phone connection"]
    Clean -->|No| Debt["Keep note on group's retry list"]
    Debt --> Close
    Debt --> Retry["Retry outstanding note on that output"]
```

**First-time player.** A disconnected phone returns to Connection and offers a new invitation. The [editable reconstruction](status.html) shows the existing phone text. The message cannot identify which MIDI output failed.

**Working musician.** The regression gives the phone note 60 and the tablet note 67 on separate groups. A rejected phone off must not cut off note 67. It covers both outcomes of immediate cleanup, the tablet's later lift and two manual retries. This test injects send responses; audible release tails and timing remain with the existing rehearsal owner.

**UI/UX designer.** A success acknowledgement implied the phone could keep playing on a retired output. Closing that connection reuses the established recovery view and host cleanup status. The phone copy offers a recovery action, while the host retains the group diagnosis.

### Independent browser lifecycle replay

[Replay source](camera-permission.cjs). At this same product head, the paired phone requested video, then the host closed its socket while permission was pending. A late grant stopped its synthetic video track once. A late denial acquired no track. Neither path emitted a pedal frame. A second browser instance completed a drum attack and release. This measures client state in two isolated browser-script instances, without a shared transport or hardware.

From the product root, append the archived replay to a temporary sibling of `studio/scripts/test-remote-browser.cjs` so it uses the shipped script and the existing harness. Run `node --test` on that sibling. All 264 tests passed (262 existing plus 2 new). The exact-head lexical evaluation found expected paths in 4/4 engine, 3/3 app and 3/3 documentation cases. Six semantic/hybrid cells await a selected trusted embedding model.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900629) · [early handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7383058921). The source tree is `338be535123756636388ac05c32caf29638266ec`. At this checkpoint retrieval passed; product CI and the new artifact were pending. The [#536 fallback receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7382011352) matched a fresh download. Next: read the actual regression and native job results, run the pinned installer's selection and independently check the downloaded artifact. Overall 17/44, physical/DAW/first sound 0/12, independent UX findings 0/53. This checkpoint adds no physical evidence.
