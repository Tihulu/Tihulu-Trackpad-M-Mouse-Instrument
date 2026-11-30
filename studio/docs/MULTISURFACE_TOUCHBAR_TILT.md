# Multi-surface performance, Touch Bar and screen tilt

This experimental development branch extends **Tihulu Trackpad & M. Mouse Instrument** with independently running surfaces.

## Independent performances

- **Trackpad instrument + Magic Mouse helper:** in **Touch Instrument** choose Trackpad as the selected surface, configure the MIDI destination or haptic output, then Start. Go to **MIDI Helper**, select Magic Mouse and Start. The Instrument is intentionally preserved on navigation, and the shared native multitouch monitoring callback distributes Trackpad and Mouse frames independently.
- **Magic Mouse instrument + Trackpad helper:** reverse the surface selections and repeat.
- Touch Instrument and MIDI Helper have their own Stop buttons; both are also available in the top transport bar while active. Switching between Voice/Sequencer/MIDI/Diagnostics screens does not implicitly stop a performance.
- The shared native listener owns the single hardware callback; no competing callbacks are registered on the same device. Device sampling/pressure comes from private MultitouchSupport APIs and must be validated on the user's actual Mac.
- The output destination, MPE base channel and helper target channel are configurable. For a Touch Bar to modify the same Logic instrument, set the Touch Bar's MIDI channel to the active target channel. Beware standard per-channel pitch bend affects all notes on that channel; for per-note pitch bend use an MPE instrument and compatible channel routing.

## Magic Mouse orientation

Use the global **Mouse Axis** picker to select **Horizontal** or **Vertical**. Vertical rotates gesture coordinates 90° (X becomes Y; Y becomes 1−X). This is applied across instrument, fretless and helper mappings; Trackpad coordinates do not change. The choice is stored locally.

## Physical Touch Bar

On Macs that actually have an Apple Touch Bar, the optional native AppKit bar exposes a configurable set of zones:
- 8 fretted note pads
- Fretless Glide / pitch-bend slider
- Vibrato CC1
- Expression CC11
- Sustain CC64 (Hold or Toggle)
- Filter Cutoff CC74

Use **Touch Bar & Tilt** to select zones, reorder them, choose MIDI channel and set sustain mode. A functional **on-screen equivalent** is always available, including on Macs without a physical Touch Bar. Native controls are subject to AppKit/focus behavior; Mac hardware acceptance is required before claiming fully simultaneous polyphony and hold/release fidelity.

## Lid angle / hinge mapping

The **Screen hinge as an instrument** panel has both a *manual angle simulator* and an opt-in **Live Hinge Angle Sensor (Experimental)** switch. When explicitly enabled, the app looks only for the Apple HID sensor signature reported by the open-source LidAngleSensor project, validates the feature report, and samples angle updates while active. It maps a calibrated 5°–175° reading to CC74, CC11, CC1 or pitch bend. If the sensor is absent or unsupported, no device is retained, monitoring stays OFF, and the manual simulator remains available. No Apple-supported public API provides a reliable lid angle on every Mac; a true-hardware PASS requires real-device validation.

Ideas for future expressive presets (not yet implemented):
- Open the screen gently to swell filter cutoff or expression, with a 50°–135° calibrated range
- Slow incline for crescendo / tempo nudge
- Short hinge motion for vibrato depth, with dead zone and smoothing
- Hold a Touch Bar sustain pad while moving the hinge for aftertouch-style modulation

Never operate a lid near closed positions where macOS may sleep. Do not automate mechanical lid motion or override power-management safeguards.

## Hardware acceptance

