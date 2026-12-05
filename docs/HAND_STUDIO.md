# Hand Studio Preview

Open **Webcam Music** on the Mac and choose **Play camera with built-in sound** when the player is bundled. The standalone download starts the same player from **Mac-Kamera.command** on loopback. In the local browser player select **Start camera**, face the camera with a relaxed open hand and look for the coloured joints. The model tracks 21 landmarks per detected hand. It can start with you already in view.

## First sound

1. Select **Melody**, **Major** and **This device · synth**. Choose **Test synth sound** beside the output above the camera to hear middle C. Then choose **Start camera** and allow camera access.
2. Open your hand until its card says **pinch to play**. Bring the tip of your thumb to the tip of your index finger to start a note. Move the whole hand upwards to play higher. Separate your fingertips to release.
3. Choose **Stop & release** to change roles, tuning or output. **Mirror view** lets your on-screen movement follow your own left and right. Keep the playing tab visible. You can focus your DAW while this page remains visible. Hiding or closing the page stops its notes and camera. During a brief loss of video the player releases camera notes and returns its Helper controls to neutral. When fresh frames return, open the hand and pinch again. The camera stays open through a delivery gap or slow recognition. It resumes on fresh video. If the device ends the stream, choose **Start camera** again. **Camera settings** shows received video frames, completed hand checks and the duration of the latest check. A delayed hand can be recognized while its musical output is paused.

| Play with | Movement and sound |
|---|---|
| Melody or Chords | One open hand arms the instrument. Pinch to play the selected degree or chord. |
| Two melodies | Arm each hand separately. Each can hold its own note. When both hands share a pitch, it sounds until the last hand releases. |
| Melody + Helper / Chords + Helper | Start the playing hand on the left of the visible frame and the Helper hand on the right. Use the swap option to reverse the roles. The Helper is continuously active while visible. |
| Helper only | Play notes on a real keyboard. Tick any combination of the five Camera effects directly beneath Play with. Each selected effect shows its movement. |
| Helper · one height control / Two Helpers | Each visible Helper's height controls its own assignment. Pick two different assignments for Two Helpers. |

The built-in synth sends sound to this device's selected speaker or audio interface. During playback, **Device synth ready** confirms that the browser audio context is running. If the browser interrupts audio, **Enable sound** restores it from a new tap. An unanswered audio-activation request leaves the camera and **Stop & release** available. The test receipt appears after its C4 has been generated. Check the device's output volume to listen to it.

Choose CC1 modulation, CC74 filter, CC11 expression, CC64 sustain or pitch bend. The receiving instrument must respond to that message. An open palm can engage a Helper immediately; for sustain, start with the hand low. Leaving the frame releases that hand's controls. Widely separated hands are easiest to distinguish. If tracking loses their identities during overlap, separate and reopen them before the next note.

## Pitch and chords

Choose **Scale collection → Scale or makam**. The camera and the Mac use the same 16 chord scales, 17 jazz presets and 74 World references. The World collections include Turkish/Ottoman makam, Persian and Arabic references, historical tunings and equal divisions up to 128-EDO. **Tuning details & personal scales** shows the degrees in cents, tuning notes and the source. Turkish 53-part references also show their comma positions. Eight finite references stop at their documented last degree. The other 99 collections repeat at the octave.

For an audible comparison, choose **Turkish / Ottoman → Uşşak · 53-comma**, set the root to C4 and pinch the second degree in **Melody**. Stop and select either Uşşak second-degree variant. The theoretical model uses 8/53 of an octave above the tonic, and the two variants use 7/53 and 6/53. Each has its own pitch on the camera guide and in the output. The separate **Classical & chord scales** collection also includes the Mac's 12-TET makam-inspired arranging choices.

To play your own saved scales, use **Scale workspace → My scales & favorites → Export saved scales for Hand Studio…** on the Mac. Open the JSON file under **Tuning details & personal scales** on each device where you want to use it. **My scales** includes the saved names, tonics and individual cent offsets for this session.

For applied World keyboard edits, select **Scale lock** in the Mac's keyboard scale panel and choose **Play this tuning with camera** below the piano octave. Hand Studio opens with the keyboard's permitted pitches, individual-key cent edits and original input-key labels. This snapshot includes every mapped keyboard octave and preserves different edits in different octaves. **Save camera tuning for phone…** writes the same snapshot as JSON for importing on a phone or tablet. Reopen or export the tuning after applying new keyboard edits. The imported collection is finite and its **Transpose** control shifts the whole snapshot. Turkish snapshots also show fractional 53-comma positions after individual cent edits.

