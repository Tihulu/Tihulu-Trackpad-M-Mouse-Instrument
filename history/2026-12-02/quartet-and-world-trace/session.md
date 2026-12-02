# Quartet rejoin result and hidden World trace formatting

2 December 2026, Europe/Berlin. The [20:00 delivery](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7355467191) provided #501 and the #500 fallback. These subsequent drafts preserve that delivery and the existing rehearsal order.

## Four concurrent sources

[Shared core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46934584986/job/143652589174) on [#504](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/504), `340ecdc2810cee6b99d7e307e7daa1e1e774b7ac`, reports four of four arguments passed for `quartetDisconnectAndRejoinPreservesThreeHeldPlayers`. Phone drum, tablet key, second-phone contact and second-tablet sustain each departed and rejoined with the others held. The real preset and host router produced the expected group, destination, velocity and scoped releases. A stale input and duplicate disconnect using the former lease had no effect. These were trusted host frames. Physical devices, MIDI wire timing and audible decay were not measured.

The first [product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46934584986) passed core, macOS, gate and iOS. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46934584983) passed. The [Android log](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46934584986/job/143652589279) shows successful phone portrait/landscape at font 1, then “Rotation did not apply” at the first return to portrait at font 2. The emulator had booted. The launcher had issued a rotation setting without waiting for ActivityManager to report the new configuration. The [correction](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/e53c2eecca6eb395911d8a3d995cdf859186a7db) force-stops the previous Activity before rotating, polls for the target configuration with a bounded timeout, and retains all eight original assertions. A shell replay passed delayed portrait and landscape transitions and rejected both a permanently wrong and an unrecognized orientation. The first run’s Mac artifact 15636638558, 9950727 bytes, matched checkout, tree, run, ZIP digest and inner SHA-256 `6daf5769620b90299f50147f794f5459fc9207ee8ae757b4ecb320b37a49a802`. It was not substituted for the delivered build.

## Logic note diagnostics

The receiver packaged by `studio/scripts/build-app.sh` built the cents string before calling the trace filter, even with trace off or its budget exhausted. [Draft #505](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/505), `d55d41d1691ec9ced0529a0b555f40bcb7b81879`, checks the trace state and remaining budget before formatting note diagnostics. The [regression](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d55d41d1691ec9ced0529a0b555f40bcb7b81879/studio/logic/test-world-live.js) instruments number formatting inside the isolated script host. For 128 attacks it previously counted 128 conversions in each trace mode. It now counts zero with tracing off and eight with tracing on: eight printed attacks alongside their bends and releases consume the 24-message budget. Both modes submitted identical 256 note events. The original source failed the new zero-format assertion. This measures formatting calls, not elapsed play latency or DAW CPU.

```mermaid
flowchart TD
    A["Send tuned attack"] --> B{"Trace enabled with budget?"}
    B -->|Yes| C["Format cents and log"]
    B -->|No| D["Return"]
    C --> D
```

Basic player: no setup change. Working musician: four modeled players retained ownership through a rejoin; disabled diagnostics no longer format cents on each attack. Designer: the trace option and its visible output are preserved. Physical pairing, control labels and live first sound still require the pinned Mac and mobile rehearsals. Overall 17/44, physical/DAW/first sound 0/12 and independent UX closure 0/53, all unchanged.