1. Trackpad Instrument started, Mouse Helper started, Logic receives both MIDI notes and CC messages concurrently; switch to Voice and back without either stopping.
2. Reverse Trackpad/Mouse roles and repeat. Stop one mode and verify the other still produces output.
3. Rotate Mouse Axis while touching and confirm vertical controls change in the specified direction; restore Horizontal.
4. On a Touch Bar-equipped Mac, reorder three zones (Vibrato, Sustain, Pitch Bend) and verify all appear and affect the intended Logic channel. Confirm hold and toggle both release CC64.
5. On a Touch Bar-less Mac, use the on-screen strip and validate note-on/note-off and slider control.
6. Test hinge simulator in all mappings, then explicitly enable Live Hinge Angle Sensor. If the Mac exposes a usable sensor, confirm actual angle updates and MIDI targets. On unsupported Macs confirm an explicit unavailability message, no automatic polling, and continued simulator operation. Do not claim hardware compatibility without a reproduced test.
7. Confirm Global Capture's emergency release remains available throughout the tests, even when another app is in front.
8. Log any CoreMIDI OSStatus -2, macOS event-tap timeout, or physical touch preview interruption and block stability claims until tested.

## Rollback

The stable v0.2.2 DMG remains available from Releases. This feature is developed in an unmerged branch until macOS Swift CI and hands-on hardware QA establish a compatible build.

## Hinge sensor attribution

