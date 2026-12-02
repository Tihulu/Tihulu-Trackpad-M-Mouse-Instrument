# Acceptance and evidence ledger — 2026-12-02

## Verified scope at recorded checkpoints

| Candidate | Exact head | Evidence | Unresolved |
|---|---|---|---|
| #471 | ac7ded04ca2b691c11321fc6d8d3e738fe84a774 | Required CI later passed | Physical MIDI and GUI |
| #472 | 0f37c853c1937afabf3f5900b7c62ccef1e01aa0 | Required CI/DMG later passed; earlier installer refusal retained | Physical Helper |
| #475 | db337e022442f00a4d0d64b41526528ae32243bc | 1504 Swift Testing +129 XCTest, native, RAG, DMG | **Repeated GUI clipping observed afterward**; Xbox/Logic |
| #477 | d88bf2ddd4f7381473895ca5a33f89800f8ac151 | 1507 Swift Testing +129 XCTest, native, RAG, DMG | Physical Gamepad/World |
| #481 | 13866ef597f951f9263378b864ce06e5fbd211f1 | Initial macro compile failure corrected; 1510 Swift Testing +129 XCTest, native, DMG | Physical Native MPE Helpers |
| #473 | 62387400d71f157c6b28c05919490638690867f1 | 65 Rust and 128 web tests; AU validation; artifact 15568670061 | Turkish pronunciation, measured pitch, Logic host |
| #482 | 7258f20ec1649a7287e3820d03310ee1ac39f3fe | Expanded tests, golden regression, AU validation and artifact 15574177394 | Physical CC response and vocal pitch |
| #483 | 75efb313aa858e74db40fe7b0928918aea74db3c | Source committed and RAG PASS; native audit pending at capture | Native geometry and physical acceptance |

This table records results seen in the conversation or current checkpoint; consult the linked runs before using any candidate. Counts are suite counts, not percentages of the product. Experimental skipped jobs do not count as required successes.

## Two GUI reports

- Evidence A: Helper view and sidebar extended under the native title bar; primary transport absent. Earlier finite-viewport change did not prevent recurrence.
- Evidence B: Performance view visibly usable below the top, but Stop/Panic row and first sidebar item were obscured by window chrome; density/footer was not visible. The exact installed build is not identifiable from either image.

The unredacted screenshots are private original attachments, not committed to this public repository. The public design board is a reconstruction, never a PASS screenshot.

## Mandatory #483 layout matrix

Four pages (Performance, MIDI Helper, Play Setup, Drum Sequencer) × three requested sizes (900×560, 1120×760, 1320×900 points) × Basic/Pro × ordinary titled/full-size content = 48 scenarios. Debug inspection launches the actual application without startup hardware. Expanded capture and chord strip are included in the applicable Pro scenarios. Native marker coordinates must be within the actual unobscured content rectangle, Stop/Panic within transport, no transport/page overlap, and page at least 120 points high. Missing report or any failed scenario blocks packaging. Retain failure logs and geometry artifact.

## Physical Mac rehearsal (not performed in this archive)

- Reproduce the original screenshot with exact installed build, record window diagnostics before/after; test normal, resized, maximized, fullscreen and secondary display; Basic/Pro, focus, modal sheets, scrolling, navigation, visible safety buttons and responsive input.
- Play physical Xbox drums, Helper and hybrid; rapid hits, simultaneous buttons/sticks, separate drum/melodic channels, unplug while held, neutral rearm, scoped Stop and Panic; verify receiver MIDI and audible kit separately.
- Test physical keyboard in standard and World modes; wheel, CC1/7/11/64 with surface/Gamepad controls; hold a bass note while changing other notes; measure pitch/audio, report cleanup and latency.
- Native MPE + CHIMERA: use only World Keyboard MPE Out, no Scripter, ±2; Turkish text, independent EN/TR choir instances, save/reopen, Rast/Hicaz/custom cents, tuner or acoustic measurement, master controls and pedal arbitration. Keep same-anchor overlapping member issue open.
- Recheck Fretless multi-finger sound, Relative Helper, CC4 wah, and direct standard keyboard Helper routing; no physical success inferred from CI.

Review through first-time user, working musician and UI/UX designer. Re-audit the 44/53 acceptance inventory before claiming overall completion.

## Provenance

[Central coordination #172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172); checkpoints [GUI/gamepad](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172#issuecomment-7334049632), [World Gamepad and AU](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172#issuecomment-7334466164), [Native MPE and CHIMERA CC](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172#issuecomment-7336001974), [native window audit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172#issuecomment-7336678550). Public descriptions are based on the visible conversation and exact engineering references, not private telemetry.
