# MIDI Helper preview during rapid touch input · 2 December 2026

Cloud follow-up to the reported Helper/fretless GUI stall. [Claim on #172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7360635544) · [draft #513](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/513).

Parent #512 is `823a04bb935327ba867b5dc3fb9159db3761a67b`. The integrated change is `de27e7e3c6dc015cc002c66a243c47410b35a5ab`. StudioController.handleMIDIHelperStates receives ordered contacts from the active native surface monitor. Its display-only defer compared two arrays of formatted surface/contact strings on the main actor whenever the preview was requested and state changed. The interpolation ran before the 60 Hz publication gate could suppress motion. The existing stable SwiftUI identity and the independent MIDI, sustain and haptic routes have separate callers.

The new predicate uses an ordered, short-circuiting comparison of the contact number and surface. The two components match the original string identity. IDs on different devices remain distinct. A set comparison would discard ordering. Increasing the inbox limit or freshness budget would admit older performance input.

```mermaid
flowchart TD
    A["Changed Helper observation"] --> B{"Ordered contact identity changed?"}
    B -->|Yes| C["Refresh preview"]
    B -->|No| D{"Display interval elapsed?"}
    D -->|Yes| C
    D -->|No| E["Keep displayed positions"]
```

- **First-time player.** A finger lift still clears the visual contact promptly. [Reconstructed interaction](cadence.html).
- **Working musician.** An existing contact moving under continuous bend or modulation does less display work. The sound path and scoped releases still use their original admission rules.
- **UI/UX designer.** A replacement, surface change, or reordered contacts still refresh the display before the normal motion interval. Moving coordinates alone can wait for that interval.

## Focused regression and timing

[Replay](replay.py) compiles both checked-in predicates, the production identity getter and the real preview cadence in Swift release mode. Eight scenarios at each of 1–32 contacts cover movement, another surface with the same numeric ID, a replacement, partial and full lifts, first contact, reorder and unchanged identity. Both revisions passed 256/256 checks (0 pp change). A separate instrumented executable counted 7,360 formatted identities on the parent and zero on the draft. The timed binary had no counters. Across seven alternating rounds of 32,768 comparisons, medians in two independent invocations were 118.34 → 6.93 ms and 50.41 → 2.96 ms. Only the comparison is timed. These are synthetic desktop Linux measurements, not Mac UI frame times.

## Independent backlog rehearsal

[Replay](backlog.swift) combines the real 64-entry FIFO, bounded batches and 150 ms freshness check with simulated timestamps. One or two sources published at 60, 120 or 240 Hz across six dispatch delays. 36/36 expected results: 17 delivered in order, 11 expired, eight overflowed; no rejected scenario dispatched a sample. At the previously reported 772 ms delay one 60 Hz source expired (47 queued), but one 120 Hz source overflowed (93 offered). Two 60 Hz sources also overflowed (94 offered). The historical report did not identify the actual combination or the cause of the stall. This replay cannot assign that cause.

Repeat from the product checkout at the draft revision, with the archive directory in `record` and Swift on PATH:

```sh
python3 "$record/replay.py"
swift build --package-path studio --target NoSpeakerCore
bin=$(swift build --package-path studio --show-bin-path)
swiftc -I "$bin/Modules" "$record/backlog.swift" "$bin"/NoSpeakerCore.build/*.o -o /tmp/helper-backlog
/tmp/helper-backlog
```

**Acceptance boundary.** This is evidence for display-path performance and partial C4 investigation. Actual Helper startup, physical fretless multitouch, GUI recovery, MIDI capture and audible Logic output remain with the pinned Mac rehearsal. Preserve the source revision, exact backlog reason, time and a private Time Profiler stack at the first freeze. The aggregate baseline remains 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independently closed UX findings. No hardware observation was added.

**Clean timing repeat.** After the portable build completed, the same seven-round benchmark measured 49.54 → 3.25 ms per 32,768 comparisons (93.4% less comparison time). Portable verification passed 1,535 Swift Testing and 133 XCTest cases. The separate retrieval run passed 16 tests and hit all ten lexical search cases across engine, app and docs. Semantic/hybrid cells were not run without an explicitly selected local model. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46984629636) · [Retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46984629691).
