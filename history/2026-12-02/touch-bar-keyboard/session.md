# Play a running keyboard with the Touch Bar

On 2 December in Berlin the owner asked for a playable overnight Mac Preview and continued development of expressive polyphonic keyboard control. The verified [#509 staging record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7358861126) supplied the previous installable build. This entry adds the direct Touch Bar work claimed in [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7358893438).

## Playing decision

A musician can select the already running keyboard from Touch Bar & Tilt. Its five control strips use the player's saved Return on Lift or Keep Last Value behavior. Hold, toggle and slide-lock sustain continue to use the chosen mode. The player can also choose **Use Touch Bar with this keyboard** beside the DAW input in the running keyboard's setup. This action opens the strips and selects the exact session that the player saw. When the input disappears, the strips wait for another explicit selection.

For a first-time user the shortcut avoids hunting for the keyboard output in another page. The musician review pairs sustained microtones and a physical pedal with the bar and another Helper. The interface review keeps the selected port and Release visible, projects a temporary layout with five strips and one sustain control, and restores the player's saved layout on disconnect. Input callbacks drive the binding.

| Action | Expected musical response |
|---|---|
| Sound a chord and move the physical wheel | World retains the individual notes' tuning on member channels. The wheel controls the performance master. Standard uses the armed keyboard channel. |
| Play the strips while holding a note | Bend runs from 0 to 16383 with a center of 8192. Vibrato is CC1, expression CC11, filter CC74 and wah CC4. Receiver assignments determine what the instrument does with each CC. |
| Lift a returning strip while another controller owns the same target | The active owner's value is restored. A second release sends no duplicate edge. |
| Hold the physical pedal and release the bar's sustain | The physical pedal continues to sustain. World Logic restores the actual half-pedal value. Native MPE retains the note until the final local pedal owner lifts. |
| Stop or replace the keyboard during a gesture | The old session retires its owners, both Helper observers can be notified, and the previous finger cannot start the replacement instrument. |

### Route diagram

This diagram reconstructs how the performance controls are routed in the application source.

```mermaid
flowchart TD
    A["Keyboard setup"] --> B["Selected keyboard session"]
    C["Native or on-screen Touch Bar"] --> B
    D["Physical wheel and pedal"] --> B
    F["Trackpad Helper or Xbox"] --> B
    B --> E{"Receiver"}
    E --> G["Standard keyboard channel"]
    E --> H["World Logic master and tuned members"]
    E --> I["Native MPE master and tuned members"]
```

## Source and regression evidence

- [#510](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/510) introduced the shared native/on-screen host adapter at `261b44715346d160fa69a935f70ad55bb98ce401`. The first standalone replay passed 32/48 combinations. Standard rejected Touch Bar as an attached owner on all 16 input channels. Both World receivers passed all 16 channels.
- The correction in `a695cbc35be7333febda57777165d8f689590d6b` enabled the Touch Bar owner on Standard. Three receiver modes now pass all 48 channel combinations, including duplicate suppression, overlapping pedal owners, note release and Stop. A test-only correction in `9057018498efe9278ec8039beb539ce156eec1ae` captures the mutable stop result before a Swift Testing assertion. The 26 Touch Bar profile tests and the cross-receiver regression passed.
- [#511](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/511) adds the direct setup action at `d3ed5a606c44beffa6030e7b1e123c0d4196396a`, tree `7fae364bc716d7262117bb9ee38c84d03493bc91`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46973359437) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46973359355) identify this revision.
- The portable replay below uses the real shared keyboard ingress. The separate Mac receiver fixture uses CoreMIDI and the host methods called by both Studio surfaces. The synthetic direct-contact replay covers the AppKit lift geometry. Physical Touch Bar feel, live Logic audio, end-to-end delay, the owner's intermittent GUI failure and rear depth hardware still need rehearsal. The formal musical inventory is 17/44 (38.6% complete, 61.4% open). The separate physical/DAW/first-sound inventory remains 0/12. The independent UX closure inventory remains 0/53.

Run from the product checkout with `swiftc` available, where `record` points to this archive folder.

```sh
swift build --package-path studio
bin=$(swift build --package-path studio --show-bin-path)
work=$(mktemp -d)
swiftc -I "$bin/Modules" "$record/replay.swift" "$bin"/NoSpeakerCore.build/*.o -o "$work/bar"
"$work/bar"
```

## Studio callback rehearsal on the integrated revision

[The second replay](ui-replay.py) compiles the control, pedal, attach, lift and release methods from the checked-out Studio controller and native keyboard host against the real shared core. The transport, clockless session replacement, AppKit views and disconnected legacy endpoints are in-memory fixtures. Across 48 receiver/channel combinations the bar kept a native slide lock after the on-screen pedal lifted. Focus release preserved the held keyboard note and the other Helper's pitch wheel. Stale input emitted zero messages through the replacement session or the standalone MIDI source. Explicit rebind resumed 14-bit bend. An additional 98,304 unchanged vibrato samples generated zero duplicate MIDI writes. Physical hardware latency is still open.

The local suite on the exact #511 revision passed 1,534 Swift Testing and 133 XCTest cases (1,667/1,667). All 168 browser tests, 11 contact replay cases and 10 lexical retrieval queries passed. [Progress record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7359212631)

```sh
python3 "$record/ui-replay.py" . "$bin"
```

## Verified overnight Preview

[Mac DMG and pinned one-line installation](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7359568929) are available for #511 after 6/6 hosted checks. The independently downloaded 9860232-byte archive SHA-256 is `353159eb1c9ae38d05cb95def7a4469f0ff57e763d47af4e3c75f3802218ff5a`. The 10010399-byte inner image SHA-256 is `b6e4107b1a86071e4ab6425be0a26504f991a06975385049419ade9bdbadc1dc`. The actual pinned installer selected run `46973359437` and artifact `15656373009`. The build validated the signature from the mounted DMG. The Mac CoreMIDI keyboard observer, 48/48 native window cases, 8/8 Android phone/tablet viewports and iPhone/iPad rotation and text sizing passed. Both APKs and the unsigned iOS companion matched this checkout and their declared checksums.

The 03:00 Berlin delivery has this build available with #509 as fallback. Subsequent work found that an invalid rear depth range in #511 could consume the iOS pairing invitation. Enter valid near/far bounds and a control axis for a controller role before connecting in this Preview. [#512](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/512) keeps the invitation editable and raises the local pairing matrix from 9/18 to 18/18. [Rear camera engineering record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/220ba122dec345f6d6a4dd6240c570ca539cb289/history/2026-12-02/xyz-pairing-recovery/session.md)
