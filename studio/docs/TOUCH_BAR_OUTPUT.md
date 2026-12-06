# Optional Touch Bar instrument output

Native and on-screen piano and fretless controls now have an opt-in Trackpad or Both path. Default MIDI stays on the existing bridge and old profiles decode as MIDI. New output is explicitly armed, no auto-start. Both uses dedicated TIHULU Touch Bar source on the retained MIDI client, excluded from legacy bridge auto-connect. Choose a separate DAW route/channel; receiving synth must honor the RPN bend range. Local pitch bend is +/-12 semitones, expression scales level, hold/toggle sustain retains note ownership (software note sustain rather than CC64 in the new path). Vibrato/filter send MIDI controls only in Both; local versions are not implemented. Note ownership distinguishes native/on-screen piano and ribbon. Native tap timers use tokens; release, focus loss, profile changes, window close, reconnect and Panic invalidate them. Dedicated MIDI releases are scoped and failed notes tracked for retry. Haptic render uses the existing bounded note renderer. 

For now the optional output reserves the motor, like haptic chords. Chord haptic and Touch Bar haptic cannot run simultaneously; legacy sessions are not silently stopped. The shared mixer and further adapters remain follow-up. MIDI-only chords can run alongside the new Touch Bar on separate DAW routing. Test on Mac with real Touch Bar and on-screen fallback: output modes, fretless pitch and expression, shared notes and sustain, old profiles, delayed native tap/re-arm, note release and Panic, separate MIDI source, conflict refusal and no auto-start. Core tests do not prove hardware function.

## Controller behavior on lift

Open **Touch Bar & Tilt → Touch Bar setup and customization → Controller behavior on lift**. Fretless Glide, Pitch Bend, Vibrato, Expression, Filter Cutoff and Wah each have a **Return on Lift** or **Keep Last Value** setting on the native and on-screen bars. Save the profile to recall the choices together. Older profiles use the original defaults, with Fretless Glide and Pitch Bend returning and the other four holding their last value.

Return centers Fretless Glide and Pitch Bend, restores Expression to full level, and clears Vibrato, Filter Cutoff and Wah to zero. Fretless Glide releases its owned note on lift under either choice, following the selected sustain behavior. Keep Last Value retains the glide position and bend, including for a sustained note. Focus loss, Stop and Panic reset held controller values. A Standard/World keyboard accepts the five keyboard Helper controls. Fretless Glide owns its note as a separate instrument.

## Glide length

With Fretless Glide enabled, **Touch Bar layout → Horizontal glide length** adjusts its travel from **1× to 4×** in quarter steps. At 1×, the native strip has a preferred width of 114 points and the on-screen slider fills its row. Longer native strips reserve more physical Touch Bar space. macOS customization and the enabled items determine what fits. Longer on-screen strips scroll horizontally within their row. The length setting controls the physical travel distance.

The length is saved with the profile and profile library. Profiles saved before this setting default to 1× and Return on Lift for Fretless Glide. Changing the profile uses the release/reinstall path. Output activation requires its explicit Start action.
