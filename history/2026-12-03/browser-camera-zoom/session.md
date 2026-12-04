# Camera check on a phone or tablet

3 December 2026. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7394147546) · [draft #549](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/549) · [initial checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7394164447).

The local browser camera check advertised hardware zoom when the track supplied limits, even when it could not apply changes or report its current zoom. The change handler silently ignored a missing setter. With no valid reading the old setup also displayed a guessed or clamped position. The new check keeps the preview and Stop available and enables the slider only for a usable control. A paired motion helper still uses its existing post-apply check before arming requested zoom. Physical depth is a separate capability.

```mermaid
flowchart TD
  A[Open local camera check] --> B{Live camera track?}
  B -->|Yes| C{Writable zoom and current reading within range?}
  B -->|No| D[Show acquisition status]
  C -->|Yes| E[Show active preview with zoom control]
  C -->|No| F[Show active preview with zoom disabled]
```

[Editable UI reconstruction](zoom-control.svg). First-time player: an enabled slider corresponds to a controllable camera. Working musician: the preview remains available even with fixed zoom and Stop releases the track. UI designer: the existing disabled state conveys availability without inventing a magnification value. Real device optics and latency remain with the pinned physical rehearsal.

Parent #548 `f8071532a35ff7c9f9bc4e7729326148cc439757`, tested head `3d91930d4453f784df37b2c75c2a08d5cb840507`. The three new simulated browser tracks (missing setter, missing reading, outside-range reading) failed 3/3 on the parent and passed 3/3 on the draft. Full Node browser event suite passed 270/270. The mock verified a live preview, no socket and one track stop. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47216988559) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47216988502). Mobile native jobs skipped for this web-only diff. #548's two Apple jobs had cancelled without running any steps, leaving its required gate red; [targeted retry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47205831594) started. A green web suite cannot establish a physical optical response. Acceptance ledgers remain 17/44, 0/12 and 0/53.

[Installer handoff in #172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7394182372).
