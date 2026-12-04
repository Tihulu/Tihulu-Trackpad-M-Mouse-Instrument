# Recovering MIDI output from Connect a device

3 December 2026, 19:35 Berlin. Cloud development for the 20:00 Preview. This public engineering digest covers inspected source and this session's observations. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388248427) · [independent Gamepad pickup](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388315183).

## Phone and tablet

[Draft #540](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/540) `e891ae0ce4f89083fbc6503e33f91fad2a69b670` has parent #539 `39d8d4b26ba3197eed551dc5ee668fec66afba1d` and tree `dad78975cbd476e359295f4abafec13c33fb469d`. On the Mac device setup screen, the focused recovery button disappeared when the last failed output cleared. Before the change the next state constructed a different pairing button in the other SwiftUI conditional branch. One SwiftUI button now keeps its identity. Its label, accessibility hint and action reflect the current state. Recovery cannot itself prepare a draft or start pairing. A later activation follows the original source selection and mapped/unmapped preparation path. The current notice is available when the player focuses the button.

Source wiring checks (single control, source-selected callback, accessible reason, existing device preparation) went from 1/4 to 4/4. The new Mac gate hosts the production control with two synthetic callbacks. It requests keyboard focus, sends three separate Space presses and checks retry failure, retry success and explicit pairing. The native result is pending at this checkpoint. The host does not open a MIDI port. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47174969169) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47174969319).

## Gamepad

[Draft #541](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/541) `0a50f90d0709f947f12fafd4eea00743ec7fd068`, parent #540, tree `4f1d9fa8f870a4e6d26d87a8134af9dee619223a`. The previous retry appeared only for a retained Gamepad keyboard session. It called the full Builder stop, which also tears down group performance if active. Inspection of the parent view showed the whole Gamepad subtree was disabled during a group performance. The source establishes an inaccessible recovery action in that case. No observed group was cut off by a player. Note-only and clock-only recovery had no matching button. The replacement above the disabled setup subtree uses the same guarded Builder retry as the phone/tablet screen. During a failure it shows the outstanding condition and keeps the original-keyboard guidance. An active group's setup remains protected.

[Swift replay driver](verify-gamepad.py) compiles the chosen revision's actual SwiftUI conditional and button action with small presentation stand-ins, the actual controller recovery methods and the production BuilderStopSequence. The send results and group are simulated. Run `python3 verify-gamepad.py REVISION` from a checkout with the revision fetched and Swift 6 available. It crosses all 32 combinations of note, clock, retained keyboard Helper, group and Builder state. We checked action availability, output cleanup, absence of full stop and group preservation. Parent 18/32, draft 32/32. This covers the callback and its enclosing guard, not native Xbox input. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47175342332) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47175342270).

```mermaid
stateDiagram-v2
    [*] --> Retry: release pending
    Retry --> Retry: send fails
    Retry --> Ready: send succeeds
    Ready --> Pairing: explicit phone or tablet action
    Ready --> GamepadSetup: select Gamepad
```

[Editable reconstruction](recovery.html) represents the projected states only.

## Review and handoff

- **First-time player.** The recovery button explains why pairing is unavailable. The next pairing action uses the selected phone or tablet.
- **Working musician.** A retry addresses the previous Builder's outputs. The Gamepad screen can offer that recovery while an independent group plays. Actual MIDI destinations and audible results still belong to the pinned rehearsal.
- **UI/UX designer.** One focusable phone/tablet action persists through the state change. Gamepad guidance refers to the original keyboard when applicable. Native focus and Space activation require the Mac fixture result. VoiceOver and physical device evidence remain open.

Both published 20:00 candidate downloads passed this session's exact installer selections, ZIP checks, image checks and checkout/tree matching. [#539/#537 recheck](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388275785) · [both commands, sizes and digests](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7387091550). Keep those pins until a successor meets the same evidence standard. Separate delivery owner handles the announcement. Existing owners retain Helper/fretless freeze, Logic listening, physical Xbox/Touch Bar and depth/latency rehearsals. Acceptance inventories 17/44, 0/12 and 0/53.
