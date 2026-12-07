# Tihulu Mac Studio device implementation

The reference is the integrated Mac Preview at [a41b4ef](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812/studio/Sources). Mac Studio opens its actual SwiftUI device editor inside the companion. The web workspaces provide direct performance controls and portable setups.

| Device workspace | Playable web implementation | Original editor opened in the Mac companion |
| --- | --- | --- |
| Trackpad | Fretted and fretless melody, scale keyboard, guitar and fretless strings, chord pads, editable drum grid or strips, per-touch Y vibrato, finger or click gates, velocity selection, MIDI or built-in sound, motor routing on supported hardware | Touch Instrument with Trackpad selected. The original TouchInstrumentService, SurfaceMusicRouting, pressure selection, capture settings, haptic player and all its routing options run here. |
| Magic Mouse | Independent instrument and hardware role, orientation, contact size, click gates, fixed MIDI channel, sustain and dynamics, optional routing to the Force Touch actuator | Touch Instrument with Magic Mouse selected. Per-surface configuration and original multi-device and DAW sustain policies remain available in the native workspace. |
| MIDI Helper | Separate Trackpad and Mouse mappings, X/Y/contact size/click pressure, relative reference/gain/smoothing, hold and lock, threshold gestures, hybrid and wah presets, MIDI input and output | MIDI Helper. The original native relative host, acquisition rules, keyboard attachments, receiver bend range, channel-level routing, audit and diagnostics run in the Swift editor. |
| Lid pedal | Two-point calibration, continuous and switch pedals, hold or latch, invert, three curves and four smoothing choices, wah CC4, filter CC74, expression CC11, vibrato CC1, pitch bend, sustain or custom CC, live and simulated angles | Touch Bar & Tilt, including the original HID and manual handoff behaviour, simulator and neutral controls. |
| Touch Bar | Eight assignment slots, or ordered piano/chord/continuous zones plus assignable synth controllers. Fixed or shared channels, per-zone lift policies, profiles and a direct-touch keyboard/strip when hosted by the companion | Touch Bar & Tilt with the original AppKit responder, dedicated MIDI source, Logic routing/reservation and native profiles. See [Touch Bar implementation](./TOUCH_BAR_PARITY.md). |

## Signal flow

Browser pointers, keyboard events and native contact frames feed the same surface settings and pitched-note ownership logic. A finger owns its voices until release. Moving, re-routing, stopping or losing capture releases the appropriate owners. Web Audio and MIDI have separately selectable destinations. Per-note MIDI tuning uses member channels. Fixed standard MIDI channels allow the two physical surfaces to route independently. The companion has a CoreMIDI source for DAW input, independent of browser Web MIDI support.

The Mac companion accepts device commands from the foreground official Mac Studio document. It reports real device availability and receives editable Touch Bar layouts. Raw contact size, an attributed click and available click pressure are separate inputs. Musical haptics use the pinned Mac renderer and the compatible trackpad actuator. Lid samples are timestamped and filtered. Web and original SwiftUI windows hand off capture before taking control of a device.

## Build and verification

The companion source archive includes the actuator renderer, native bridge, CoreMIDI integration fixture and a build script. The script fetches the pinned Mac Preview and builds the original editor as an in-process dynamic library. Its views and controllers are compiled from that revision. The adapter supplies the selected landing page, window lifecycle and keyboard stop handling. The web player and the original editor retain their respective setup formats.

Browser rehearsals measure Web Audio output and exercise the MIDI protocol with controlled ports. Native CI builds the downloadable source, exercises virtual CoreMIDI endpoints, tests haptic synthesis and opens the five routes in the compiled SwiftUI editor. Per-model sensor reports, actual actuator strength, Magic Mouse contact tracking and physical Touch Bar response require the corresponding Mac hardware.
