# Mobile synth dial and drum placement

3 December 2026, Europe/Berlin. Cloud engineering continuation for the Tihulu Instrument Preview. The musician requested reliable phone and tablet controls during a jam and a clear separation between browser events, MIDI delivery, and audible results. This checkpoint covers the paired browser's synth dials and its Air Stick kit editor.

## Playback and editing

A quick drag can arrive as a press followed by a release at another coordinate. On [#513](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/513), expression stayed at 100% and the ride cymbal stayed in place. [#514](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/514) reads the owning pointer's final position, even when the browser did not deliver an intermediate move. A kit drag keeps the distance from the finger to the cymbal center. Tapping the edge selects the cymbal without shifting it. Cancellation retains the most recent accepted value and ignores later events from that contact.

| Player action in Chromium | Before | After |
| --- | --- | --- |
| Lower expression by 25 percentage points on a 390 × 844 phone viewport | Display 100%, outgoing level 1.00 | Display 75%, outgoing level 0.75 |
| Repeat on a 1024 × 768 tablet viewport | Display 100%, outgoing level 1.00 | Display 75%, outgoing level 0.75 |
| Move the ride 20 pixels left and 25 down in the phone kit editor | Center (77%, 15%) | Center (71%, 21%) |
| Repeat on the larger tablet kit board | Center (77%, 15%) | Center (73%, 22%) |

Both kit edits produced zero musical frames. The table shows observations from the production HTML, CSS and JavaScript. Chromium handled the pointer events and capture. A local fixture acknowledged logical frames in place of a Mac receiver.

```mermaid
flowchart TD
    A["Captured drag"] --> B{"Event from owner?"}
    B -->|No| C["Keep current gesture"]
    B -->|Yes| D{"Event type"}
    D -->|Move| E["Update position"]
    D -->|Lift| F["Apply final position and end"]
    D -->|Cancel| G["End at last accepted position"]
```

## Verification

The two new regressions first failed on `de27e7e3c6dc015cc002c66a243c47410b35a5ab`. Both passed on `cc7f4903ec6c23556ec6d133c684b877feca75e7`. All 169 remote behavioral cases passed on the candidate. A separate Chromium layout test passed six viewport measurements, retaining a reachable Release control at every size. Together these suites passed 170/170.

[Replay the browser cases](replay.py) using Python Playwright, a local Chromium executable and a Git checkout containing both revisions. Run `python3 replay.py /path/to/checkout --chromium /path/to/chromium`. The [recorded observations](chromium.jsonl) cover eight before-and-after cases and two additional simultaneous chord and expression sweeps.

The portable suite executed 1,535 Swift Testing cases and 133 XCTest cases. The Logic adapter fixture exercised held chords, distinct microtonal offsets, master performance bend and CC, native pedal values, and release cleanup. The scheduler stress replay passed all 210 conservative stream combinations at both hold and burst, and 14/14 lifecycle scenarios. The broader experimental representative set passed 159/192. Source retrieval passed 16 tests and located all 10 expected lexical matches.

## Musician and interface review

- A first-time player can position a cymbal by dragging from its edge. Editing the layout stays silent and saving retains the final position.
- A musician can finish an expression sweep on a quick lift. The control value in the final outgoing frame agrees with the dial.
- The interface uses the same finger-lift convention for both gestures and retains stable positions after cancellation. Independent review of the 53 UX findings is still open.

The next physical checks remain with the existing Mac, Logic, phone and controller rehearsal owners. This checkpoint adds no physical observation or independent UX closure. Overall acceptance stays at 17/44, physical/DAW/first sound at 0/12 and independent UX at 0/53.

## Keyboard, Touch Bar, Xbox and Helper cross-checks

Four existing performance replays were rebuilt against this candidate's portable core. The World tuning replay sent the core's commands through the shipping Logic Scripter code in a test receiver. Across 16 input channels it produced 2,096 attacks, 2,096 matching releases and 3,360 controller messages. Maximum encoded tuning error was 0.01038 cents, with zero held notes after Stop. This measures the generated note and detune fields. Audible Logic pitch and release tails require a listening session.

| Existing rehearsal | Candidate result |
| --- | --- |
| [Touch Bar keyboard routing](../../2026-12-02/touch-bar-keyboard/replay.swift) | 16/16 input channels in each of Standard, World Logic and native MPE with Helpers |
| [Air camera and Xbox isolation](../../2026-12-02/overnight-keyboard-camera/replay-air-xbox.swift) | 16/16 Xbox channels, 144 camera commands, all held Xbox notes released on their original channel |
| [Helper backlog](../../2026-12-02/helper-preview-cadence/backlog.swift) | 36/36 expected outcomes, including 11 expired-input and 8 overflow scenarios. The original intermittent Mac GUI freeze remains open. |

Reproduce the joined World check with the [Swift event producer](../../2026-12-02/overnight-keyboard-camera/world-keyboard-joined.swift) and [JavaScript receiver checks](../../2026-12-02/overnight-keyboard-camera/world-keyboard-joined.cjs).

## Playing keys and expression together on one screen

In the default conservative mode, enabling the piano prevents a second discrete stream from starting. A Chromium rehearsal confirmed that the dial remained disabled. The player can release and disable the active controls, open **Setup → Enable experimental combinations**, return to **Play → Piano**, open the synth controls, enable the piano and pedals, then activate the mapped expression dial. This option is per paired browser session.

On the candidate, a separate Chromium touchscreen simulation held two on-screen white keys while a third contact swept expression from 100% to 78%. At both 390 × 844 and 1024 × 768 the fixture received both held keys, the 0.78 expression frame, and a final zero key mask after both fingers lifted. Each control was hit-tested in the viewport before playing. This used a local acknowledged socket and stock panel arrangement, with the page scrolled to show the bottom of the keys and the dial together. Real device reach, wireless delay and audible response are still unmeasured.

## Installable Mac Preview

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46992092578) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46992092531) completed successfully. All four required jobs passed. The two optional native phone build jobs were skipped. macOS ran 1,638 Swift Testing and 162 XCTest cases in the full unit step, and passed the isolated MIDI fixtures and actual Studio window layout checks.

The [Preview artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46992092578/artifacts/15667755550) was independently downloaded after the gate passed. The 9,860,960-byte ZIP matched the Actions SHA-256 `3114159e90c87f65e717f1558d568babe004b32f048b41c1baf15886e2928428`. The 10,011,354-byte DMG matched its inner checksum `55d64842456f4668feea3f22526236f1b14e6aeb2a31c857538fc9c6775347b1`. The embedded provenance named run 46992092578, requested head `cc7f4903ec6c23556ec6d133c684b877feca75e7`, and the tested merge checkout `7677e42d340bd3c805aefb604faebb63ac81611f`. Both Git commits resolve to tree `fd3d3a8ce2e1d019bd822d706023afc437265ccd`. The actual installer selection blocks chose this run and artifact. The hosted Mac packaged and validated the app. No installation or hardware test was performed on the user's Mac.

The [#513 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46984629636/artifacts/15662806181) also matched its recorded ZIP and inner DMG digests on a fresh download. Its pinned installer chose run 46984629636 and artifact 15662806181.
