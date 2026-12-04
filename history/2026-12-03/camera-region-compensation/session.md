# Camera Helper region and uniform-light compensation

3 December 2026, Europe/Berlin. [#533](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/533) `c230c88abc9ac45652885ed8838a56b036d27048`, parent #532 `5808e0c62fb32d082eae1268b3a93511c980c1c4`. The browser camera Helper subtracts an estimated lighting change before measuring the amount and center of motion. The previous estimate included pixels outside the region the musician selected. A bright object moving in the excluded area could therefore move Expression, Volume or Wah while the selected area was completely still.

Both the uniform shift and the compensated motion calculation now use the same 16×12 sample-grid bounds. Full frame is 192 samples, each half 96 and the center 48. X and Y keep their existing full-frame coordinates. The change retains the existing permission, admission, calibration, threshold, pedal assignment, ACK and release paths. No new tracking mode or MIDI routing engine was introduced.

**Reconstructed data path**
```mermaid
flowchart TD
  A[Selected sample region] --> B[Estimate uniform shift]
  A --> C[Measure pixel differences]
  B --> D[Remove uniform shift]
  C --> D
  D --> E[Motion amount and centroid]
  E --> F[Assigned Helper lanes]
```

- First-time player: choosing left, right or center excludes activity outside that choice.
- Working musician: another performer moving outside the chosen area cannot activate a Helper through the compensation calculation.
- UI/UX designer: the region control now defines the same boundary for both stages of the analysis. Local motion still operates the existing mapped controls.

**Evidence.** Each of the three focused cases failed on #532 and passed on #533: exterior motion and a uniform shift within the selected region stayed neutral, while local detail activated the assigned lane and Stop released it. The [Chromium replay](roi-browser.py) supplied a generated scene through a real canvas video stream. In 390×844 left, 768×1024 right and 1024×768 center, #532 produced one spurious activation per case; #533 produced zero. In-region activation and Stop passed on both. The paired host was simulated. The [independent numerical replay](roi-matrix.cjs) checked 144 outgoing lane values and neutral Stop across all 48 region, sensitivity, compensation and inversion combinations. The complete local browser controller and Chromium layout suite passed 260/260. Local lexical retrieval hit 10/10 within eight results; the Turkish browser query ranked fourth. Optional semantic and hybrid stayed unmeasured.

[Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536570) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47096536666). The [#532 installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7375692658) was rechecked with a fresh download. No real camera motion, external MIDI, listening, latency or thermal result was collected. Current acceptance remains 17/44, physical/DAW/first sound 0/12, independent UX closures 0/53.
