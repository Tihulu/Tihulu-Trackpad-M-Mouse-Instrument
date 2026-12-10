# Session history — 2026-12-02

**Scope:** public-safe, chronological reconstruction from the accessible Instrument conversation. This is not a raw or exhaustive chat export. Original screenshots are retained privately. Illustrations from replies are reconstructed in [the UI board](ui-design-board.svg), [the routing document](routing.md) and [the offline cent calculator](microtonal-comparison.html). Technical conversation content is translated/paraphrased into English. Checkpoint links refer to the public repository, not private conversation URLs.

## Conversation timeline

### 1 — Keyboard and Helper regressions; simpler gamepad setup

Owner: continue prior Instrument work; changing Logic MIDI input prevents both physical keyboard pitch bend/modulation and Tihulu Helper use. Review logic faults and GUI breakage. Build simple gamepad setup and deliver one-line installation after verification.

Initial reported draft [#471](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/471), head `ac7ded04ca2b691c11321fc6d8d3e738fe84a774`, added keyboard expressive controls, Hybrid surface sharing, World Helper targeting and Gamepad Quick Setup. The UI example showed Melody, Drums, MIDI Helper, Two-player Jam; connect/bind; output; explicit Start. Subsequent continuation [#472](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/472), head `0f37c853c1937afabf3f5900b7c62ccef1e01aa0`, addressed first explicit neutral, held CC7/11 gain reset, frozen running World Helper settings, misleading legacy audit, control-only gamepad output and adaptive layout. Four regressions were authored. CI was initially incomplete.

### 2 — Installation attempt correctly refused

Owner reported the installer assertion:

```text
AssertionError: Shared core tests has not passed on this revision.
```

The proposed #472 Preview had not yet passed all required gates. The installer intentionally refused installation; it was not evidence of a Mac fault. #471 was the earlier verified candidate. #472 later received all required checks and a DMG. Decision: recommend only a verified exact revision; never bypass required checks. Installer source pinned at `397b510d0207e03ad7f1abd7a40a22bb3ca4cc72`.

### 3 — Unrelated Logic audio-input question

The owner reported Logic trying to use the phone microphone. Advice in the conversation was to select a different Logic audio input or disable the phone's Continuity Camera feature. This is a separate support note, not a Tihulu code defect. No personal device configuration is archived publicly.

### 4 — Turkish CHIMERA and microtonal singing

Owner: CHIMERA's site offers Turkish, but the Logic plugin only offers English. Approves adding Turkish and requests microtonal playing as well.

Review of upstream `jamesondh/chimera-vocal-synth` identified missing native language selection at `plugin-v0.2.1`; newer upstream source `9ce7771455630d616f29a4aa5cf1e152643ddb75` had Turkish/Finnish phonetics and MPE. The upstream native member bend default of ±48 semitones differs from Tihulu's ±2 range: an offset encoded for ±2 is interpreted 24 times larger by a ±48 receiver. See [calculator](microtonal-comparison.html).

Draft [#473](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/473) reused the existing native phonetic frontends (EN/TR/FI), persisted per-instance language, retained default EN and standard MPE, added a selectable Tihulu ±2 member range, and kept a separate AU identity `aumu ThVo Tihu`. Each instance is monophonic; use independent instances for choir. No official plugin overwrite. The first run failed packaging at the lipo argument order, not Rust tests; corrected head `62387400d71f157c6b28c05919490638690867f1`, [run 46803619229](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46803619229), subsequently passed native plugin, allocation, web/editor, Apple Silicon build, AU validation and packaging.

### 5 — First recurrent visible GUI screenshot; gamepad drums + Helper

Owner reported the GUI still broken and requested gamepad drums and Helper. Screenshot showed sidebar and Helper content beneath the title bar and missing transport. Original is private; see [acceptance ledger](acceptance.md). A screenshot establishes visible clipping, not a process crash.

Draft [#475](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/475), head `db337e022442f00a4d0d64b41526528ae32243bc`, tried finite root/page viewport, sibling sidebar footer, priority transport, bounded chord strip and window fit/diagnostics. Gamepad hybrid adds eight drum notes on channel 10 plus pitch bend, modulation CC1, filter CC74 and sustain CC64 on a separate selected Helper channel. Actual prepared/running map and port guidance distinguish mapping from the selected template; reject Helper channel 10 in hybrid. Two new core regressions. [Run 46803555835](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46803555835) passed all required gates (1504 Swift Testing, 129 XCTest plus native/RAG/DMG). **Later user screenshot shows GUI clipping persisted; this fix is not accepted physically.**

### 6 — Continue: World Gamepad ownership and separate CHIMERA installer

Draft [#477](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/477), head `d88bf2ddd4f7381473895ca5a33f89800f8ac151`, attached the Gamepad Helper to the original active World Logic session as an independent lower-priority owner. Drums remain Builder CH10; master controls go to World CH1. Release restores surviving owners, no fallback on keyboard loss; original cleanup debt retained. Three regressions. [Run 46806382895](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46806382895) passed 1507 Swift Testing, 129 XCTest, native/RAG and DMG.

Draft [#478](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/478), head `d02dcd03bda5c90f76be2c4af0289977a9737367`, pins the passing #473 AU artifact 15568670061 from run 46803619229, including outer digest, checksums, identity, architecture and code-signature checks. No replacement of original CHIMERA or an existing Preview. Shell syntax/non-macOS refusal were reported successful; real installation was not executed. This is time-limited, ad-hoc-signed Apple Silicon Preview packaging, not notarized distribution.

### 7 — Continue: native MPE + Helpers and receiver CCs

Draft [#481](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/481) introduces an opt-in third World receiver: Native MPE + Helpers (no Scripter). Preserve the earlier native MPE legacy and Logic Scripter modes. Master controls use channel 1, notes use reserved member channels 2–16. Local pedal ownership combines keyboard, surface Helper and Gamepad: only the last release ends locally held notes; no external CC64 in this mode. Three regressions. Initial run 46817056111 failed Swift Testing macro compilation (mutating calls within expect); evaluate calls before assertions, preserve behavior. Successor `13866ef597f951f9263378b864ce06e5fbd211f1`, [run 46817523996](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46817523996), passed 1510 Swift Testing, 129 XCTest, native fixtures and DMG.

Draft [#482](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/482), head `7258f20ec1649a7287e3820d03310ee1ac39f3fe`, adds opt-in CHIMERA master CC1 live vibrato (up to 60 additional cents, smoothed), CC7×CC11 smoothed gain, and master CC74 brightness, preserving member tuning and standard MPE. Three Rust regressions plus allocation coverage and upstream engine/golden regression suite. [Run 46817457554](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46817457554) passed AU validation; new artifact 15574177394. The older installer remains pinned to #473, not #482. CC4 wah, same-anchor member overlap, Relative Helper and acoustic proof remain open.

### 8 — Second recurrent GUI screenshot; new native layout gate

Owner again reported GUI bug: Performance first sidebar item and primary transport row (Stop/Panic) obscured; lower density/footer absent. Earlier finite clipping did not recover controls. Exact installed build is not established by the screenshot.

Draft [#483](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/483), head `75efb313aa858e74db40fe7b0928918aea74db3c`, based on passing #481: explicit two-column shell in stable native child hosting controller sized to the intersection with actual NSWindow.contentLayoutRect, no guessed inset; pinned home, Basic/Pro and safety transport; independently scrollable secondary controls/chord strip; uniform device cards; passive native frame diagnostics. Six files, +408/-59. Mandatory hardware-disabled debug app layout audit tests 48 scenarios (four pages, three window sizes, two densities and two title-bar styles, expanded capture/chord strip). Missing report or invalid geometry blocks the DMG. RAG passed; at the last recorded check the native audit was still pending. [Product CI 46822168526](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46822168526). Do not close physical GUI regression or recommend this revision until required evidence passes.

### 9 — Archive request

Owner asks to keep conversation history again, including all UI examples, plans and diagrams. This public-safe archive records the accessible technical history and editable reconstructions; the private supplement preserves the currently available original screenshots. Older conversations require their original private exports to be complete.

## Parallel workstreams (do not mix branches without coordination)

[#474](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/474) optional modular Logic Tools plan; [#476](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/476) offline CHIMERA haptic voice probe; [#479](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/479) keep playback on invalid replacement MIDI file; [#480](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/480) bilingual haptic diagnostics and singing-pitch baseline. These are separate candidates; no claim they have been merged into the current Instrument or AU.

## Historical installer references (not a current install recommendation)

The previously verified Instrument #477 example was:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/397b510d0207e03ad7f1abd7a40a22bb3ca4cc72/install-preview.sh | TIHULU_PREVIEW_REF=d88bf2ddd4f7381473895ca5a33f89800f8ac151 sh
```

The #478 installer example was pinned to `d02dcd03bda5c90f76be2c4af0289977a9737367/install-chimera-preview.sh`. Check exact artifacts, expiration and current acceptance before use. Preserve failed attempts in history rather than silently replacing them with a passing record.
