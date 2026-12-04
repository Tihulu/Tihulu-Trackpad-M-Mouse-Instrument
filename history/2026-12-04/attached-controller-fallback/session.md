# Touch Bar lift and gamepad fallback · 4 December 2026, Europe/Berlin

The [previous verified handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408466528) called for failed-send and stale-input coverage on attached controllers. [Product claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408615926). [Independent guide claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408662169).

[#565](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/565) `979e89879560e7bb4413a3e707cc943998b02b95`, parent #564 `d961086a3077893239e55bf2961c8e14f756be0e`. The admitted loop in LegacyContinuousOwners sorted changed destinations and then called replaceRaw for each one, allocating and sorting a second destination list to discover a single known change. It now obtains the old and prospective winners for that target and uses the existing transition policy. Admission before each target and before each send, ordering, partial commits and cleanup ownership stay in place. Both tokened relative movement and ordinary replacement enter this loop. Standard and World keyboard ingress share the ledger through PhysicalKeyboardScaleLock. The new Swift regression denies a late Touch Bar lift, fails the actual fallback send, rejects further input on the retired receiver and retries cleanup. Standard receives wheel on channel 5. Logic and native MPE use channel 1. This test injects denied admission; physical event timing and actual disconnect callbacks need their existing device rehearsal.

[Portable two-owner comparison](compare.cjs): {"cases":26244,"avoided":25056}. Models CC1 and CC74 for up to two changed destinations with all five possible admission denial points and two wire failure points. Old/new returned the same per-target deliveries, admission count, retained state and outcome. The avoided count measures redundant modeled per-target scans, not elapsed time. The owner model does not exercise a physical controller.

```mermaid
flowchart TD
    A[Touch Bar lift] --> B{Admitted?}
    B -->|No| C[Keep winner]
    B -->|Yes| D[Restore gamepad value]
    D -->|Accepted| E[Commit fallback]
    D -->|Failed| F[Retire isolated receiver]
    F --> G[Retry neutral on original channel]
```

**First-time player.** The [reconstructed editable example](routing.html) distinguishes the two output choices by channel and explains when playing can resume. **Working musician.** An unsuccessful wheel handoff should clear on the original output without resetting the other instrument. **Designer.** Use the receiver name in recovery instructions. A generic promise of a maximum-volume reset was incorrect for the direct Helper.

[#566](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/566) `884a5c619fcc76a660d37ff34b02cb499f64b624` is a guide-only successor. The direct persistent gain tests and external-keyboard routing guide exclude abandoned CC7/11 from direct Stop cleanup. KeyboardPerformanceLedger retains neutral 127 for outstanding gain on the isolated attached route. The revised guide distinguishes the behaviors and points players to the receiver when a direct send failed. Verified both descriptions against those sources and read the changed file back at the exact head. [Guide retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315662676). No new physical rehearsal requested.

[Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420267) · [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420332) · [Saved source checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408637377). During this run the #563 fallback was downloaded and passed its exact installer selectors, manifests, ZIP/DMG hashes and built-tree checks. Physical listening, hardware timing, controller gestures, Helper/fretless freezes and depth remain assigned to the existing owner. Overall 17/44, physical 0/12, independent UX 0/53, all 0 percentage points of change. Local semantic embedding measurements NOT_RUN.
