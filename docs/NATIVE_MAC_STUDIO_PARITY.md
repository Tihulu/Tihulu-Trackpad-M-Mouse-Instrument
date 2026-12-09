# Tihulu Instrument native Mac Studio preview

Play Setup is the default starting screen in the Mac Preview. It opens the four native instrument rooms and the existing trackpad, Magic Mouse, Touch Bar, helper and lid controls. Find custom assignments, pairing and instrument groups in **Connections & mappings**. **Performance** continues to manage saved workspaces, running sessions and Stage. This preview retains the existing instrument identities and preferences.

| Play Setup room | Native performance path | Other controls available |
| --- | --- | --- |
| Pocket Studio | Choose a phone or tablet and a note, drum or pedal surface. Open its connection controls to pair the matching Mac-hosted remote. Edit the shared 16-step drum machine locally or receive Pocket MIDI for trackpad haptics. | The full Pocket instrument has its own mixer, trackpad and additional playing surfaces. The paired MIDI receiver and the Mac-hosted controller use different invitations. |
| Hand Studio | Native Vision tracking offers pinch note, air theremin and wah, input monitoring and its own MIDI output. Change the root, MIDI channel and camera before starting. The position display uses derived coordinates. | Open the full Hand instrument for finger chords, two-pen drums, song presets, built-in instruments and its existing virtual MIDI output. |
| Gamepad Studio | Choose melody, drum kit or expression/pedals, inspect the controller map, bind a controller and select MIDI, trackpad haptics or input monitoring according to the role. | The full Gamepad instrument retains four-player arrangements, its mixer and sequencers. Live Routes retains its separate four-button trackpad test. |
| Scale Piano | Play and slide across the native keys, choose classical, jazz or world tuning, and route the manual to built-in sound or MIDI. The physical-keyboard editor remains separate. | The full Scale Piano retains its instrument bank and its published playing modes. |


The Pocket **MIDI panel** includes Mellotron tape textures, strings, winds, brass, keyboards, plucked strings and synth controls. Each knob has its own starting-value button. The built-in Mellotron layers use synthesized flute, string and choir timbres.

For **Follow DAW instrument**, select the MIDI return input in the full Pocket Mixer. A General MIDI Program Change chooses the matching control family on that MIDI channel. The compact Mac panel follows the same explicitly selected return input. With a paired Pocket phone, the receiver sends its detected set to the phone when follow mode is selected. Choose **Receiver instrument set** in the receiver's Mixer to supply a set manually. Map the controls marked **MIDI Learn** to the receiving instrument's parameters.


## Play together on the Swift Stage

Open **Play Setup → Open Stage → Swift instruments**. **All four** shows the phone, camera, gamepad and piano in one window. Drag either divider to resize the panels. The button in an instrument header expands it. Choose **All four** to return to the split. **Original Stage** opens the layout with the complete Hand and Gamepad editors. Stage remembers the chosen layout. Existing saved Stage views and split sizes start in Original Stage when first opened in this build.

Use the window button on a Play Setup card, or **Studio → Instrument windows**, for a separate native editor. Opening the same room again brings its existing window forward. Stage and detached windows share their input sessions and Pocket drum pattern. Changing focus releases the Scale Piano keys that were held in that window and keeps its MIDI port available. Closing a detached native input editor while the main workspace is open leaves its session available under **Performance → Live sessions**. Stop a room there or use its own Stop button. **Panic Stop** releases all sessions.

| Swift instrument | Receiving track in a DAW |
| --- | --- |
| Hand Studio | Select **TIHULU Native Hand Studio** and the channel chosen in the room. |
| Gamepad Studio | Select **TIHULU Native Gamepad Studio**. Melody uses channel 4, Drum kit uses channel 10 and Expression & pedals uses the selected channel. |
| Pocket Studio phone surface | Select **TIHULU Instrument Builder** for its paired notes or controls. The separate Pocket-to-trackpad route receives on **TIHULU Pocket Haptics**. |
| Scale Piano | Select **Tihulu Scale Piano Out** and receive channels 2 through 9 for independently tuned voices. |

