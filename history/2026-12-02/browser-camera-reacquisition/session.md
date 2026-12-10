# Retired camera callbacks after explicit reacquisition

2 December 2026, Europe/Berlin. Cloud rehearsal of the paired browser camera Helper in [integrated #501](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/501), `a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c`. The [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7351993046) covers the browser only. Prior coverage exercised mute, stale frames and explicit stop individually. The added cases retain the old track and video callbacks across a successful restart on the same connection.

Run `sh run.sh /path/to/product-git-repo` from this archive folder with Node.js. The runner reads the pinned Swift-embedded browser script and its original DOM/socket fixture directly from Git into a temporary directory. It adds four cases there. No new camera engine or product change was needed.

| Event from current track | Activation ACK pending | Activation ACK received |
|---|---|---|
| mute | passed | passed |
| ended | passed | passed |

All cases enabled three Helper lanes. Motion sent mask 7; explicit Stop sent mask 0. After its ACK, an explicit restart acquired a second track. Its first frame with a restarted media clock caused no onset. An old video callback, ended notification and mute notification left the second track live, the connection open and the new callback installed. Fresh motion on the second track sent mask 7. A real-time **simulated event** on that current track closed the client socket, detached its message handler and stopped the replacement track. No further control packet appeared after another callback and 500 ms of simulated time. Abrupt loss did not send a final neutral packet; host-side cleanup is required. The core suite separately contains `pedalboardWatchdogReleasesEvenWithOtherTraffic`. This client replay does not observe an end-to-end neutral MIDI value or prove the release deadline.

```mermaid
flowchart TD
    A["Three active lanes"] --> B["Explicit Stop and neutral ACK"]
    B --> C["Restart with new track"]
    C --> D["Old callback or track event"]
    D --> E["Replacement keeps playing"]
    E --> F["Current track mutes or ends"]
    F --> G["Socket closed; host cleanup pending"]
```

All 170 browser harness cases passed (166 existing plus four new). A temporary source mutation removed the epoch check in the ended callback; all four new cases failed because the retired track closed the current socket. The unmodified pinned source passed again. The product and archive have independent revisions.

First-time player: the tested restart requires an explicit Start. Working musician: stale capture events left the replacement Helper active. UI/UX designer: the fixture establishes control state and protocol events; discoverability of the reconnect message requires a real screen. Device motion latency, physical hand tracking, thermal behavior, receiver MIDI and audible release remain open. Local mobile/Mac testers own that evidence under the existing pinned rehearsal. No extra physical request.

Product verification: [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256) 3 required and 2 experimental jobs passed; [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211542) 1 required passed. No skipped experimental jobs. Fresh [Preview download](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/artifacts/15618767148) had 9,950,917 inner DMG bytes, SHA-256 `5c397c7357a7e6fb32415b34364599652faf350145ff94b5a570af2b4f1c7b81`. Manifest head/checkout matched #501, tree `3e0cb762386d8e2420b621a2d819ee9c66c60243`, run 46904211256 attempt 1. [Staged installer and fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7349899675). Overall 17/44, physical/DAW/first sound 0/12, independent UX findings 0/53, all unchanged.
