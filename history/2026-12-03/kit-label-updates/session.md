# Stable drum labels during pad selection and playing

3 December 2026, Europe/Berlin. Product [draft #526](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/526), `3dc040d146eb076f849b207ceb86bf9a9026df6d`, parent #525 `db9aafe77d44b8638968a8f15b1b6e1e5329ce3a`. This public engineering entry covers the paired browser, with an independent portable World receiver replay.

A first-time player selects an assigned drum and sees it highlighted before playing. A working musician needs to switch pads without sounding one. An accessibility client needs the current pad name when a mapping changes. Previously syncKit replaced every pad's text node and rewrote its accessible name on selection, including seven other pads. The same renderer runs during drum and acknowledgement updates. Compare existing DOM values before writing. Leave the existing mapping lookup, geometry, highlight, press admission and acknowledgement engine in place.

**Reconstructed state sequence, editable**

```mermaid
flowchart TD
  A[Select pad or receive update] --> B[Refresh selection and hit state]
  B --> C{Current label differs?}
  C -->|Yes| D[Update changed label]
  C -->|No| E[Keep existing label]
```

**Source and UI evidence.** One focused regression failed on the parent and passed on #526. Sixty-four alternating selections produced 512 visible and 512 accessibility writes on the parent and zero of either on the candidate. A [real Chromium DOM replay](kit-mutations.py) independently observed those counts on each of 390×844, 768×1024 and 1024×768. It verified the selected pad and zero note attacks on each viewport with a simulated paired host. Three separate full Node/Chromium suite runs passed 254/254 each. This is a count of label mutations, not measured frame time, CPU, or device latency.

**Receiver evidence.** The [independent World Scripter replay](world-release.cjs) used all 15 member channels and rotated the starting channel, bend direction and release strategy. Across 90 cases, all 1,350 attacks had one release at the translated pitch and channel, with ordinary note-offs, zero-velocity note-ons, or a mixture of explicit release and Reset. The second Reset emitted nothing. This used simulated Logic event objects. External MIDI capture and audible tuning remain assigned to the physical rehearsal.

**CI checkpoint.** [Product run 47066788015](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066788015) first failed in the [shared job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066788015/job/144115730764) when the hosted Chrome process timed out. The same commit passed the local combined suite three times. [Retrieval 47066787747](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47066787747) passed. Local lexical quality was 9/10 within eight results, unchanged from #525; the Turkish browser query missed. Semantic and hybrid were not measured. The previously staged #525 DMG was independently downloaded again and its installer selection, tree, ZIP and inner checksum matched the [earlier receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7371391042).

Hardware, GUI stall, actual listening and profiling criteria are still open. Product 17/44, physical/DAW/first sound 0/12, independent UX closures 0/53. The existing rehearsal order applies.
