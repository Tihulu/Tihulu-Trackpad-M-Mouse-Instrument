# Camera MIDI Helper — DAW setup and acceptance

Status: experimental development candidate; physical acceptance pending.

## Connect
1. In Instrument Builder add a Camera MIDI Helper assignment or quick setup. Choose left/right hand, motion and MIDI channel (UI 1–16).
2. Add Trackpad/Magic Mouse/other compatible native routes to the same patch if wanted. Named left/right helper assignments may coexist with chord/strum routes. Avoid mapping the legacy chord-helper axes and named hand axes to the same MIDI destination. Combined mode uses a single camera session. Legacy single-hand camera routes remain separate; combined-mode diagnostic recording preserves both hands and requires the same role assignment when replayed.
3. Start Native Inputs explicitly; grant camera access and start again when requested. Enable the dedicated MIDI output deliberately.
4. In the DAW select the TIHULU Instrument Builder MIDI source and the corresponding MIDI channel. Enable input monitoring for an instrument track. For effects use the receiving instrument's CC mapping or MIDI Learn where supported. Do not enable a MIDI feedback loop.
5. Stop the Builder before editing assignments. Use Stop / Release All or DAW panic if delivery fails.

## Example mappings
- Left X → pitch bend, right aperture → CC74 filter/wah.
- Left Y → CC11 expression, right Y → CC1 modulation.
- Left pinch hold → sustain CC64, right pinch toggle → sostenuto CC66.
- Motion speed can control modulation/vibrato depth; CC76 rate and CC77 depth require receiver support. These are MIDI values, not an internal oscillator or audio effect.

Pitch excursion is symmetric about center; the receiver sets the actual semitone range. Example: 50% excursion on an instrument configured for ±2 semitones gives approximately ±1 semitone. No RPN messages are sent. Custom CCs exclude reserved channel controls.

## Safety and physical acceptance
- Open before pinching. Toggle clears on loss; reconnecting with an already closed hand must not re-enable it.
- Test one hand disappearing while the other remains active. Then test both disappearing and disconnecting camera permission.
- Test both hands assigned to the same switch CC, then hand ownership transfer in a single frame.
- Test shared sustain with Trackpad. Confirm its notes remain sounding when the camera releases.
- Check neutral pitch, CC11/7 and switch-off after Stop, timeout and DAW disconnect. Verify receiver behavior using a MIDI monitor.
- Repeat at 15 Hz native capture and synthetic 30 Hz debug, with MIDI output off first.
- Logic Pro, Ableton Live and other DAW compatibility requires actual receiving-application tests. CI does not constitute physical acceptance.

## Webcam Music on a Mac, phone or tablet

In **Play Setup → Webcam Music**, choose your camera and destination.

| Camera and destination | How to start |
|---|---|
| Mac camera playing a DAW instrument | Choose **Mac camera → DAW notes**, then **Start Mac camera**. Record-enable a DAW software-instrument track receiving **TIHULU Instrument Builder**, channel 1. Pinch to play note 60 and open your fingers to release. |
| Mac camera controlling a keyboard's DAW instrument | Choose **Mac camera → DAW keyboard Helper**, then **Start Mac camera**. Enable the keyboard and camera MIDI inputs on the same DAW instrument track and use channel 1 on the keyboard. Notes come from the keyboard, right-hand height sends modulation and left-hand horizontal movement sends pitch bend. |
| Mac camera playing a local synth | Choose **Open Mac camera player**, select **Synth** and start Webcam Music. |
| Phone or tablet camera sending notes or Helper through the Mac | Choose **Connect one phone or tablet…** on the Mac. Follow the [private network setup](REMOTE_R9_USER_GUIDE.md#set-up-https-for-the-first-phone-or-tablet), open the displayed HTTPS address on the mobile device, enter the invitation and choose **Play → Webcam Music**. |

The browser player uses foreground zones. Choose one hand for the full frame or two hands for the left and right zones. Keep the camera fixed. Start with an empty background and wait for Ready. Bring your hand into a zone, raise it for a higher note or control value, and withdraw it to release. Two hands can hold the same note. Withdrawing one preserves the other. The browser finds foreground shapes against the captured background. An extra object can register as a hand. When shapes cross the central divider, clear the affected zones to rearm them. Native Apple Vision and the native mobile Air companions provide separate hand-pose modes.

| Role | Destination | What the performer controls |
|---|---|---|
| Notes only | Host-assigned Jam keys or a selected local MIDI output/channel | Hand height selects a note. With two zones each can hold a note. |
| Helper only | Assigned Jam controls or a selected local MIDI output/channel | Choose one control per hand. For a hardware MIDI keyboard, route the keyboard and Helper to the same instrument track. The Helper produces no notes. Local options include pitch bend, modulation, expression, filter and sustain. Withdrawal centers bend, releases sustain/modulation, restores expression to 127 and filter to 64. Jam release values come from the host patch. |
| Synth | This device’s audio output | Choose flute, bass or lead. Optionally select a physical MIDI input to play the same synth alongside the camera. The keyboard sustain pedal retains its own notes. Each MIDI input channel has its own pitch wheel (±2 semitones) and CC1 vibrato. Synth mode sends no Jam notes or controls. |

With a selected keyboard, the synth keeps one voice per camera zone available. One-hand mode has 17 keyboard voices and two-hand mode has 16. MIDI-input-only has all 18. At that limit a fresh key can take over the oldest note already released under sustain on its own MIDI channel. Held keys and other channels keep sounding. If the screen reports a full keyboard, release a key or sustain and play the next note again. The camera overlay names the local synth notes for each playing zone, including the bass sound’s lower octave.

For a duo, open **Play Setup → Instrument templates → Webcam Music Duo** and prepare the patch. Enable Native inputs and the Builder MIDI output, then start the Remote TLS controller on the private network. Give one guest a Phone invitation and the other a Tablet invitation. These are two logical player assignments. On each device open the trusted HTTPS controller, pair, then select **Play → Webcam Music**. Set two DAW instrument tracks to the Builder input, filtered to channels 1 and 2. To select a different MIDI **input port** on each DAW track, enable **Separate DAW MIDI inputs for these players** in **Phone & Tablet Connection** before starting the listener. Choose **TIHULU Jam Phone** on the lead track and **TIHULU Jam Tablet** on the bass track. Each player keeps its MIDI channels. The two-port choice requires a native Phone/Tablet-only patch with no shared channel across the two sources. Stops and retries use the original ports. The template gives each player eight notes and control slots 1 (modulation), 2 (bend) and 3 (filter). Two invitations for the same mapping share that mapping. A camera can control a third-party keyboard instrument by selecting Helper only and targeting its receiving channel.

The same controller address offers **Play Webcam Music on this device** before pairing. Local MIDI routing additionally requires Web MIDI support and an explicitly chosen port. Select distinct output ports or channels for independent performers. The input selector applies to the local synth. With a native hand-pose app or the Mac Builder already using the camera, choose its virtual MIDI source and **Play selected MIDI input without browser camera**. This also plays a physical keyboard with the camera off. Paired notes and helpers use the Mac’s assignments. If direct MIDI release fails, reconnect the original output and use **Retry release on original MIDI output**. The browser keeps only its own outstanding notes and control resets for that port. Camera frames remain on each device. Tracking quality, acoustic output and end-to-end delay still require device rehearsal.
