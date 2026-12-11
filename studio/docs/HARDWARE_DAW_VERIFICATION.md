# Tihulu Instrument — physical Mac and DAW verification

**Important: no physical Trackpad/Magic Mouse or DAW audio has been certified yet.** The GitHub-hosted Mac runner tests MIDI delivery through macOS CoreMIDI, but it does not possess the user's sensors, a real Logic Pro instrument track, or an audio loopback recording.

## A. GitHub CI: macOS CoreMIDI transport, synthetic input

Compile the standalone diagnostic from the checked-out preview revision using:

    swiftc -framework CoreMIDI studio/scripts/verify-mac-midi-io.swift -o /tmp/tihulu-midi-qa
    /tmp/tihulu-midi-qa --self-test

The self-test creates **only its own temporary CoreMIDI destination**, sends an ordered two-channel pattern using 53 equal divisions of an octave, 14-bit bends with a ±12-semitone range, note-on, CC64 sustain, note-off and bend-centering. It verifies exact received bytes, no unmatched or unreleased notes and pitch quantization below 0.075 cent.

The temporary receiver never sends MIDI to Logic or hardware. A PASS is **CoreMIDI transport only**. Native application and plug-in tests are separate. The legacy MIDI 1.0 functions intentionally match the protocol used by the current application.

## B. Physical Trackpad / Magic Mouse: on-device, human-driven

On a Mac with both physical input devices attached, compile the tool above and run:

    /tmp/tihulu-midi-qa --capture 40

While the capture is running, choose the MIDI destination **TIHULU QA Receiver** in the native TIHULU Instrument's MIDI Out panel. Select **touch-to-sound**, not click-to-sound. Check system Accessibility/Input Monitoring permissions as required by the app. At the end release every touch and any sustain control. The tool prints only aggregate MIDI statistics and channels, not finger coordinates or personal data.

Run each of the following **separately**, saving the printed JSON summary under its device label.

1. Trackpad single finger: slide from left to right without pressing, reverse halfway, and move Y for vibrato. Expect pitch-bend messages without unwanted fresh note attacks and with a final Note Off.
2. Trackpad two fingers with MPE: hold two different pitches, move one, release independently. The report should show at least two active MIDI note channels, and zero remaining notes after the sequence.
3. Magic Mouse: touch, move, lift and repeat. Compare finger position and contact area with the app's *live visual diagnostics*. MIDI output can verify note events but **cannot prove** true physical contact width was sensed.
4. Sustain and helpers: move pitch under sustain, lift and release the pedal, then Panic. Switch pitch-bend spring mode and separately confirm its MIDI value returns to 8192 when released. Finish with all notes off.

The capture fails for zero notes, unmatched Note Off or unreleased Note On. PASS only proves **actual application MIDI output reached the receiver** during that user's physical session; it does not automatically verify raw touch geometry, pressure, or audible accuracy. Physical acceptance needs a screenshot/video of real contacts and a human comparison with the app's on-screen coordinates.

## C. Logic Pro or another DAW: real audible acceptance

1. Open a software instrument track. In Logic Pro: Settings → MIDI → Inputs → enable **Logic Pro Virtual In**. An IAC Driver bus configured in macOS Audio MIDI Setup is an alternative.
2. In TIHULU Instrument, select that MIDI output. Set both the app and receiving instrument to the **same pitch-bend range**; for octave glides, ±12 semitones on both ends. Third-party plug-ins may need an independent MPE bend setting.
3. Record an unprocessed audio bounce (WAV/AIFF) and the received MIDI for: (a) a held fractional pitch; (b) a 53-EDO fractional-to-fractional glide and immediate reversal; (c) Y vibrato; (d) two independent finger channels; (e) note release under sustain; (f) a new note on a reused channel while the earlier voice is fading.
4. Measure the held voice frequency before and after the channel is reused. Cents difference is 1200 × log2(f_after / f_before). Look for snapping to equal temperament, phantom attacks, voice stealing, stuck notes or release tails drifting.
5. For any failure record the input device, exact app revision, DAW version, instrument/plug-in, pitch-bend range, MIDI destination, gesture and audio/MIDI evidence. Keep changes in a draft branch until the physical and audible cases pass.

This tool does not record audio and cannot launch or inspect Logic Pro without a real Mac user session. Automated Mac CI cannot replace this final acceptance.

## Evidence labels

| Evidence | Status until actual measurement |
| --- | --- |
| macos-coremidi-synthetic | NOT_RUN until its own CI passes |
| physical-trackpad-input | NOT_RUN |
| physical-magic-mouse-input | NOT_RUN |
| DAW-MIDI-recording | NOT_RUN |
| DAW-audio-pitch | NOT_RUN |

Never reinterpret a successful virtual CoreMIDI loopback, build, or simulated touch test as proof that physical sensors or a DAW sound correct.