DAW projects that received the earlier Hand or Gamepad quick presets on **TIHULU Instrument Builder** need their track inputs updated to the new names above. Existing Custom mappings keep their Builder port. Start the desired rooms explicitly. Hand, Gamepad and Pocket can send MIDI at the same time. A dedicated port for each input allows two parts to hold the same note and release it independently at the source. Selecting all MIDI inputs in the DAW can combine those parts on the receiving track.

For Xbox-to-trackpad playing, choose **Gamepad Studio → Melody → Controller 1 → Trackpad haptics → Start controller**. Rest a finger on the selected trackpad, then press and release A. **Test trackpad** auditions the output on the same route. The status distinguishes a MIDI input, a successful driver write, and the result of a test pulse. Use the **Master level** control if the output is muted. The same Xbox can be owned by only one of Gamepad Studio and the dedicated Xbox Live Route at a time. The independent Pocket haptic input can share the trackpad with Gamepad Studio.

Custom mappings and Performance Groups still have their own start/stop controls and report when another session owns their inputs. Verify real hardware, latency and DAW behavior on the target Mac.


| Area | What to keep playable | How to check the candidate |
| --- | --- | --- |
| Trackpad & Magic Mouse | Independent device assignments, note and drum surfaces, chords, fretted and fretless strings, multitouch, pressure and contact thresholds, capture, MIDI/MPE and local haptics. Magic Mouse supplies input. The selected compatible trackpad supplies vibration. | From **Mac Studio → Trackpad & Magic Mouse**, open a saved setup. Play and lift notes on both surfaces. Compare their channels, pitches, sustain and sensitivity in the old and new build. |
| Trackpad haptics | Live MIDI input, MIDI-file playback, Audio File, Voice and system audio through Trackpad Speaker. Keep input selection, conversion profiles, master level, stop and reconnect controls. | Test a live MIDI input, a `.mid` file, an audio file, a spoken phrase and system audio individually. Compare the existing editors and test the motor on a supported device. |
| MIDI Helper, lid and Touch Bar | Sustain gestures and keyboard routing, lid angle as a pedal or expression source, native and on-screen Touch Bar controls and profiles. Each retains its own start and stop procedure. | Exercise sustain with fixed keyboard velocity. Release one pedal while the other is held. Test the hinge probe and physical Touch Bar where fitted. Record tests of the simulator and on-screen controls separately. |
| Pocket Studio | The phone keeps its existing performance surfaces, mixer and paired MIDI receiver. A Mac browser with Web MIDI can direct its receiver output to **TIHULU Pocket Haptics** while the new Swift route is enabled. | From **Live Routes**, pair the phone, play a part set to MIDI or Both, and hold a note. Test releasing the note on the phone, normal receiver disconnection, and **Stop Pocket input** on the Mac. Verify recovery after suspending or abruptly closing the receiver. |
| Gamepad Studio | Keep the full instrument, custom mappings, pedals, XY controls and existing routing. The independent native Xbox route gives the four face buttons a playable note layout through the Mac motor. | Choose the controller in **Live Routes**, hold A before enabling, then release and press it. Only the new press should sound. Check all four buttons, disconnect while held, and pair again. Test existing pedal and custom presets in their original editor. |
| Hand Studio | Keep camera choice, neutral calibration, tracking, expression and existing MIDI, drum and performance modes. The Mac preview packages the existing camera instrument and hosts it in WebKit. | Compare the same musical preset on the published camera page and in the Mac bundle. Test camera permissions, rotation and overlay alignment with different aspect ratios. Record both revisions. |
| Scale Piano and composition | Preserve the published Scale Piano and all existing native tuning, scale practice, chord pads, note/drum sequencers, patterns and MIDI export. Native Scales & Tuning and the standalone Scale Piano have distinct feature sets. | Load an existing scale, tuning and sequence. Compare pitch and exported MIDI. Review the standalone key layout, presets, input and outputs before moving any of its controls into Swift. |
| Workspaces, devices and support | Keep all previous sidebar destinations and stored mode identifiers, Basic/Pro, Play Setup, Performance, Logic routing, diagnostics, capture recovery and Panic. Hand and Gamepad retain their existing dock/detach controls and background-play preferences. | Reopen a workspace saved by the earlier build. Switch between native editors during a held note, change window focus and check the background-play preference for each detached instrument. |

