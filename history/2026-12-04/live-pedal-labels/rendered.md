# Rendered pedal labels on phone and tablet viewports

4 December 2026. Comparison of the exact served page and controller from #549 `3d91930d4453f784df37b2c75c2a08d5cb840507` and #550 `6866e2940b61f7e01d3a4fe2df99b4947e8b554f`. New evidence supplements [the event and transport replay](session.md).

Chromium rendered the production markup and executed its handlers. A simulated Mac handshake granted the six pedal slots. In Play → Pedals, enable the board, activate the first continuous pedal, allow the activation ACK, then attach a MutationObserver with childList enabled to the six action buttons and three percentage outputs. Set the first range control to 75, 75 and 43 and dispatch input after each assignment. Read the observer queue synchronously before background timers run. The same final label, 43%, appeared in both revisions.

| Viewport | Parent child-list mutations | Draft child-list mutations | Draft target |
|---|---:|---:|---|
| Phone 390 × 844 | 27 | 2 | First pedal percentage |
| Tablet 768 × 1024 | 27 | 2 | First pedal percentage |
| Tablet 1024 × 768 | 27 | 2 | First pedal percentage |

On the parent all nine text nodes changed on every input. On the draft only the moving percentage changed at the two new values. This measures actual DOM mutation records in a browser with simulated input, not touchscreen latency or assistive technology output.

[Exact candidate product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731): [macOS build 144683574938](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683574938) queued · [Shared core tests 144683575447](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683575447) in_progress · [iOS mobile sensor compile (experimental) 144683577010](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683577010) skipped · [Android mobile sensor compile and unit tests (experimental) 144683663650](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930731/job/144683663650) skipped. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47226930548) succeeded. Next cloud check is the Mac package job and installer-selected DMG if the gate succeeds. [Verified #549/#548 pair](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395515207).
