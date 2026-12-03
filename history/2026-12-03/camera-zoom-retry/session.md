# Restarting the browser camera Helper after zoom setup stalls

3 December 2026, Europe/Berlin. [#532](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/532) at `5808e0c62fb32d082eae1268b3a93511c980c1c4`, parent #531 `f234bb368970cd3d9b2a64253b9c6798b2dfcc34`. The [previous camera-selection checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7374587991) tested which camera the next Start acquired. Here the timeout on a requested pre-arm zoom stopped the acquired track and invited a restart, but the outstanding constraint promise kept Start disabled indefinitely. A permission request still needs exclusive access until the browser answers it.

Limit the acquisition fence to getUserMedia. The existing active stream owns zoom setup; Stop and timeout retire its generation. A late zoom rejection or resolution returns without touching the replacement stream. The non-overlap rule for an unanswered camera permission request and the existing confirmed-zoom requirement remain in force.

**Reconstructed state sequence, editable**

```mermaid
stateDiagram-v2
  Idle --> Request: Start
  Request --> Zoom: Video acquired
  Zoom --> Idle: Stop or three-second timeout
  Zoom --> Playing: Zoom confirmed
  Playing --> Idle: Stop
```

- First-time player: the existing timeout message now leads to a usable Start control in a healthy session.
- Working musician: stale zoom results cannot arm the old Helper or interrupt the replacement. Neutral Stop remains available after recovery.
- UI/UX designer: readiness follows the state of the current request and track. No extra setup controls or automatic captures were added.

**Regression and independent exercise.** Two tests kept the socket alive with acknowledged heartbeats. On the parent, both failed when the three-second deadline had passed and Start was still disabled. On #532 both passed, including a late resolution or rejection while the replacement permission request was outstanding. In the [separate twelve-case replay](zoom-epochs.cjs), the old result arrived during the next zoom operation. Its timer still expired correctly. Across three lanes, two exit paths and two late outcomes, 36 acquired tracks stopped once apiece and each final replacement produced the expected Helper onset and neutral Stop. These are simulated browser capture, host acknowledgements and outgoing Helper messages. No actual sensor or external MIDI receiver was measured. The complete controller and Chromium layout suite passed 257/257. The exact local lexical matrix hit 10/10 at eight results. Optional semantic and hybrid were not measured.

[#532 product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806298) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47086806337). For #531, the first Mac job was cancelled and the dependent gate failed. Logs for the cancelled job were unavailable. The same head was retried in [attempt 2](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080296057/attempts/2); the cloud owner retains package verification. Existing local owners retain the physical camera, latency/thermal, Mac/Logic listening and GUI-stall rehearsals. Acceptance stays at 17/44, 0/12 and 0/53.
