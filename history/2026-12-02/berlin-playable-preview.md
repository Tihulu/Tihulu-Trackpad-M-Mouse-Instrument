# Berlin Preview and multi-device playing

On 2 December 2026 the owner requested a playable macOS Preview at 20:00 Europe/Berlin, continued autonomous work after delivery, and reports with separate product and current-work percentages. This entry records the interactive Instrument session coordinated in [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7342433014).

## What the musician does

| Device | Start playing | What reaches the instrument |
| --- | --- | --- |
| USB keyboard and trackpad or Xbox Helper | In Scales & Tuning choose World and the Logic native-sustain receiver. Open its port, select it on a Logic software-instrument track with all channels enabled, run the bundled World Live Scripter before the instrument and attach the Helper to the active World keyboard. | Each note keeps its own cent offset. The master carries the wheel, modulation and pedal. Logic projects the controls onto the tuned voices. Projects with a previously pasted script need the updated receiver. |
| Standard keyboard | Select the physical input in Studio and the displayed channel on Tihulu Keyboard Scale Out in the DAW. Select the same running Standard keyboard as the Helper target. | Notes, keyboard wheel, pedal and attached surface or gamepad controls reach the same track. |
| One or two Xbox controllers | Open Play Setup, choose Gamepad and a playing role, bind each required slot to a connected controller, then select the output and Start. | In the combined drums and Helper preset, drum notes use the Builder port on channel 10. The keyboard route carries the melodic controls. |
| Phone and tablet | Pair the Remote to its Mac assignment. Play opens the assigned pads, piano or controller. The phone keeps release within reach while scrolling. A wide tablet fits two narrow panels beside one another and keeps a wide piano across both. | The host receives assigned control and note events. Releasing controls clears that player's input. |
| Webcam and rear depth camera | In Builder, Air Theremin uses a pinch for the note, horizontal motion for bend and vertical motion for expression. Calibrate with MIDI off. In the native mobile companion use a supported rear depth camera for measured XYZ or Beam notes. | The Mac webcam supplies hand gestures in 2D. The mobile depth instrument maps a calibrated near/far range to notes or controls. Both need real sensor rehearsal. |
| Touch Bar | Play the native strip or its on-screen equivalent. The MIDI-only output displays its port and channel. Use the sustain lock for a deliberate rightward slide and lift inside the target. | The Touch Bar MIDI-only route uses NoSpeaker Touch MIDI Out. The gamepad and surface keyboard attachments above use their explicitly selected keyboard port. |

This routing diagram describes the World Logic preset and the Xbox drums-plus-Helper preset.

```mermaid
flowchart TD
    keyboard["Physical USB keyboard"] --> world["Armed World keyboard"]
    surface["Surface Helper"] --> world
    xbox["Xbox drums and Helper"] -->|Sticks and pedal| world
    xbox -->|Drum buttons| drums["Builder drum track, channel 10"]
    world --> notes["Member notes and cent tuning"]
    world --> expression["Master wheel, modulation and pedal"]
    notes --> receiver["World Live Scripter"]
    expression --> receiver
    receiver --> instrument["Melodic instrument"]
```

In the Mac Builder, expand **Add air instrument**, select **Air Theremin** and use **Add to instrument**. Run the native camera test with MIDI disabled, capture two comfortable endpoint poses under **Calibrate camera range**, stop the test and apply the calibration. The [capture implementation](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/a448016fe36bf13e31c7202d2c47d3900497afa5/studio/Sources/NoSpeakerStudio/BuilderCameraSource.swift) admits at most 15 Vision requests per second and discards late video frames. Physical timing and tracking quality remain part of the rehearsal.

## Source changes and observed failures