The optional HID probe uses the sensor identification and feature-report mapping documented by [LidAngleSensor by Sam Gold](https://github.com/samhenrigold/LidAngleSensor), Apache-2.0. The adapter is an independently simplified, read-only implementation and does not copy the upstream application's UI or audio engine. Device-specific compatibility claims are not inherited from that project. Review its license and research before redistribution of derived code.

## Hold / Slide to Lock sustain contract
For rectangular on-screen performance sustain controls, momentary press activates, ordinary release deactivates, deliberate rightward drag from the main button into the lock area followed by release latches, and pressing again unlocks. A tap on the lock area alone does not latch. Use distinct accessible state, scoped cancellation, no stale gesture after Stop/Panic/profile replacement. New Touch Bar profiles default to this mode; saved Hold and Toggle profiles remain compatible. First increment: shared owner-aware core and Mac on-screen Touch Bar; physical native Touch Bar remains momentary in this mode pending native drag acceptance, without releasing the screen latch. Physical Trackpad/Magic Mouse helper gesture modes, external pedals, configuration enable switches and existing CC64 ownership are unchanged. Future native mobile piano, dedicated pedalboard, web and Builder button controls use the same semantic contract after platform-specific ownership and cancellation verification. No automatic live mobile sustain or new shared-channel output.

Touch Bar layout shortcuts (Piano, Helper, Chords, Fretless, Hybrid) replace only the selected ordered zones. Existing profile settings are preserved. Optional 2–13 key count defaults to eight for older saved profiles and feeds both native tap segments and on-screen hold keys. Native AppKit customization may override default ordering; physical capacity and layout acceptance remain device tests. The on-screen slide-lock control uses a compact 146 × 34 pt target. Arbitrary zone widths, drum pads and expanded tuning are not activated by these changes.

## Custom synth parameter bank
Each Touch Bar profile now stores up to eight validated named custom MIDI CC controls, including knob, slider and switch styles, independent range and explicit reset value. Conventional suggestions are filtered by existing HelperCCPolicy; custom assignments must pass the same policy. CC1/4/11/74 and pedal, bank, data-entry, selector and channel-mode commands are excluded to avoid existing built-in owner collisions and unsafe generic writes. Control list order is independent of fixed zones; native AppKit identifiers use stable UUIDs. Named profiles retain this bank. Standard legacy MIDI must already be explicitly running; no automatic start, haptic or MPE activation. Values use the existing Touch Bar continuous owner arbitration; higher-priority owners may take precedence. Stop and replacement use existing scoped cleanup with the configured neutral value. The bank represents MIDI CC intent, not confirmed receiver value or plugin automation. DAW MIDI Learn and receiver-side mapping are required for nonstandard synth parameters. On-screen knob uses relative drag and accessible increment/decrement; native circular slider requires hardware acceptance. Native actual geometry, mixed custom/built-in widths, feedback synchronization, per-control channels, 14-bit and NRPN support and automatic plugin parameter discovery remain separate tasks. No claims of physical acceptance.

Custom synth controls may now use an explicit MIDI channel or inherit the profile channel, reverse direction and select linear or fine-end response curves. CC numbers remain unique across a bank even with separate channels to avoid ambiguous inherited mappings. Native and on-screen controls share local accepted intent (not receiver feedback); the standard source must admit writes. A synth-only layout is allowed with at least one custom control; a completely empty profile still normalizes to Piano Keys. No live haptic/MPE or NRPN changes.

## R78 release and inspection

**Release Touch Bar Notes & Controls** uses scoped cleanup on both the shared
MIDI and optional output paths. App deactivation also releases these gestures.
The route and unrelated note owners are retained. On MIDI, Trackpad and
Both, live and simulated Tilt keep the shared controller value after a
sample. Before the first sample, a manual gesture on the same controller
still releases to neutral. An armed simulator stays ready for its first
sample. Use **Stop Tilt & Return to Neutral** to end that output. The
gesture fence retires older held callbacks and pending tap timers. The native
toggle label follows sustain changes initiated from the screen or by cleanup.

When a manual control temporarily changes the same target as sampled live
Tilt, releasing the control or the Touch Bar returns that target to the latest
lid value. The release sends no intermediate neutral pulse. A new lid sample
supersedes the manual value. Explicit Tilt stop settles the output to neutral.

A separate debug-only bundle can use `TIHULUInspectUI` to skip startup engine
and native Touch Bar activation. Use a separate bundle identifier and restrict
inspection to navigation and configuration. The normal bundle boot sequence
is unchanged. Screen inspection cannot verify physical Touch Bar delivery.

## R81 rapid native taps

Repeating a native piano tap before the earlier tap's release can now
rearticulate an unshared pitch. Expected wire sequence for a free same-pitch
repeat is Note On, Note Off, Note On, Note Off. A concurrent bar owner or
local sustain retains its pitch. The existing shared endpoint ledger also
protects an independently held note from another source. A later tap replaces
the earlier release timer; confirm this with rapid physical taps before
closing the hardware gate.

The isolated CoreMIDI receiver fixture checks the exact same-key on/off
sequence, then models scoped release while an independent source shares a
held pitch. It verifies receiver bytes and independent note continuity.
AppKit focus notification delivery and physical gestures remain hardware cases.

## Remaining Touch Bar acceptance

| Capability | Current route and next acceptance |
| --- | --- |
| Layouts and saved presets | Ordered zones, layout presets, named snapshots and stable custom-control identities exist. Test native customization, profile recall and removal of a held zone on the Mac. |
| Native keys and chords | Native segments tap a consecutive pitch range from the selected base note. Chord Pads reuse the armed chord bank. Per-button pitches and custom drum/cymbal bindings are still open. |
| Sustain, bend, modulation and expression | Implemented on existing routes. Native Slide to Lock performs momentary hold pending a physical drag implementation. Check neutral, hold, repeated taps and dropout with a MIDI monitor. |
| Knobs, sliders, switches and CC | Validated per-profile bank with range, channel, response, reset and MIDI Learn. Physical width, focus behavior and receiver mappings remain open. |
| Instrument, preset and transport actions | Profiles can be applied from Studio. Direct instrument/preset selection, sequencer transport and arpeggiator actions on the physical bar remain open. |
| Scale and tonic | Screen piano can highlight or lock to the chord-bank tuning; base note sets the bar's starting pitch. Native scale/tonic switching and native per-key permission parity are still open. |
| Basic and Pro | Same profile and output in both interfaces. Basic opens the playable strip first and hides detailed setup until expanded. Validate across window sizes and with real first sound. |
| Instrument Groups and concurrent sources | Builder ribbon and selected group adapters exist. Complete the mixed-source checked routing matrix across trackpad, mouse, USB MIDI, mobile and gamepad before acceptance. |
| Feedback and stop | Scoped release, MIDI cleanup ledgers, native sustain label and global Panic exist. Check visible state and actual receiver cleanup on physical hardware. |
