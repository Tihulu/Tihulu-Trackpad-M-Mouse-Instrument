# Find an unfinished Builder release from phone or tablet setup

3 December 2026, Europe/Berlin. Cloud development, [work claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7386606593). [#539](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/539) source `01d5609fd386096ccfe4a0926a635c4260a6b8af`, tree `5359356ffea283b3f0e12e1ed6316d1be2913866`, parent #538 `3d7255cf5d3a009d9b0f32e5b41fb28068883dd3`. #538 adds the paired-browser direction to check the Mac. Its second Mac job was cancelled without completing a build; the [required gate failed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47150011613/job/144430468148). The combined successor has its own exact-head workflow. [#537 and #536](../remote-release-failure/verification.md) were freshly downloaded, with both installer selections, archive hashes, image hashes, source, run and trees matching the prior receipt.

**Reported symptom and source.** The phone and tablet branches in InstrumentBuilderView.deviceConnectionPanel showed patchStatus during a run. Stopping sets patchRunning to false before releasing output. Even with outstanding MIDI work the idle branch offered to prepare pairing. The player could navigate to Outputs & session, but could not find the outstanding release at the point where the browser directed them back to the Mac.

**Decision.** Read the Builder note ledger, selector cleanup, attached keyboard session and outstanding clock Stop. Reuse BuilderStopSequence.Result and both existing cleanup callbacks. Show the pending notice in mobile setup and offer an explicit retry. The callback rechecks current state, sends no new note-on, and does not invoke global Stop, switch ports, start pairing or tear down a group. Successful cleanup returns the ordinary setup choice. The existing Custom Pad admission check still uses the same four Builder conditions. [Editable reconstructed panel](panel.html).

```mermaid
flowchart TD
    View["Phone or tablet setup"] --> Live{"Builder running?"}
    Live -->|Yes| Monitor["Running status"]
    Live -->|No| Debt{"Release pending?"}
    Debt -->|No| Pair["Pairing setup"]
    Debt -->|Yes| Retry["Show notice and Retry Builder output release"]
    Retry -->|Player retries| Debt
```

**Three perspectives.** A first-time player sees the recovery action where they returned to pair. A working musician can retry only Builder output without stopping another instrument. The designer can distinguish a clean stop, where setup returns, from unresolved release work. The native window CI checks the app window; this particular fault screen still needs direct native interaction for visual acceptance.

**Evidence.** Linux Swift 6.2.1: all five tests in EnsembleClockTests passed, including note and Clock Stop success/failure in all four combinations. The [source-wiring audit](panel-check.py) covered branch order, visible text, action binding and the host recheck: parent 0/4, candidate 4/4. Run `python3 panel-check.py CHECKOUT REVISION`. This is source inspection, not a rendered screen.

A separate [portable replay](ledger.swift) injected failed note-offs on two MIDI channels, an incomplete RPN selector transaction on another channel, and a pending MIDI Clock Stop. All 16 combinations reached a clean state after retry, without repeating a completed note, selector transaction or clock stop on the next retry. Compile the replay against the candidate's NoSpeakerCore module and its Swift objects. The first fixture incorrectly expected an unfinished one-message RPN setup to count as successful. The corrected fixture deliberately rejects the second selector write and checks that the ledger retains it. No hardware traffic or audible pitch was measured.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163289505) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163289435) · [source handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7386653484). Next: inspect the native test, window, package and gate outcomes; run the pinned installer selection, download the candidate and check ZIP, DMG, checkout and tree. The outstanding physical rehearsals retain their existing owners and order. Inventory 17/44 overall, 0/12 physical/DAW/first sound, 0/53 independent UX.