**Starting degree** and **Visible notes** choose the camera's playing range. Dense tunings start with eight broad note bands. Select a later starting degree to reach all 53-EDO or 128-EDO pitches. Imported keyboard snapshots start near the piano octave displayed on the Mac. Finger-chord assignments follow the selected starting degree, and the guide shows their sounding pitches before playback.

Scale-degree chords use degrees 1, 3 and 5 above the chosen position in the scale. Fixed major, minor, sus4 and dominant seventh shapes apply their intervals above the selected root. The built-in synth renders fractional pitches directly. For example, MIDI pitch 69 is 440 Hz and 69.5 is approximately 452.89 Hz.

## MIDI for Logic or other instruments

On the Mac, choose **MIDI · Logic or another instrument**. **Use Logic Pro Virtual In** requests MIDI access and selects the uniquely named port without sounding a note. In Logic enable this input under **Settings → MIDI → Inputs** and choose it on a record-enabled software instrument track. Use **Send test note** to check the chosen route. The receipt records the destination and channel sent by this player. To use a physical keyboard with Helper, set the Logic track's input to **All** and use the chosen channel for both the keyboard and Helper. **NoSpeaker Haptic MIDI In** feeds Tihulu's trackpad vibration service.

Microtonal MIDI gives each distinct camera pitch its own channel, starting after the selected primary channel and skipping channel 10. Use a receiver that handles pitch bend on each channel independently with a ±2-semitone range. Reserve those channels or give each player its own MIDI destination.

In **Chords + Helper** or **Melody + Helper**, choose **Camera notes** to control the camera instrument. Each held note receives modulation, filter, expression or sustain on its own channel. Pitch bend moves the entire chord by up to 150 cents in either direction, leaving room for each note’s tuning offset. Releasing this Helper returns the chord to its original tuning. When camera sustain is active, a lifted note keeps its pitch and channel until pedal-up. If all member channels are busy, new gestures wait for a free channel.

Choose **Keyboard on the primary channel** to direct the Helper to that channel and release camera keys when the playing hand opens. An instrument that treats the primary channel as an MPE master may itself distribute master controls. **Helper only** targets the keyboard directly. Local synth mode applies the Helper to its own sound.

## Mobile use

On a private LAN, open the HTTPS address shown in **Phone & Tablet Connection**. **Open Hand Studio** under **Play on this device** plays the local browser synth or a MIDI destination available on that device. A Jam player uses the Mac invitation and **Play → Webcam Music** for notes and controls assigned by the Mac. The two paths have different MIDI destinations. Full Hand Studio scale and chord choices apply to its local synth/direct MIDI route. The paired route uses the host patch. With a standard-MIDI group session and Logic, open **Mobile group controllers → Camera scale on a Logic track** on the Mac. Select the player, scale, tonic and first degree. Choose **Save camera tuning for Logic (.pst)…**. On the software instrument track listening to that player's named port, open **MIDI FX → Scripter → Load Setting**, load the file and use **Per-note detune** with a compatible instrument. Repeat for other players to give them different tunings. The phone keeps the host's logical key labels. Scripter applies the scale after the notes reach Logic. The paired camera plays the first eight mapped key slots. Change the first degree in the export to reach a different window of a dense scale.

The lightweight Mac player contains the pinned MediaPipe runtime, WASM and model. The camera feed and detection run on-device. See the vendor notices in the download. Build the native Preview with these bundled resources for the new front page. The project also retains its older keyboard input and webcam tools under **Keyboard & MIDI tools**.


## Camera guide and finger chords

The note bands follow the palm center from low to high. If a playing hand briefly disappears, its skeleton disappears while its notes and same-hand expression can continue. Under **Camera settings → When a playing hand briefly disappears**, choose **Release immediately**, **Hold briefly · 120 ms**, or **Hold short gaps · 250 ms** (default). The hold window runs from the last sighting. The player releases notes on the next tracking or watchdog check when it expires. The default can cover two missed hand predictions on a continuing video stream. The stale-frame guard releases music when the last accepted capture becomes 150 ms old, and rejects observations already that old when delivered. Consecutive captures use their capture timestamps to measure the gap, so ordinary recognition time is counted once. Repeated capture timestamps cannot renew that deadline or change the current gesture. Opening a pinch, confirming a fist in a finger-chord layout, or pressing Stop still releases the notes. Preview a band with an open hand, pinch thumb and index together to sound it, and separate them to release. The finger-chord layouts use the five numbered chord names on camera. Hold up the number, make a fist to release and open that number again to reattack. The Jazz progression starts with ii7, V7 and Imaj7 in a major scale. My five chords assigns each number independently. Choose a root and scale to transpose the guide and the generated pitches together.