- [#488](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/488) introduced phone and tablet playing layouts and camera timestamp fencing. The [first run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46859822873) measured a 109 px sticky toolbar on a 320 px viewport. Sizing the buttons to their labels retained their 44 px hit targets and decreased the toolbar to 101 px. The [six-size Chromium replay](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46861068881) passed with hit testing after scrolling. The same run failed a mobile pinch regression whose synthetic delivery clock moved backwards after a stall.
- Reviewing that failure revealed a second issue in the camera code. Each old, queued image could advance the boundary for recovery. A camera delivering usable frames with a steady lag could then remain silent. Revision `01db477ed52e26c0a487b7802d20f8995e1475b1` associates the boundary with the loss. Two fresh frames can recover tracking. The new replay covers rejection of old images and XYZ and Beam reacquisition with 90 ms simulated delivery lag. The pinch regression models monotonic delivery and a fresh open-then-close gesture.
- [#489](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/489) repairs both ends of explicit neutral delivery. The host could suppress the first central wheel, zero modulation or released pedal. The World Live Scripter could also discard a gain recovery because it assumed the receiving instrument started at full level. The receiver regression reproduced a missing event on all 15 member channels. The host tests exercise all 16 input channels, other owners' controls and failed delivery cleanup. Duplicate master values produce one submission per member until the value changes.
- [#492](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/492) includes #488 and #489. The native Touch Bar previously used only horizontal position to latch a pedal. It now also checks the vertical lift and retires a gesture if its bounds change. Basic keeps the hinge simulator and the full Xbox control map behind separate disclosures. Active hinge output can be stopped with the setup closed. The four controller pickers in Builder and Groups identify already assigned controllers and permit correction of old duplicate selections.
- [#493](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/493) fixes the corresponding Android measured-XYZ stall and the opposite fault in ordinary hand and Beam playing, where buffered observations could reactivate an instrument after tracking loss. Each path requires two observations captured after the loss and retains independent checks on the raw camera clock. The Android Gradle unit tests, both APKs, iOS compilation and the shared tests passed on `a3a753b7c7d3338e8affc9bdcf7b138c1620b563`. The shared run recorded 129 XCTest and 1,524 Swift Testing cases in the main suites.
- [#494](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/494) combines #493 with the [#490 lid performance change](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/490). It also keeps Start and Stop/release outside the scrolling settings in the native Android and iOS Air companions. A large window places setup and playing side by side. A compact phone moves the paired touch piano into view. The Android layout resource check confirmed a fixed transport row, two 48 dp minimum buttons, one compact scroll region and two independent wide scroll regions. iOS groups the optional lens and orientation settings. Android avoids writing unchanged key or percentage labels on each camera poll. Native layout behavior on actual phones and tablets remains open.

## Playing evidence

The [repeatable MIDI replay](world-live-jam-replay.cjs) exercises 512 rounds of 15 simultaneous member voices. Each round keeps one note held while 14 notes release and retrigger under the pedal. It checks attack pitches in cents, exact note-off pitches, physical wheel, modulation, duplicate suppression and controller resets. Against the receiver in #489 and #492 it processed 81,408 inputs, 14,848 attacks, 14,848 matching releases and 46,080 member controller messages. Zero voices remained held in the event sink. This test measures MIDI event behavior. Audible tuning, shaper response, release tails and latency require an actual Logic instrument.

The [native Mac window audit on #493](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46864824062/artifacts/15596116772) recorded 48 window scenarios with zero failures, including 24 full-size window/title-bar checks. For #494 both Android APKs were downloaded and their checksums and embedded source tree `6dfd993df6be996278b26ef9b9a89a905c5808b6` were verified. Their compiled XML contains one compact scroll region, two tablet scroll regions and two 48 dp transport controls outside those regions. The [paired APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040/artifacts/15596775322) and [diagnostic APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040/artifacts/15595198751) record the same revision. Compiled layout inspection and rendered device measurements are distinct evidence.

| Review perspective | Evidence recorded | Next physical check |
| --- | --- | --- |
| First-time player | Basic controller setup exposes binding and output before the full mapping. The Touch Bar shows the DAW input. | Get first sound in a clean Basic session, then in Pro. Confirm the named input on the receiving track. |
| Working musician | Polyphonic event replay, independent pedals, released and restruck voices, stale camera rejection and reacquisition. | Sustain a left-hand note while changing the other notes and moving the wheel and CC1. Listen and measure cents. Check two controllers, trackpad drums and a reconnect with a pedal held. |
| UI/UX designer | Six browser viewport measurements and 167 passing browser checks on the toolbar revision. Actual screen sizes and hardware gestures remain separate. | Check a small phone, tablet rotation, native Touch Bar lift outside the lock and the owner's macOS window size. |

The established fallback is [#487](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7342251603), revision `a7fc10f321d76bd2f49789acb3bf202d038ce3e2`. Its downloaded DMG is 9,937,044 bytes with SHA-256 `181f6581a68acb58eceffecf18f2b20093102d4552f7ac2a3a0f88ef031fa3a0`. The current-work denominator for the integrated candidate is six GitHub jobs including both mobile platforms. The product inventory tracks 17 of 44 accepted, 27 remaining, with 0 of 12 physical/DAW/first-sound criteria and 0 of 53 independent UX findings formally closed. The [product register](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/5458ec6a547aac03cb5270027d222799e0a89096/docs/PRODUCT_ACCEPTANCE.md) defines the scope and evidence for each criterion.

## 12:02 CET playable package

The [pinned #493 installer and package](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343342852) passed all six checks. The independent download matched GitHub's  SHA-256 `48e5da142353a7e1b121d48f3280935fa83eaaa5a3b021a4b2a4460db9977f15`. The DMG measured 9,940,196 bytes, with SHA-256 `b511c95c3865bb4066827d1dba98ca47953d4421f47b8f18807297f7f8c97e76`. Both Git trees matched `5358dc13da7cc8e88a9a8e87b7f3a6b1e1a7b2c4`.

For a quick audition without a DAW, choose a tuning and use **Hear preset scale**. To play an existing Logic session with the physical wheel and surface Helper, select **Logic Scripter + native sustain (Preview)**, choose **Show World MIDI port in DAW**, and use the dedicated **Tihulu World Keyboard Logic Out** on the Logic instrument track with all channels enabled. In Studio use **Copy Logic receiver script**. In the track's MIDI FX open **Scripter → Open Script in Editor**, replace the old script and choose **Run Script**. Start the physical keyboard, then choose **MIDI Helper → Use active World keyboard → Start MIDI Helper**. Move the wheel while holding a chord and return it to centre before lifting the pedal.

A second phase of the MIDI replay exercises a collision that a simple note counter would miss. All 15 voices round to MIDI note 60 but have different cent offsets. Each of 256 rounds releases a different subset in shuffled order while wheel, CC1 and pedal remain active. A release for an unrelated pitch and a duplicate release leave the other voices sounding. Reset releases the remaining voices and returns all three controllers to neutral on all 15 channels. A second Reset is silent. This phase produced 3,840 matched attacks and releases, 23,040 controller messages and zero held voices. Across both phases 18,688 attacks had matching releases.

## 12:18 CET integrated Preview

The [downloaded #494 macOS Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040/artifacts/15597242034) includes the responsive native phone and tablet Air screens and the lid sampling change alongside the fixes in #493. Its six exact-revision checks passed, including both mobile platforms. The [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725039) finished successfully.

| Independently verified item | Result |
| --- | --- |
| Requested revision and embedded checkout | `a448016fe36bf13e31c7202d2c47d3900497afa5` |
| Source and built tree | `6dfd993df6be996278b26ef9b9a89a905c5808b6` |
| GitHub artifact ZIP SHA-256 | `eb32cdb37f1a27fe25a853580ed8479dbfafaa11194a35ad55ceecb64158002d` |
| DMG size and SHA-256 | 9,939,048 bytes, `a8a7f289b6069fcc4575a0b2ad1174824a585ecf60c37aac54b4d8560fde2568` |
| Mac UI | [24 Basic and 24 Pro scenarios](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040/artifacts/15596882569) across Performance, MIDI Helper, Play Setup and Drums. All passed. |
| Remote and shared tests | 167/167 Remote checks, 1,524 main Swift Testing cases and 131 XCTest cases passed. |
| Native mobile packages | Android paired and diagnostic APK payloads verified as above. The [unsigned iOS companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46865725040/artifacts/15597320653) declares both iPhone and iPad and contains the new Start and Stop accessibility identifiers. Its inner ZIP SHA-256 is `f508b6bf14bee024a38c5df2c6d5500977e10ac3525c52fc7dd3ad8f6aba59f6`. |

The 20:00 Berlin delivery can use this package or a later independently verified descendant. #493 is the verified fallback. Product acceptance remains 17/44. B3 and B4 still need the wider accessibility and first-sound walkthroughs, F4 needs actual polyphonic tuning and controller response in a DAW, and H4/I4 need camera, depth and multi-device rehearsal evidence on physical hardware.
