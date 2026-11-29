# Logic Pro and MIDI Integration

NoSpeaker Studio exposes a CoreMIDI virtual destination named **NoSpeaker Haptic MIDI**.

## Live Logic Pro workflow

1. Open NoSpeaker Studio and select **MIDI / Logic Pro**.
2. Press **Enable MIDI Bridge**.
3. In Logic Pro, route MIDI output from the desired track to **NoSpeaker Haptic MIDI**.
4. Play the project or a MIDI controller.
5. Notes arriving on channels 1–9 and 11–16 are converted to haptic pitches.
6. MIDI channel 10 uses General MIDI drum mapping for kick, snare, hats, clap and toms.
7. Use **PANIC STOP** in NoSpeaker Studio to close all active Studio playback paths immediately.

The virtual destination uses CoreMIDI's protocol-aware API and declares MIDI 1.0 UMP compatibility. CoreMIDI handles protocol conversion when necessary.

## Standard MIDI Files

The **MIDI / Logic Pro** page can load `.mid` / `.midi` files. NoSpeakerCore includes its own Standard MIDI File parser for format 0 and format 1 files with PPQN timing. Tempo meta events are respected. SMPTE time division is intentionally rejected rather than guessed.

## Drum mapping

| MIDI notes | Studio voice |
|---|---|
| 35, 36 | Kick |
| 38, 40 | Snare |
| 42, 44 | Closed Hat |
| 46 | Open Hat |
| 39 | Clap |
| 41, 43, 45, 47, 48, 50 | Tom |

## Timing note

The trackpad motor is not a conventional synthesizer. Studio converts MIDI events into short haptic actuations rather than holding an electrical audio waveform for the entire MIDI note duration.

## Guitar / audio-track effects using the MacBook lid

This is a controller path, not an audio processor. Connect the guitar to a
suitable audio interface's instrument input and enable input monitoring on a
Logic audio track. Insert Amps and Pedals > Pedalboard, add a wah stompbox,
and select its pedal-position parameter (or assign that parameter to a
Pedalboard macro).

1. In TIHULU open **Touch Bar & Tilt**, choose a MIDI channel not already
   controlling another effect, then select **Guitar Wah · MIDI CC4 preset**.
   This selects MIDI-only output and an initial 70–120 degree calibration;
   it never starts the sensor.
2. Enable the MIDI bridge, explicitly enable simulator output, use the manual lid-angle slider first and observe
   intended CC4 values. In Logic select the wah parameter or macro value,
   open Control Surfaces > Learn Assignment (Command-L), move the simulator,
   and finish Learn. Confirm the assignment input is **NoSpeaker Touch MIDI Out**
   and the intended channel/target. Avoid a duplicate assignment elsewhere.
3. Stop Tilt, probe the lid sensor read-only, and enable live input only if
   the probe succeeds. Calibrate a comfortable range without forcing the
   hinge or approaching the sleep/closed position. Reverse direction if needed.
4. Verify the pedal moves on the intended guitar track, that other tracks are
   unaffected, and that the dry audio input remains audible as expected.
   Stop Tilt & Return to Neutral, then verify neutral CC4 = 0 and no further
   live values. Panic Stop and sensor-loss cleanup require separate testing.

The same controller assignment method works with bass, vocals and other
audio-track plug-in parameters exposed for automation. The shared virtual
source is not an isolated per-track route; MIDI Learn is required. Hinge
hardware uses an undocumented read-only HID interface, currently polled at
approximately 10 Hz. Physical response, latency and receiver behavior have
not been accepted; use the simulator or other compatible controller when
the lid sensor is unavailable. Do not interpret the intended CC preview as
a DAW acknowledgement.

Apple references: [Pedalboard](https://support.apple.com/en-mt/guide/logicpro/lgcef14a2681/mac),
[Controller Assignments](https://support.apple.com/en-mt/guide/logicpro/ctls71c31855/mac).

### Response tuning

The simulator starts in preview-only mode; enable its output intentionally for MIDI Learn. Disable output or use Stop Tilt to request neutral on the existing route. Linear, soft-start (quadratic) and fast-start (square-root) responses are available; inversion and the neutral angle remain consistent with the curve. Optional live-only smoothing (off, 40, 100 or 200 ms time constant) processes real sensor samples without generating extra MIDI events. It resets when the lid session stops, rejects non-increasing timestamps, snaps to endpoints and bypasses interpolation across gaps over 500 ms. This is not a latency measurement or a higher sensor polling rate. Smoothing adds response lag; leave it off for fast playing until hardware measurements are available.