### Choose the camera effects

Choose **Helper only** under **Play with**. **Camera effects** opens directly beneath it, with checkboxes for **Vibrato**, **Expression**, **Filter**, **Pitch bend** and **Sustain**. Select one effect or several together before starting the camera. The selected rows are highlighted, and each row shows the movement that controls it. The descriptions update when expression and vibrato use separate height and proximity movements. **Stop & release** makes the checkboxes editable again.

**Helper · one height control** keeps the single palm-height assignment available. Its **Choose multiple effects…** button opens the combined-gesture checkboxes with the current assignment selected. A separate set of checkbox choices is remembered for **Finger chords + Helpers · one hand**, where the chord hand can control expression, vibrato and filter together.

| Effect | Gesture |
| --- | --- |
| Vibrato · mod wheel CC1 | Raise your palm for more modulation. For audible vibrato, select a receiving patch that maps its mod wheel to vibrato depth. |
| Expression · CC11 | Raise your palm. With vibrato also selected in keyboard Helper, move your palm closer to the camera for more expression while height continues to control vibrato. The tracker estimates proximity from apparent palm size. |
| Filter · CC74 | Rotate your wrist to sweep the filter. |
| Pitch bend | Pinch your thumb and index finger, then slide sideways. Open the pinch to release the camera bend. |
| Sustain · CC64 | Show an open hand, then hold a fist for sustain. With **Latch sustain on each fist** selected, make and reopen a fist to toggle the pedal. |

For example, select only **Expression** and **Pitch bend**. Raise the hand to swell a held keyboard note, then pinch and slide sideways to bend it. Camera tracking loss and Stop release the effects the camera owns. To combine physical wheel and pedal input with the camera, choose your physical keyboard in **Keyboard input to combine with camera controls**, use the same MIDI channel and select only the merged output on the Logic track.

For same-hand chords, choose **Finger chords + Helpers · one hand**. Finger count selects the chord and a fist releases it. Tick any combination of **Vibrato**, **Expression** and **Filter**. With both vibrato and expression active, raising your hand increases expression and moving closer increases vibrato. With just one of those two active, height controls it. **Finger chords + Helper · two hands** assigns a separate hand to one Helper.

The paired Jam camera displays its host-advertised playing surface. Open Hand Studio to use all eleven layouts with the device synth or a browser MIDI output.

## Lightweight private Wi-Fi player

The camera ZIP includes **Mac-Telefon-Tablet.command**. Open it on the Mac and use the printed HTTPS address on phones and tablets connected to the same private network. The server supplies the player and pinned camera assets to each device. Camera recognition and audio run on each participating device. **Telefon-Tablet.txt** explains first-time certificate trust and the location of the public certificate. The private server identity stays on the Mac. The launcher reuses its certificate on subsequent launches at the same address. An address change or certificate renewal requires renewed device trust.

The static server has a bounded pool of 48 file-transfer workers. Twelve simultaneous TLS file clients and a stalled TLS handshake are covered by the local server test. Actual simultaneous camera performance depends on the participating devices and wireless network. Native Mac MIDI sessions use the existing invitation and player-capacity controls.

## Local Drum Pads and Air Drums

Open **Drum Pads & Air Drums** from Hand Studio and choose **Enable sound**. Eight drum pads play the device's built-in percussion. Touch screens accept simultaneous pads, and the computer keyboard uses A S D F G H J K. A phone can also use **Phone air stick**. Choose the strike sound and sensitivity, enable the motion permission, hold still until Ready appears, and make a small controlled stroke. Each stroke uses its acceleration to set loudness. A quiet interval rearms the next strike. Changing the sound or sensitivity starts a fresh arming interval.

The local instrument releases its percussion on Stop, page hiding and interrupted audio. Suspended audio shows an explicit resume button. Missing sensor samples clear the armed stroke, and fresh still samples restore readiness. In the native paired player, the Mac pairing link returns to the host-routed Air stick when that route is needed.
