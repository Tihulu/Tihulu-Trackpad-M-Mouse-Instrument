# Xbox / extended gamepad custom mapping

## Quick setup (Preview)

Open **Play Setup → Connect a device → Gamepad**, or use the Performance page's Xbox shortcut. Choose melody, drums, MIDI Helper or two-controller jam and select **Prepare gamepad**. A replacement of unsaved routes requires confirmation. Preparation never starts playback and initially leaves outputs off.

Pair via macOS Bluetooth settings or USB. Select **Find controllers**. The sole unambiguous missing slot can be filled from the sole unused connected controller; otherwise select each slot yourself. Each mapped slot requires a distinct connected controller. Choose MIDI to DAW, Trackpad sound (where supported), or both. With neither output enabled, **Start input monitor** remains available. Release all controls and start explicitly. Stop releases the session. A Helper-only template sends control messages, not notes: use a receiving instrument and route its input appropriately.

## Advanced mapping

Use **Customize assignments** to select Controller 1–4 and a button, trigger or stick axis. Assign a MIDI note, chord (1–12 distinct MIDI notes), sustain, bend or permitted CC; sticks accept continuous destinations only. Unmapped removes only the selected control's routes. Advanced Routes remains the editor for mixed destinations and calibration. Each slot keeps independent mappings; the total patch limit remains 64 routes. Save/export uses the existing patch archive.

The current native adapter supports four distinct controllers, native change callbacks and polling for heartbeat/disconnect detection. Separate per-controller output policies are available in Outputs & session; different policies cannot share a MIDI channel. MIDI uses the dedicated Builder port. Local Trackpad audio is restricted to supported native gamepad-only patches and up to six folded audible tones. Sustain, ±2 semitone local bend and CC7/11 are supported; other CCs are DAW controls. Competing haptic sessions and invalid output plans are refused. No automatic connection or playback.

## Acceptance

Check the first-time setup, existing custom mappings, unsaved-draft confirmation, no-output monitor, distinct two/four-controller bindings, actual MIDI/Trackpad/Both playback, rapid taps, scoped release and disconnect/reconnect. For DAW control, verify receiver routing and MIDI Learn. World Logic direct gamepad master control is not provided by this quick setup. Hardware response, haptic sound and GUI acceptance remain separate from compilation and core tests.
