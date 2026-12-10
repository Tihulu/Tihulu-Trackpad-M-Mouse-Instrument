# Release the affected MIDI output

3 December 2026, 19:48 Berlin. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388601075) · [draft #543](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/543) · [run checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388661250). Exact head `0c788311db7741460399770501fcb270b70c8a7b`, parent #542 `d00c75a956e3e0e7600c738a95752506d6b6c3c2`, tree `d2211a38179a23af5b3d6eb9ee0935f4b62ea13c`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47177567717) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47177567694).

The parent classified a failed reset of sustain, pitch bend or CC as a note or selector release failure and instructed the performer to reset the DAW. Four actual PatchOutputLedger replays reproduced that message, one per destination kind. The new status says “Check the original MIDI output and retry release.” A clock failure identifies its clock destination and Stop action. Outputs & session uses the same clock instruction. Message changes cover Builder stop, restart and stopped-device retry. No change was made to MIDI send order, the frozen neutral or the original owner.

| Synthetic failed send | Original output | Expected retry |
|---|---|---|
| Note 60 | MIDI channel 3 | Same note, value 0 |
| Sustain | MIDI channel 5 | Pedal up |
| Pitch bend | MIDI channel 7 | Center at 8192 |
| CC1 | MIDI channel 9 | Modulation 0 |

Channels above use musician-facing one-based numbering. The focused parent replay failed the original-output guidance assertion in 4/4 cases. On the draft all four cases passed the destination guidance, the exact sent neutral and clearing the notice on success. Swift 6.2.1: 3/3 focused tests, including independent clock failure combinations. Full Swift tests 1,562/1,562 and browser/layout suite 270/270. Exact lexical matrix found 10/10 targets, with optional embedding modes unmeasured. [Reproducible regression](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/0c788311db7741460399770501fcb270b70c8a7b/studio/Tests/NoSpeakerCoreTests/EnsembleClockTests.swift).

**First-time player.** A retry starts at the output that failed. **Working musician.** A local release fault need not interrupt other instruments in the DAW. **UI/UX designer.** Device setup, Performance and the clock status now agree about the scope of the next action. These are source and synthetic-send observations. Device reachability, actual receiver response, listening and the physical GUI freeze remain open. No new physical or UX acceptance sign-off.

The newest combined draft inherits the repaired native focus gate. At the time of this record the Mac job was running unit tests. [#539/#537 delivery pair](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388275785) remains the staging receipt until a new package passes all required evidence.
