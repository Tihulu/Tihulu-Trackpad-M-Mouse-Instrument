# Partial two-control handoff · 4 December 2026, Europe/Berlin

[Scoped claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7410171988) · [draft #567](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/567) `557a7f67c354eecaadc7d7cca3cd12d3c47c91c0` · parent #566 `884a5c619fcc76a660d37ff34b02cb499f64b624`. The [previous product receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7410195768) establishes #565 with fallback #563. #566 adds a guide only.

**Source.** LegacyContinuousOwners.replaceAdmittedRaw copied the owner snapshot and staged the entire ledger for every changed target to ask who would win. Ordinary and relative admitted input both use this loop. Standard and World attached keyboard controls use it through KeyboardPerformanceLedger. Compare the prospective value in the existing fixed priority walk, then write one destination only after a permitted, successful send. Preserve the final admission check and the original transition policy, including range and persistent gain semantics. The structural cost removed is candidate staging. No device or CPU timing claim.

**Regression.** A Touch Bar controls CC1 and CC74 over a lower-priority gamepad on channel 5. On simultaneous lift, the first CC restores to 32. The second fallback to 48 either fails transport or loses admission immediately before submission. The engine must drop only the completed CC1 intent, retain the Touch Bar cutoff at 111 and preserve both gamepad values. This is a ledger-level fixture. The existing #565 receiver-level regression handles retirement and scoped retry after an ambiguous send. [Exact product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849898).

[Local reference comparison](compare.cjs) matched 20,480 prospective winners across five owner positions, absence, neutral and two nonzero values. It checks arbitration only.

**Independent mobile rehearsal.** Production markup and the layout fixture were retrieved by exact commit and verified against their Git blob IDs. Local Playwright Chromium with a DOM-dump adapter passed all three geometry tests. At 320×568 and 390×844, Release All remained reachable after scrolling; the fixed header measured 101 pixels. Tablet portrait 768×1024 and landscape 1024×768 retained side-by-side panels, a 53-pixel header and a full-width piano. Choosing and enabling the paired surface brought a playable control into view with no unintended note onset. Imported kit geometry remained square. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7410201333).

**Review.** First-time player: Enable exposes the first playable control without sounding a note. Working musician: losing the second send must preserve the first successful handoff. Designer: the [editable reconstruction](handoff.html) locates the two decisions separately. Browser geometry and synthetic MIDI do not certify physical feel, audible notes or latency.

```mermaid
flowchart TD
    A[Lift two controls] --> B[Restore CC1]
    B --> C{CC74 permitted?}
    C -->|No| D[Retain CC74 intent]
    C -->|Yes| E{Send accepted?}
    E -->|No| D
    E -->|Yes| F[Commit CC74]
```

Project acceptance carried over: 17/44 overall, 0/12 physical/DAW/first-sound, 0/53 independent UX, all 0 pp change. Keep existing rehearsal assignments. Local embedding matrix NOT_RUN.
