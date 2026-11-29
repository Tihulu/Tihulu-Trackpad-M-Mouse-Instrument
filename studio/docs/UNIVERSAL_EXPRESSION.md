# Universal expression controller

TIHULU is a MIDI controller for instruments, audio plug-ins and DAW automation.
A guitar wah is one use case, not the architecture. Audio stays in the DAW.
The existing SensorRouter, SensorCalibration and ContinuousResponse own the
route semantics, validation, release and arbitration.

## Continuous control

Use expressive presets for conventional CCs (breath, expression, modulation,
pan, volume, envelope, cutoff, resonance, effect depth and portamento time)
or learned CCs for drive, delay mix, feedback, macro, crossfade, compression
and granular/sample position. Learned CCs are suggested mappings, not a MIDI
standard for those effect names. Always assign and audition the receiver.
The builder allows independent channel, calibration, inversion, curve, range,
smoothing, release and eligible relative displacement. Start with linear and
smoothing off; avoid excessive lag. Restrict dangerous feedback or gain in
the receiver and do not map multiple owners to one relative target.

Sources include trackpad, Magic Mouse, Touch Bar, lid angle, compatible
camera lanes, paired phone/tablet and gamepad sticks/triggers. Support varies
by adapter; these are route definitions, not hardware acceptance results.
A lid preset is not a second MIDI engine. The independent legacy Tilt page
remains a convenience path and does not yet expose every builder parameter.

## Further musician workflows (requirements, not delivered claims)

- Guitar/bass: amp gain, wah, pitch FX, volume, compression, filter, octave.
- Vocals: send, delay, pitch-correction parameter, harmony and dynamics.
- Synth/keys: envelope, oscillator mix, LFO, macro, glide, articulation.
- Winds/strings: breath, expression, vibrato and safe articulation gates.
- Drums: hi-hat openness, decay, tuning, velocity and pad mapping.
- DJ/ambient: crossfade, filter, granular position, freeze and sends.
- Mixing: pan, fader, EQ and independent send macros.
- Performance: looping, transport, patch switching and scene recall require
  explicit event/gate semantics, not continuous CC streams.
- Multi-axis and macro fan-out: preserve endpoint ownership, safe release,
  and conflict detection; no inferred receiver feedback.
- Relative mode: manual reference must be labeled; actual DAW values require
  authenticated, destination-specific fresh feedback.
- Native testing: measure latency, verify isolation, release, disconnect,
  panic and physical sensor accuracy for each source and receiving DAW.

No effect processing, audio recording, DAW automation API or new native
sensor integration is introduced by this preset catalog.

The macro preset accepts an explicit eligible learned CC. A normalized live sweep limit can be applied on insertion, including to pitch bend; release remains independently absolute. These limits do not guarantee safe receiver gain or feedback. Visual Patchbay round-trips preserve pedal hold/toggle mode and measured XYZ exclusivity metadata; invalid edits fail validation rather than silently changing route semantics.