## Read the route while playing

- Select the Xbox or Pocket card to inspect that source. Enabling the input starts its session. A single paired controller is selected automatically. Choosing another card leaves both armed inputs running.
- **Last input** reports a note-on from the source, including the button when available, MIDI pitch, channel and input count. **Trackpad driver** records whether a non-silent performance frame from this source has reached a successful driver call during the current session. A test pulse has its own result. Neither field measures physical vibration.
- If a valid note has arrived but you feel nothing, release held notes and use **Test trackpad**. The test uses the current route and master gain. If the engine is occupied, follow the status for the named instrument. A zero master gain mutes both notes and tests. Record whether the Mac trackpad under your finger actually vibrates.
- **MIDI / Logic** separates outgoing notes for a DAW from incoming notes for the trackpad. Check the port first. A MIDI channel (1 through 16) addresses a part on the chosen connection.

## Cross-device session

Pocket note velocity drives the attack. The trackpad route handles note on/off, CC64 sustain, CC7 volume, CC11 expression and pitch bend. For hand camera or tilt, hold a test note and map an axis to expression or pitch bend. CC1 vibrato and CC74 filter remain available to MIDI instruments that respond to them. A/B/X/Y on the controller play notes 60/62/64/67 on the Mac trackpad.

1. Begin with a compatible Force Touch trackpad, a connected Xbox-compatible controller and a working Pocket MIDI receiver. Select the correct MIDI destination in the receiver. Record Mac, macOS, controller, phone/browser, trackpad and candidate commit.
2. Arm Pocket and controller separately. Hold different pitches from both and verify that both are felt. Release one while continuing the other. Repeat on the same pitch and with the phone's sustain pedal down.
3. Stop Pocket, then reconnect it while holding the controller note. Repeat with a controller disconnect and a sustained phone note. Check that a held controller button on reconnection needs a fresh press. Test **Stop both inputs**, Panic, and an unplugged external trackpad. Listen and feel for lingering or replayed notes.
4. Change native sections, resize the Stage, detach and redock Hand and Gamepad, and open the separate Live Routes window. Confirm that each instrument has a single owner, positions restore after reopening, and the background-play settings work. Record the actual output alongside any on-screen activity.
5. Test Pocket's receiver losing the network independently of stopping the input on the Mac. A Pocket note expires 30 seconds after its attack or latest retrigger, including a deliberately sustained note. A missing sustain-pedal release also expires 30 seconds after the latest pedal-down message on that MIDI channel. Verify that pressing and releasing a new key after the timeout works and that unrelated held keys follow their own deadlines.

## Remaining migration work

The two cross-device inputs in this preview produce **trackpad haptics**. Xbox controller rumble, an in-app Swift Pocket receiver replacing the browser handoff, and a complete Swift port of all four published instruments still need separate implementation or evidence. The Pocket Stage pane operates the Mac input and the phone plays the part. The Scale Piano pane includes the native manual and opens the physical-keyboard editor. Compare the four original instruments' settings, presets, MIDI behavior and interactions before retiring any existing surface. The new shell and route controls use English first and provide a Turkish option. Translating the inherited editors and testing the Stage with physical devices remain open.

Source-level compatibility and mocked output tests cover routing and ownership. Physically playable output, latency, supported devices and behavior on transport failure require the device checks above. The broader acceptance ledger also records device- and mode-specific gaps. [Instrument surface inventory](../studio/docs/INSTRUMENT_SURFACE_PARITY_R66.md) · [Mac hardware acceptance](../studio/docs/MAC_HARDWARE_ACCEPTANCE.md) · [Reported performance regressions](REPORTED_PERFORMANCE_REGRESSIONS.md) · [Workspace presets](../studio/docs/WORKSPACE_PRESETS.md)
