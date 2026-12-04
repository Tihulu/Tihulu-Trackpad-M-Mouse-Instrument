# Opening an assigned piano from the pinned iOS transport

3 December 2026, Europe/Berlin. Cloud first-sound session. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389677627) · [#546](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/546) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389743838). Head `498566e3847db1f5286e0f786016460820b60df8`, parent #545 `b0056125b05ee2c83050026aa331d5b251d0ca62`, tree `3092cc5da09f31f140f486d3e2ef6650ffd5f0ed`.

The Air stage placed the same camera Start action in the safe-area inset for every mode. In paired touch-only mode the camera assignment predicate always returned false. The actual open action was inside the scrollable performance panel. That panel also rendered camera-tracked key and pedal values, even when a separate piano lease owned the player's touches. Camera validation can fail legitimately on an otherwise playable phone. Enabling the camera Start action would have sent the user down the wrong permission and capture path.

The pinned action now uses the existing open method for manual touch pairing or an already open assigned piano. It enables only with a socket, an assigned piano and a foreground, available owner. The handler checks the current socket grant again. Opening displays the existing UIKit Arm button. The player can still open the touch piano as an alternative to Air playing with a camera-family key assignment. Camera settings and hand/depth/held-key telemetry disappear while using the touch-only surface. The original sensor Start, scoped Stop and withdrawal paths are retained.

```mermaid
stateDiagram-v2
    [*] --> AwaitingKeys
    AwaitingKeys --> Assigned: Mac grants zones
    Assigned --> PianoOpen: Tap Open piano
    PianoOpen --> Playing: Tap Arm piano
    Assigned --> AwaitingKeys: Grant withdrawn
    Playing --> AwaitingKeys: Stop and disconnect
    PianoOpen --> AwaitingKeys: Stop and disconnect
```

[Editable reconstruction](transport.svg) shows the action before and after the assignment arrives. [Action regression](verify-pinned-piano.py) compiles the button's production selection and enabled expressions. Both action and enablement matched 6/16 cases on the parent and 16/16 on the draft. The six baseline successes cover the camera paths. [Open-time regression](verify-piano-open.py) compiles the actual opener with a socket stand-in: 11/11 pass including a changed key grant, closed connection, keys exchanged for a pedal, stale UI, and other busy/inactive owners. These two scripts use an explicit revision argument from the product root and require Swift. The added XCUITest drives the actual screen through Local, Paired Mac, Touch piano, Camera/Air and back to Local on both simulators. It covers the pre-connection route without requesting camera or LAN permissions. A real networked touch performance remains separate.

Exact-head verify.sh passed 1,564 Swift tests. Lexical retrieval hit the target file in 4/4 engine, 3/3 app and 3/3 docs cases. Semantic and hybrid were not measured. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47185286184) · [retrieval passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47185286227) · [iOS simulator](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47185286184/job/144535428150). Hosted product work was still in progress at this entry.

- **First-time player.** The primary action names the assigned instrument. Before connection the screen explains how to obtain keys.
- **Working musician.** Opening can use a newly changed grant. No key is sounded until the separate arm and touch actions. Stop remains reachable in the inset.
- **UI/UX designer.** The touch view avoids displaying released keys derived from an unrelated camera model. Camera controls return when the player switches back to Air.

Release and physical owners keep their previously pinned Mac/Logic queue. No new physical or independent UX acceptance. Ledgers 17/44, 0/12, 0/53.
