# Keep pedal labels intact during live movement

4 December 2026, Europe/Berlin. [Coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395474053) · [draft #550](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/550) · [tested commit checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395494573). Parent #549 `3d91930d4453f784df37b2c75c2a08d5cb840507`, change `6866e2940b61f7e01d3a4fe2df99b4947e8b554f`.

The shared web pedalboard refresh replaced six switch labels and three percentage labels whenever a slider or connection refresh called syncPedals. The range-input and rotary-dial handlers both use pedalMove; camera helper and general control refreshes also reach syncPedals. Reused the existing textIfChanged helper at the two rendering sites. Message scheduling, active masks, pedal ownership, accessible pressed state and explicit release follow the same paths.

First-time player: the percentage still shows the current setting. Working musician: another held pedal keeps its value during a sweep and after the moving lane releases. UI designer: the nine text nodes update when their displayed content changes. Screen-reader announcements and device frame times were not measured. [Editable reconstructed panel fragment](pedals.svg).

```mermaid
flowchart TD
  A[Slider or dial changes] --> B[Update owned pedal level]
  B --> C{Displayed text changed?}
  C -->|Yes| D[Update that label]
  C -->|No| E[Keep existing text node]
  B --> F[Existing pedal transport]
```

**Focused regression.** For each continuous lane, hold an adjacent pedal, set levels 75, 75, 43, verify both mask bits and both levels, then release only the moving lane. Original nine labels saw 81 assignments per lane; candidate saw two. All three parent cases failed on writes. Candidate passed 3/3 and its complete Node browser event suite passed 273/273. Fixture development also exposed a premature release assertion: compare after the outstanding ACK and select the pedalboard frame. No product transport change was necessary.

**Sustained replay.** For each lane drive 256 slider offers with value floor(i/4), advance simulated time by 50 ms and acknowledge frames, then release the moving lane. The three 260-frame transcripts were byte-identical across revisions when serialized as JSON. Text assignments fell from 20,817 to 194; these are setter counts on the simulated DOM. No CPU, physical latency or acoustic measurement is implied.

| Lane | Parent writes | Draft writes | Frames | Serialized transcript SHA-256 |
|---|---:|---:|---:|---|
| 0 | 6939 | 65 | 260 | `0361e5621f04a8cfd13c8588dd9f005b930f161a0d7f7980e46cca64a72dc93f` |
| 1 | 6939 | 65 | 260 | `0f7cc99cb1ede53ab9a44b7bceea5a61adfe0ee3e55f0a09b5a428f5ea3a10a4` |
| 2 | 6939 | 64 | 260 | `5b2352d6f9b4528e78316f07a5e1457d950c08a1be9d2d679488cab7352a219a` |

**CI pickup.** [Exact-head product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731): [macOS build](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683574938) queued · [Shared core tests](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683575447) in_progress · [iOS mobile sensor compile (experimental)](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683577010) skipped · [Android mobile sensor compile and unit tests (experimental)](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683663650) skipped. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930548) passed. Inspect the remaining jobs, diagnose any executed failure, then independently select, download and verify the candidate DMG before promotion. Local scope 3/3; inventories 17/44, 0/12 and 0/53. [Verified rehearsal pair](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395515207).
