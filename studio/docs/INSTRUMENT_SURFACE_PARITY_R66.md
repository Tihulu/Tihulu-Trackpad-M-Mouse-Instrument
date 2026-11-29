# Instrument surface and device parity — R66 scope ledger

This ledger preserves the wide product scope. A model, preview, or test is not proof of a physically usable instrument. Basic/Pro are presentation density only; both retain the same configuration, consent, cleanup and routing rules.

## Surface contracts

| Layout | Required behavior | R66 disposition |
| --- | --- | --- |
| Note strips | Scale/root/range, note width, visible held zones; polyphony | Improved guide; physical validation pending |
| Piano | True black/white 2D hit geometry including overlaps; chromatic, scale highlight, lock or hide outside scale; octave/range | Scale editor/live piano work exists in earlier rounds; physical Touch surface piano geometry and parity not accepted |
| Fretted strings | Independent string tunings and fret divisions; standard/custom/open tunings, 12/24/53 EDO and custom cents | Existing string editor and map; physical tests pending |
| Fretless strings | Continuous X pitch, Y string; per-note bend/MPE, vibrato | Existing mode; physical receiver tests pending |
| Fretless melodic | Continuous pitch with reference guides, configurable span | Existing mode; physical tests pending |
| Drums | Ready GM kit, 8/12/16 pads, add/reposition/reassign each pad, custom percussion and kit presets | Fixed GM layout and separate Custom Surface designer exist; integrated per-pad drum editor and device parity outstanding |
| Chord pads | Auto scale/root/voicing, manual named chord or 1–8 custom notes, inversion, latch or gate, arpeggiation | R66 named 12-TET voicing assignments; Basic/Pro disclosure; physical held-contact mode has separate gate/route behavior |
| Hybrid custom surfaces | Combine notes, drum/chord pads and helpers, editable geometry, independent device/route | Existing offline designer and native dedicated outputs; mobile/tuning parity and physical acceptance outstanding |

Do not label a visual piano as a physical piano unless both renderer and hit-test use the same geometry. Do not silently approximate microtonal tuning; route MPE or explicit user-authorized approximation. Preserve pad assignments when switching scales unless the user explicitly resets them.

## Devices and roles
- Trackpad / Magic Mouse: independent instrument/route, pressure/contact-size sustain, multitouch, velocity, vibrato, pitch bend, cursor capture, Escape/Panic; Magic Mouse has no Trackpad haptic motor.
- Touch Bar / lid: configurable notes, chords, synth controls, XY/tilt helpers; availability depends on hardware.
- Phone / tablet: native iOS/Android and browser LAN pairing; piano/drum/chord/pedal/XY, gyro/accelerometer, camera, front/back, zoom, LiDAR when supported; dual-phone air sticks; Bluetooth/Wi-Fi, multi-peer and party jam.
- Camera: hand XY/XYZ, D-beam, gesture-to-pedal/bend/expression; relative and absolute start, current DAW value, calibration, reacquisition, left/right hands and camera-independent pairing.
- Xbox / controllers: multiple controllers, joysticks XY, button notes/chords, pedals, toggle/hold, mapping and haptics.
- USB MIDI keyboard: scale remap, preserve physical keys, lock/unlock or allow outside scale; jazz learning and microtonal/MPE routes.
- Instrument Groups: instrument + helpers assigned to independent DAW tracks/ports; ready presets, editable roles, visual patchbay, jam and remote fail-closed behavior.
- Compose: note/drum sequencer, arpeggiator, bass grooves/solo riffs, MIDI export, ready patterns, scale-aware editing; Voice/Text and downloadable language models, native voice fallback.
- Local/DAW output: haptics, MIDI or both where supported; Logic/GarageBand guidance, pedal release and pitch reset, no stranded notes or silent port/channel changes.

## Recurring three-perspective acceptance
UI/UX: readable active/disabled states, Basic immediately playable, Pro advanced but discoverable; no clipped controls; keyboard/VoiceOver; no color-only states; clear input versus output.
Musician: test fast notes, chords, inversions, slides, sustained notes, drum retriggers, physical routing, latency and simultaneous sources; do not substitute preview for MIDI evidence.
First-time user: choose instrument, device and output without MIDI jargon; safe pairing and unavailable capability explanation; obvious start/stop and Panic.

## Release constraints
Never activate hardware or send notes when switching UI density or drafting a configuration. Release owned notes/pedal/bends before route or mode changes. Keep frozen performance settings distinct from editable drafts. Stable remains HOLD until exact candidate CI, physical Mac/Logic/mobile/controller/camera validation and regression checks pass. R66 does not claim this scope is complete.
