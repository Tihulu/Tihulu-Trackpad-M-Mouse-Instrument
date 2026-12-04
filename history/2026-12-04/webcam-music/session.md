# Webcam Music for independent performers

4 December 2026, Europe/Berlin. Public technical digest of the owner's Webcam Music request. [Product draft #568](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/568) follows #567 at `557a7f67c354eecaadc7d7cca3cd12d3c47c91c0`. The current source is [`1651e903e44cd0064cfca37be6fbbd75e9f3010f`](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/1651e903e44cd0064cfca37be6fbbd75e9f3010f). [Central checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7410654102).

## Play

The Mac entry is **Play Setup → Webcam Music**. A trusted phone or tablet controller offers **Webcam Music on this device** before pairing and **Play → Webcam Music** after pairing. Choose one full-frame zone or two left/right zones, keep the camera fixed, clear its view and start. Height selects the note or control level. Withdrawal releases that zone.

| Selection | Computer, phone or tablet | Instrument and routing |
|---|---|---|
| Notes only | One or two held notes from camera height | In Jam, the host patch defines the allowed notes. On an independent device, choose a local MIDI output and channel. |
| Helper only | An independent control in each active zone | The keyboard plays the notes. Send the Helper to its receiving instrument and channel. Direct mode offers bend, CC1, CC11, CC74 and sustain. Jam uses host assignments. |
| Synth | Flute, bass or lead sounds on the performer's device | Optional selected MIDI input can play alongside the camera, with channel-specific wheel, vibrato and sustain. A physical keyboard or a native hand-pose MIDI source can also play without a second camera session. |

**Webcam Music Duo** creates two logical invitations, one for each performer. The Phone lead starts on MIDI channel 1, the Tablet bass on 2. Two physical phones can use those distinct assignments. Apply channel filters on two host instrument tracks when using the Builder MIDI input. Camera frames stay on the originating device. In local Synth the sound stays on that device. Direct Web MIDI selection depends on the browser.

## Evidence at this checkpoint

- 13/13 focused browser event regressions including all six hand-count/role combinations, a unison hand leaving, center crossing, repeat permission and route checks, independently held Jam notes, original-port note-off recovery, MIDI input loss, sustain and channel-scoped pitch/CC1. The underlying remote lifecycle suite passes 290/290.
- 4/4 real Chromium layout scenarios. The new Webcam entry passed at 320×568, 768×1024 and 1180×800. The role and hand pickers and Start target are at least 44 px, the invitation is hidden in standalone mode and opening the player takes no camera. Together with the event suite, 294/294 tests passed locally.
- [Audio replay](render-audio.py) uses the shipped local player, a generated MediaStream and real Chromium Web Audio. With two active zones and after removing one, the audio output had measurable energy. With both removed it reached zero RMS; Stop ended the single video track. A separate 48 kHz offline render measured flute 439.99 Hz, bass 219.99 Hz, lead 439.99 Hz and full upward keyboard bend 493.87 Hz. All four last windows had zero RMS. These are digital samples from synthetic video.
- First Mac/browser head `97d5dabebe0bbba9ca65cd9776c5e615c698686e`: real Chromium exposed a silent initial local MIDI selection and undersized pickers in the narrow viewport. Current head defaults to local sound and sizes the controls for touch. [Current product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881083) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881384).
- The browser detects foreground against the empty background. An extra object can trigger a zone. Crossing the divider or a large scene change requires a clear zone before retrigger. Native Apple Vision/mobile hand-pose sources remain distinct. This implementation supplies no optical chirality or measured distance.
- Physical USB keyboard and sustain pedal, listening in Logic, physical Touch Bar, Xbox controller, phone camera, LiDAR distance and end-to-end delay all still need independent rehearsal. Formal totals inherited from [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389087292) are 17/44 verified, 27/44 open, 0/12 independent physical/DAW/first-sound receipts and 0/53 independent UX closures.

## Review and next rehearsal

First-time player: opening the Mac player produces a local Synth setup with an explicit Start. Working musician: the Duo invitation and channel must match the intended track. Interface review: role and hands selectors stay reachable on narrow displays. Hold three notes in World tuning on the physical keyboard in Logic. Apply the keyboard's sustain, pitch wheel and CC1 while the camera controls a second parameter. Have a second guest hold a note on a separate channel, withdraw the first player's hand, release and restrike the chord, then Stop. Capture audio, MIDI note-offs, controller neutralization, interaction responsiveness and the second player's remaining note.

[Editable routing diagram](routing.mmd) · [Musician guide](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/1651e903e44cd0064cfca37be6fbbd75e9f3010f/docs/CAMERA_MIDI_HELPER_DAW.md) · [Play Setup design scope](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395815179).
