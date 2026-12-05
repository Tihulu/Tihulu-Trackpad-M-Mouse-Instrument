# Hand Studio Preview

Open **Webcam Music** on the Mac and choose **Open Mac camera player** when the player is bundled. The standalone download starts the same player from **Mac-Kamera.command** on loopback. In the local browser player select **Start camera**, face the camera with a relaxed open hand and look for the coloured joints. The model tracks 21 landmarks per detected hand. It can start with you already in view.

## First sound

1. Select **Melody**, **Major** and **This device · synth**. Choose **Test synth sound** beside the output above the camera to hear middle C. Then choose **Start camera** and allow camera access.
2. Open your hand until its card says **pinch to play**. Bring the tip of your thumb to the tip of your index finger to start a note. Move the whole hand upwards to play higher. Separate your fingertips to release.
3. Choose **Stop & release** to change roles, tuning or output. **Mirror view** lets your on-screen movement follow your own left and right. Keep the playing tab visible. During a brief loss of video the player releases camera notes and returns its Helper controls to neutral. When fresh frames return, open the hand and pinch again. The camera stays open through a delivery gap or slow recognition. It resumes on fresh video. If the device ends the stream, choose **Start camera** again. **Camera settings** shows received video frames, completed hand checks and the duration of the latest check. A delayed hand can be recognized while its musical output is paused.

| Play with | Movement and sound |
|---|---|
| Melody or Chords | One open hand arms the instrument. Pinch to play the selected degree or chord. |
| Two melodies | Arm each hand separately. Each can hold its own note. When both hands share a pitch, it sounds until the last hand releases. |
| Melody + Helper / Chords + Helper | Start the playing hand on the left of the visible frame and the Helper hand on the right. Use the swap option to reverse the roles. The Helper is continuously active while visible. |
| Helper only / Two Helpers | Play notes on a real keyboard. Each visible Helper's height controls its own assignment. Pick two different assignments for Two Helpers. |

Choose CC1 modulation, CC74 filter, CC11 expression, CC64 sustain or pitch bend. The receiving instrument must respond to that message. An open palm can engage a Helper immediately; for sustain, start with the hand low. Leaving the frame releases that hand's controls. Widely separated hands are easiest to distinguish. If tracking loses their identities during overlap, separate and reopen them before the next note.

## Pitch and chords

The hand's height selects one scale octave above the chosen root. Standard choices are major, natural minor, major pentatonic and chromatic. Quarter tones divide the octave into 24 equal steps. The Arabic Rast 24-division and Turkish Rast and Uşşak 53-comma choices reproduce the project's fixed pitch collections. A makam performance additionally has melodic direction, phrasing and intonation choices.

Scale-degree chords use degrees 1, 3 and 5 above the chosen position in the scale. Fixed major, minor, sus4 and dominant seventh shapes apply their intervals above the selected root. The built-in synth renders fractional pitches directly. For example, MIDI pitch 69 is 440 Hz and 69.5 is approximately 452.89 Hz.

## MIDI for Logic or other instruments

On the Mac, choose **MIDI · Logic or another instrument**. **Use Logic Pro Virtual In** requests MIDI access and selects the uniquely named port without sounding a note. In Logic enable this input under **Settings → MIDI → Inputs** and choose it on a record-enabled software instrument track. Use **Send test note** to check the chosen route. The receipt records the destination and channel sent by this player. To use a physical keyboard with Helper, set the Logic track's input to **All** and use the chosen channel for both the keyboard and Helper. **NoSpeaker Haptic MIDI In** feeds Tihulu's trackpad vibration service.

Microtonal MIDI gives each distinct camera pitch its own channel, starting after the selected primary channel and skipping channel 10. Use a receiver that handles pitch bend on each channel independently with a ±2-semitone range. Reserve those channels or give each player its own MIDI destination.

In **Chords + Helper** or **Melody + Helper**, choose **Camera notes** to control the camera instrument. Each held note receives modulation, filter, expression or sustain on its own channel. Pitch bend moves the entire chord by up to 150 cents in either direction, leaving room for each note’s tuning offset. Releasing this Helper returns the chord to its original tuning. When camera sustain is active, a lifted note keeps its pitch and channel until pedal-up. If all member channels are busy, new gestures wait for a free channel.

Choose **Keyboard on the primary channel** to direct the Helper to that channel and release camera keys when the playing hand opens. An instrument that treats the primary channel as an MPE master may itself distribute master controls. **Helper only** targets the keyboard directly. Local synth mode applies the Helper to its own sound.

## Mobile use

On a private LAN, open the HTTPS address shown in **Phone & Tablet Connection**. **Open Hand Studio** under **Play on this device** plays the local browser synth or a MIDI destination available on that device. A Jam player uses the Mac invitation and **Play → Webcam Music** for notes and controls assigned by the Mac. The two paths have different MIDI destinations. Full Hand Studio scale and chord choices apply to its local synth/direct MIDI route. The paired route uses the host patch.

The lightweight Mac player contains the pinned MediaPipe runtime, WASM and model. The camera feed and detection run on-device. See the vendor notices in the download. Build the native Preview with these bundled resources for the new front page. The project also retains its older keyboard input and webcam tools under **Keyboard & MIDI tools**.


## Camera guide and finger chords

The note bands follow the palm center from low to high. If a playing hand briefly disappears, its skeleton disappears while its notes and same-hand expression can continue. Under **Camera settings → When a playing hand briefly disappears**, choose **Release immediately**, **Hold briefly · 120 ms** (default), or **Allow a longer gap · 250 ms**. The hold window runs from the last sighting. The player releases notes on the next tracking or watchdog check when it expires. A frozen camera or delayed tracking still takes priority and releases the notes. Opening a pinch, confirming a fist in a finger-chord layout, or pressing Stop still releases the notes. Preview a band with an open hand, pinch thumb and index together to sound it, and separate them to release. The finger-chord layouts use the five numbered chord names on camera. Hold up the number, make a fist to release and open that number again to reattack. The Jazz progression starts with ii7, V7 and Imaj7 in a major scale. My five chords assigns each number independently. Choose a root and scale to transpose the guide and the generated pitches together.

Finger chords + expression uses height for expression and wrist rotation for filter while the chord continues. Finger chords + Helper gives a separate hand its own assignment. Keyboard multi-gesture Helper sends modulation from height, filter from rotation, bend from a pinched sideways slide and sustain from a fist. For mixed wheel and pedal ownership choose the physical keyboard input here, use the same channel, and listen to just the merged destination in Logic.

The paired Jam camera displays its host-advertised playing surface. Open Hand Studio to use all eleven layouts with the device synth or a browser MIDI output.
