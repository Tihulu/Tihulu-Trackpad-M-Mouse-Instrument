# Fretless pitch, string geometry and mobile drum releases

**3 December 2026, Europe/Berlin.** The owner requested an overnight playable Preview, ongoing autonomous development and separate local and project percentages. The preceding verified build was [#513](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7361434025). This record covers [#515](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/515), [#516](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/516) and [#518](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/518). The integrated phone dial and Air Stick kit drag corrections originated in [#514](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/514). Its parent and both integrated commits are in the Git history. See the [Turkish playing guide](calim.md).

## Pitch and performance

Physical X was clamped to 0.9999 even for continuous controls. Absolute Helper bend also used 8,191 steps for its negative half. The source-to-controller regression on #513 emitted 1 at the left stop, 4,097 at the lower quarter and 16,381 at the right stop. The center is 8,192. #515 restores the full X range for Touch and Helper, preserves bounded note-grid indexing, and uses the signed 14-bit conversion for both fretless Touch senders and incoming haptic pitch. All 16,384 wire values round-tripped. A Helper sweep kept CC1 and expression independent and issued no unsolicited receiver range writes.

The previous fretless string projection computed a discrete fret and repeatedly validated the full custom cent chart before discarding that fret. The new path validates a layout once per projection and only locates a discrete fret when it contributes to the pitch. The native MIDI admission filter already validates both the string layout and contact coordinates. Repeated projections were removed, including a duplicate fretted microtonal lookup on the native touch path. Invalid saved layouts still yield no note.

In the first optimized Swift replay, 32,768 positions took 32.701 ms on #513 and 4.691 ms on #515 (medians of nine batches on one Linux machine). A second, independently compiled pass compared all five returned fields byte for byte and gave an identical trace SHA-256 of `251a62b4be1ee180a2ad22164b66a54fb5db05bf6eb294b003cfb25c165eca9d`. This measures mapping cost. The owner's Mac hardware, the reported UI freeze and audible latency remain open.

## Mobile controls and drum ownership

Phone synth dials and cymbal layout editing now consume the final position of a completed drag even when the OS sent no intermediate move. For drum performance, an unsent cancelled touch previously survived in the outgoing queue as a future Note On. Under a slow acknowledgement, a second completed hit could be lost when that queue expired. A pending hit now remembers its first queued change and the fingers playing it. The last cancellation can withdraw that hit while preserving every other pad's pending transitions, earlier completed hits and the note-off of an already audible pad. Losing capture on the old pad can no longer release a new pad using the same pointer ID.

During the stress replay, four genuine three-pad fills still expired when their final releases queued behind one another. The sender now combines consecutive release-only states when the earliest possible separate send would miss a release deadline. Every attack is sent in order. The existing 25 ms spacing, 150 ms stale threshold and eight-entry limit are intact.

| Rehearsal | #515 before mobile drum fixes | #516 with both fixes |
| --- | --- | --- |
| 72 cases at 25 ms send slots, 13 ms acknowledgement | 24/72 matched, no disconnects | 72/72 exact mask sequences, no disconnects |
| The same 72 cases with 38 ms available per send | 20/72 matched, 36 connections closed | 72/72 matched the musical result, no disconnects. 68 raw mask sequences were identical to the expected sequence. Four combined adjacent releases into a single frame. |

```mermaid
flowchart TD
  A["Last finger leaves a drum pad"] --> B{"Was the touch cancelled?"}
  B -->|No| C["Queue the intended release"]
  B -->|Yes| D{"Was the hit sent or did another finger finish it?"}
  D -->|Yes| C
  D -->|No| E["Remove only this pad from its queued snapshots"]
  C --> F{"Would consecutive releases expire?"}
  F -->|Yes| G["Send one release mask"]
  F -->|No| H["Send each edge in order"]
```

## First playable control after mobile setup

On the phone, choosing the focused drum view and then enabling it left all eight pads below the visible screen. The first pad was at y=1001 on a 390×844 viewport. On a landscape tablet, the first piano key was at y=1017 on a 1024×768 screen. The preceding commit failed all eight first-play cases. The new view brings Enable into reach after the previous instrument releases. Once the musician enables the new instrument, it shows the first control actually mapped on the Mac. A sparse piano or drum mapping and a sustain-only mapping are included. Later host acknowledgements preserve the musician's scroll position.

| Chromium rehearsal | Phone drum, 390×844 | Tablet piano, 1024×768 |
| --- | --- | --- |
| Before | [First pad at y=1001](phone-drums-before.png) | [First key at y=1017](tablet-piano-before.png) |
| After | [First pad at y=281](phone-drums-after.png) | [First key at y=92](tablet-piano-after.png) |

These are rendered screenshots of the served product page using a synthetic paired-device fixture. They contain no account, invitation or physical camera data. The [editable layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/31233ada08b38f6ce81ac9d3c80e8ba5431a9b11/studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift) and [browser fixture](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/31233ada08b38f6ce81ac9d3c80e8ba5431a9b11/studio/scripts/test-remote-layout.cjs) are pinned to this revision. Eight of eight cases passed, with zero MIDI onsets from navigation or Enable. The two remote browser suites passed 175/175.

## Reproduction

Run from the product checkout using Swift 6.2.1, Python and Node. Set `record` to the directory containing this archive. The Swift harness compiles the chosen revision's string types with `-O -whole-module-optimization`. It uses eight fingers, 4,096 frames and 107 custom cents positions. The JavaScript harness executes the checked-out browser handler source with a simulated host acknowledgement.

```sh
python3 "$record/benchmark.py" . de27e7e3c6dc015cc002c66a243c47410b35a5ab 31233ada08b38f6ce81ac9d3c80e8ba5431a9b11
node "$record/drum-matrix.cjs" . 31233ada08b38f6ce81ac9d3c80e8ba5431a9b11 --require-all
node "$record/drum-matrix.cjs" . 31233ada08b38f6ce81ac9d3c80e8ba5431a9b11 --delayed --require-all
```

## Playing rehearsal and review

| Perspective | Observation and remaining check |
| --- | --- |
| First-time player | Start with a trackpad haptic pad or one mapped phone drum pad. The guide identifies the sound source, the Mac route and the mobile Enable button. First sound on the owner's installed copy remains open. |
| Working musician | In the shared World engine and JavaScript receiver rehearsal on #515, 2,096 onsets and 2,096 releases crossed 16 input channels under wheel, Helper, CC1 and sustain. No notes remained after Stop. Maximum reconstructed tuning error was 0.01038 cents. The Studio Touch Bar rehearsal passed 48/48 combinations. Across 98,304 unchanged vibrato samples produced zero duplicate messages. Sixteen Xbox channel choices kept 144 camera messages off the held controller note. These are replay observations. Physical Logic, the motor, actual camera, LiDAR and Xbox require separate rehearsal. |
| UI/UX designer | A quick release now respects the final dial and cymbal positions. Pad cancellation leaves the player's other fingers active. Test both phone orientations, tablet landscape and the actual Touch Bar while devices are playing. |

The original physical freeze and acoustic tuning remain open. The audited baseline is 17/44 (38.6%), leaving 27/44 (61.4%). The independent physical/DAW/first-sound and UX finding ledgers remain 0/12 and 0/53 closed. Product, retrieval and independent package receipts are recorded separately.

[Concurrent phone and tablet playing, rear-depth recovery and the combined note-label replay](playing-rehearsal.md).
