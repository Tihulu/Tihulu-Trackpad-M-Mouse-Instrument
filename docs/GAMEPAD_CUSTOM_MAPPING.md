# Xbox / extended gamepad custom mapping

## Quick setup (Preview)

Open **Play Setup → Connect a device → Gamepad**, or use the Performance page's Xbox shortcut. Choose melody, drums, MIDI Helper or two-controller jam and select **Prepare gamepad**. A replacement of unsaved routes requires confirmation. Preparation never starts playback and initially leaves outputs off.

Pair via macOS Bluetooth settings or USB. Select **Find controllers**. The sole unambiguous missing slot can be filled from the sole unused connected controller; otherwise select each slot yourself. Each mapped slot requires a distinct connected controller. Choose MIDI to DAW, Trackpad sound (where supported), or both. With neither output enabled, **Start input monitor** remains available. Release all controls and start explicitly. Stop releases the session. A Helper-only template sends control messages, not notes: use a receiving instrument and route its input appropriately.

## Gamepad Studio drum presets

In the full Gamepad Studio editor, select a drummer and use **Drum pad preset**. A factory layout assigns fourteen buttons and selects the internal drum tone. **Save kit** stores that player's edited buttons, MIDI notes and tone. The sequencer's style picker can apply a matching layout. It leaves edited or recalled personal layouts in place until the player turns style following back on.

The browser editor, embedded Performance Studio and DAW editor load the kit definitions in `gamepad-studio/drum-kits.js`. Package the complete Gamepad Studio module graph when embedding it in a new host. The standalone Mac quick drum picker derives its MIDI layouts from the same catalog. Run `node studio/scripts/generate-gamepad-drum-genres.mjs` after editing it and use `--check` to verify the generated native routes. Local drum synthesis is in `audio.js`. External MIDI instruments render the assigned note numbers with their own bank.

## Advanced mapping

Use **Customize assignments** to select Controller 1–4 and a button, trigger or stick axis. Assign a MIDI note, chord (1–12 distinct MIDI notes), sustain, bend or permitted CC; sticks accept continuous destinations only. Unmapped removes only the selected control's routes. Advanced Routes remains the editor for mixed destinations and calibration. Each slot keeps independent mappings; the total patch limit remains 64 routes. Save/export uses the existing patch archive.

The current native adapter supports four distinct controllers, native change callbacks and polling for heartbeat/disconnect detection. Separate per-controller output policies are available in Outputs & session; different policies cannot share a MIDI channel. MIDI uses the dedicated Builder port. Local Trackpad audio is restricted to supported native gamepad-only patches and up to six folded audible tones. Sustain, ±2 semitone local bend and CC7/11 are supported; other CCs are DAW controls. Competing haptic sessions and invalid output plans are refused. No automatic connection or playback.

## Acceptance

Check the first-time setup, existing custom mappings, unsaved-draft confirmation, no-output monitor, distinct two/four-controller bindings, actual MIDI/Trackpad/Both playback, rapid taps, scoped release and disconnect/reconnect. For DAW control, verify receiver routing and MIDI Learn. World Logic direct gamepad master control is not provided by this quick setup. Hardware response, haptic sound and GUI acceptance remain separate from compilation and core tests.

## One-controller drums + MIDI Helper (Preview candidate)

Open Play Setup from Performance, Drum Sequencer or MIDI Helper. Select Gamepad drums, Gamepad MIDI helper, or Gamepad drums + Helper. The hybrid uses eight drum buttons on channel 10 (kick, snare, closed/open hi-hat, clap, tom, crash, ride); left X is pitch bend, right Y is modulation CC1, LT is filter CC74 and RT is sustain CC64 on a separate selected channel. Channel 10 is refused as the hybrid Helper destination. Prepare explicitly, inspect the actual route cards (selected template alone does not replace a draft), bind a controller, choose MIDI output, then Start current mapping. Use the **TIHULU Instrument Builder** input with the listed channels in Logic. A track listening only to Tihulu World Keyboard Logic Out or MPE Out does not receive these controls. Direct World-owned Helper routing remains a separate integration gate. Local Trackpad output is pitched haptic audio, not a sampled drum kit. No physical Xbox/Logic acceptance claimed.

## World Logic Gamepad attachment (Preview candidate)

Prepare a single native Gamepad MIDI Helper or Gamepad drums + Helper map with Helper on channel 1, optional drum notes on channel 10, MIDI on, Trackpad output off, and no split, tuned Air, simulation, custom release/toggle controls or armed take recording. Start the physical keyboard using the dedicated World Logic native-sustain receiver. Enable the explicit Gamepad attachment toggle, then Start current mapping. Drum notes still go to TIHULU Instrument Builder channel 10; pitch bend and supported CCs go only to the original World Logic master channel. Keyboard, surface Helper and Touch Bar retain their established priority; Gamepad is lower priority, with an independent pedal owner. Neutral movement releases Gamepad intent and restores a surviving owner without overwriting member-channel tuning. Stop releases the Gamepad owner and Builder notes, not unrelated keyboard notes. Keyboard generation change retires this Builder session without fallback; unconfirmed cleanup stays with the original World keyboard until resolved. This does not attach to the native MPE / CHIMERA port. Verify with a physical controller and Logic before acceptance.

## Native MPE + Helpers (Preview)

Scales & Tuning → World → Native MPE + Helpers is an explicit third receiver choice. The prior native MPE legacy and Logic Scripter routes remain unchanged. Set the destination instrument to lower-zone MPE with ±2 semitone master and member bend ranges. Select only Tihulu World Keyboard MPE Out on the melodic track and **no Scripter**. The CHIMERA Preview uses its MPE ±2 setting. Start the keyboard and attach the surface Helper or Gamepad Helper to its active session. In Gamepad Hybrid, channel 10 drums still use TIHULU Instrument Builder. Master bend and supported CCs are separate from member-channel tuning. Keyboard, Gamepad and surface pedals share local note ownership; the last owner releases held notes. No external CC64 is sent on this mode. The receiver decides the meaning of CC1/4/7/11/74; CHIMERA's current limited CC adapter is not yet a full modulation/expression receiver. This is a monophonic CHIMERA rehearsal candidate, not an acoustic or physical hardware acceptance claim.
