# Native window audit follow-up — 2026-12-02

Scope: owner requested continued Instrument development after recurrent title-bar clipping and archival of technical conversations. This is a new checkpoint, not a rewrite of the earlier #475/#483 records. No original private image or raw conversation is published.

## Evidence and retained failure

Exact #483 initial head `75efb313aa858e74db40fe7b0928918aea74db3c`, [product CI 46822168526](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46822168526): shared core, macOS unit/native MIDI and Studio build passed; native actual-window layout audit executed 48 scenarios and reported 16 PASS / 32 FAIL. Every reported failure was “requested window size was not exercised”; the runner clamped both larger requested heights (760 and 900 points) to actual unobscured content height 645. Marker containment was not reported failing at the actual sampled sizes. The required gate correctly failed and no DMG was packaged. Preserve the [native geometry evidence](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46822168526/artifacts/15576725849) (ZIP digest sha256:ebd4a57fbc1732bc3f54d2ec47aaad9d6ae0b76f87d6d47d7eabe2bdb0d0130f). Do not call the 32 clamped cases successful preferred-size coverage.

## New decision and implementation

Same isolated #483 branch, non-force successor `a21e7dc1f64a8b4a52b9da78a61954088f2902a0`, tree `13aa88ba93c3f448a91894208ddaab31476cef60`. Keep 48 combinations (four pages, two title-bar styles, three distinct sizes and both interface densities); measure the actual visible screen and choose three distinct native frame sizes inside it. Log unavailable preferred sizes explicitly as NOT_RUN on this screen and the real substitute sizes. Fail if insufficient capacity, actual requested frame differs by more than two points, outside-screen position, missing controls, host not equal to outer viewport/safe-area intersection, or title-bar button overlap. Retain the previous geometry and 120-point page checks. Count actual full-size viewport top underlap separately; do not infer reproduction from the style flag. No MIDI engine or existing hardware behavior changed.

Three new portable regression functions. An independent Swift 6 Linux harness compiled the exact production planner blob `5d2a3fd06f2385f0d7a8a2e82e7c025b96ec0fdb`: 12,221 screen capacity cases passed (7,885 distinct matrices admitted, 4,336 correctly refused), plus exact constrained and malformed-input cases. This is not a native AppKit result. RAG 46825697586 PASS; [new product CI 46825697583](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46825697583) running at this checkpoint.

## Editable audit flow

```mermaid
flowchart TD
  A["Actual NSScreen.visibleFrame + native window chrome"] --> B["Three distinct frame sizes or fail"]
  B --> C["48 real-window scenarios"]
  C --> D["Exact actual frame and screen containment"]
  D --> E["Native outer viewport intersect contentLayoutRect"]
  E --> F["Check title-bar buttons, pinned Stop/Panic, sidebar and page"]
  F --> G["Native layout evidence + mandatory CI gate"]
  G --> H["DMG only after all required gates pass"]
  B --> I["Preferred sizes unavailable: explicit NOT_RUN ledger"]
```

This diagram represents the implemented test plan, not a screenshot of a passing product.

## Three review perspectives and next gates

- First-time user: home and Basic/Pro remain visible, device setup remains discoverable; confirm on a small real screen.
- Working musician: pinned Stop/Panic geometry must remain usable while playing; check actual keyboard focus, modal sheets, session ownership and response, not geometry alone.
- UI/UX designer: native chrome/content boundaries, actual frame dimensions, resizing and independent scrolling; larger unavailable preferred dimensions, maximized/fullscreen/multiple displays require separate local rehearsal.

No change to the most recent audited product acceptance inventory (17/44 product, 0/12 physical/DAW/first-sound, 0/53 independent UX, per #172 comment 7336164477). These historical audited counts are not inferred from the current CI job count. No stable merge, publication, installation or physical acceptance. Sibling CHIMERA Haptic Voice and Logic Tools work stays separate. Original screenshot problem remains open pending physical confirmation.
