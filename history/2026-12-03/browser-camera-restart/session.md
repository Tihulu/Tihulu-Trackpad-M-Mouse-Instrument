# Explicit camera selection survives a restart

3 December 2026, Europe/Berlin. The verified combined #530 Preview is the parent, `cb54af7ac03f90b660d493d6fd7f8551d1524e05`. [Draft #531](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/531) is `f234bb368970cd3d9b2a64253b9c6798b2dfcc34`. This records browser camera behavior in the Mac-served web page. Native rear XYZ and the pinned hardware rehearsals keep their existing owners.

In the shared post-capture inventory renderer, rebuilding the dropdown discarded its selection. The second restart could therefore acquire a different lens even if the musician had just chosen the intended camera. Snapshot the current selection before replacing options and restore it only if the refreshed video inventory contains it. The existing facing selector and profile loader can still explicitly choose the directional default. No camera identifier is stored between page sessions.

**Reconstructed interaction, editable**

```mermaid
flowchart TD
  A[Choose camera and start] --> B[Refresh video inventory]
  B --> C{Selected lens still available?}
  C -->|Yes| D[Keep explicit lens]
  C -->|No| E[Show default for direction]
  D --> F[Stop and start again]
  F --> G[Request same lens]
```

- First-time player: the camera shown in the selector survives an ordinary Stop and Start.
- Working musician: an explicitly selected second camera remains targeted after inventory reordering. Starting remains explicit.
- UI/UX designer: a removed choice returns to the available default; an explicit change of front/rear direction still clears the lens choice.

**Portable and browser evidence.** The source test failed on the parent and passed on #531. It observed exact capture constraints, reordered enumeration, removal, explicit direction change, audio disabled and no socket. The complete local controller and actual Chromium layout suite passed 255/255. The [Chromium replay](lens-restart.py) uses two generated video devices and native browser streams. At 390×844, 768×1024 and 1024×768 the parent returned to the default device on restart; #531 retained the second device on 3/3. Each viewport opened and stopped three tracks and captured no audio. The fixture removes only the unsupported facing constraint for virtual cameras; exact device selection reaches the native browser API. No device IDs or images are printed.

The independent [paired Helper replay](helper-restart.cjs) covered three mapped lanes times Stop, mute and end. All nine cases activated only the expected lane in the observed onset, retained the explicit selection, stopped the track and ignored subsequent frames. Stop sent a zero mask. Unexpected track loss closed the simulated connection; actual external receiver cleanup was not observed. These tests establish no physical camera depth, human playing, audio or end-to-end latency result.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080296057) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47080295738). The earlier [#530 installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7374245321) independently selected its published package again, with inner digest `337cc3d5ed361d6ce25f365ef169f324a6da839ae7ed55c77ee529b6a2f8c759`. Acceptance remains 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX closure.
