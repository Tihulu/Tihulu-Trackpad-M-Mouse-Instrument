# World Helper loss during sustained playing · 4 December 2026, Europe/Berlin

The [#562 handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407968165) requested a receiver-specific check of physical wheel and CC1 after Helper loss. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408054372). [Draft #563](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/563) `cccbbb98a382c5dfb8408a1dbea66b87c24ec3f8`, parent #562 `9fa2f3cddb4b3af0b3f789a38e22e88903e25556`. [CI checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408081103).

**Source finding.** KeyboardPerformanceLedger receives master performance intent separately from member-channel tuning. When a physical wheel or CC1 repeated a value, replaceAdmittedRaw recreated a set union, filtered keys and entered sorting just to detect that nothing changed. This path is shared by physical keyboard, Helper, Touch Bar and gamepad intent. The existing replaceRaw implementation already checks equality before building the union. The admitted path now compares the complete owner snapshot after input validation and relative-owner conflict handling. An unchanged snapshot still calls the admission fence once. Changes and partial failures still run the original per-target logic.

**Receiver test.** A synthetic three-note Rast chord uses three separately tuned member channels. Hold the physical pedal, release the keys, let Helper set wheel and CC1, then take both controls with the physical keyboard. After 64 duplicate pairs, remove Helper, move both physical controls and finally lift the physical pedal. Test the dedicated Logic route and the native MPE performance route separately. Expected master output uses MIDI channel 1, independent of input channel 5. Logic gets master CC64 off; native MPE holds the members locally until the final pedal release. A separate denied-duplicate test checks one admission decision and zero sends. Existing tests cover Standard output and the initial neutral needed by a newly selected receiver.

```mermaid
flowchart TD
  A[Controller snapshot] --> B[Validate and handle relative ownership]
  B --> C{Same owner values?}
  C -->|Yes| D[Check admission once]
  C -->|No| E[Reconcile changed targets]
  E --> F[Deliver effective winner]
```

**Independent rehearsal.** [Replayable source check and bounded policy model](model.cjs). The fast path was absent on the parent and present on #563. Across 24,576 four-owner configurations, proposed wheel/mod snapshots and admission schedules, the model produced identical deliveries, retained ownership, return values and admission-call counts. It avoided 6,144 target-set builds on unchanged intent. These are model operation counts, not measured Mac CPU, latency or MIDI timing.

**Design review.** First-time player: the input channel, World master and note members have different roles. Working musician: losing a lower-priority Helper should preserve the current wheel/CC1 values, held chord and tuning. UI designer: the [editable routing example](ownership.html) distinguishes Logic's master pedal from MPE's locally held members. It is a reconstruction for this record. No product UI layout changed.

[Exact-head product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47311573132) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47311573156). The preceding #562 Preview was downloaded again and its installer selection, ZIP/DMG hashes and source tree matched. Physical owner retains the existing #172 listening, Helper/fretless freeze, Touch Bar, Xbox, camera depth and latency rehearsals. 17/44 overall, 0/12 physical/DAW/first-sound, 0/53 independent UX, all 0 pp change.
