# Hand Studio Preview

Open **Webcam Music** on the Mac and choose **Play camera with built-in sound** when the player is bundled. The standalone download starts the same player from **Mac-Kamera.command** on loopback. In the local browser player select **Start camera**, face the camera with a relaxed open hand and look for the coloured joints. The model tracks 21 landmarks per detected hand. It can start with you already in view.

## First sound

1. Select **Melody**, **Major** and **This device · synth**. Choose **Test synth sound** beside the output above the camera to hear middle C. Then choose **Start camera** and allow camera access.
2. Open your hand until its card says **pinch to play**. Bring the tip of your thumb to the tip of your index finger to start a note. Move the whole hand upwards to play higher. Separate your fingertips to release.
3. Choose **Stop & release** to change roles, tuning or output. **Mirror view** lets your on-screen movement follow your own left and right. You can switch to your DAW or another tab while playing. Active MIDI and accompaniment continue as long as the browser runs the page. Camera gestures need fresh video frames. Closing or freezing the page releases its notes. During a brief loss of video the player releases camera notes and returns its Helper controls to neutral. When fresh frames return, open the hand and pinch again. The camera stays open through a delivery gap or slow recognition. It resumes on fresh video. If the device ends the stream, choose **Start camera** again. **Camera settings** shows received video frames, completed hand checks and the duration of the latest check. A delayed hand can be recognized while its musical output is paused.

The **Play with** menu has eleven layouts:

| Play with | Movement and sound |
| --- | --- |
| Melody | Open the hand, then pinch to play the selected degree. |
| Chords | Open the hand, then pinch to play the selected chord shape. |
| Two melodies | Arm each hand separately. Each can hold its own note. When both hands share a pitch, it sounds until the last hand releases. |
| Melody + Helpers | Start the melody hand on the left of the visible frame and the Helper hand on the right. Swap reverses the roles. |
| Chords + Helpers | Pinch chords with one hand and control the selected effects with the other. |
| Helpers | Play notes on a keyboard and select any combination of the nine effects beneath Play with. Each effect shows its gesture. |
| Two Helpers | Each hand has its own effect checkboxes. Assign each controller to one hand. |
| Finger chords · 1–5 | Show a stable finger count to play its displayed chord. Make a fist to release. |
| Finger chords + Helpers · one hand | Finger count selects the chord; that same hand also controls its selected effects. |
| Finger chords + Helpers · two hands | The chord hand and the separate Helper hand each have an effect bank. Assign each effect to one bank. |
| Finger chords + Melody · two hands | The hand starting on the left plays finger chords and their selected Helpers. The hand starting on the right pinches independent melody notes. Swap reverses the roles. |

**Instrument → Sound bank** groups 52 playable sounds into 11 families. Type an English or Turkish name, choose the matching instrument and press **Preview chord**. The preview uses the first playable chord in your finger bank or chord lanes, including its per-note tuning. You can hear it before starting the camera. For example, load Ayrılıq, choose Kanun and compare it with Oud or Warm pad. Search accepts plain letters such as `baglama` and `kemence`. The preview respects the note limits and stays on this device.

The catalogue includes 49 locally synthesized instrument models and the three original waves. No recordings or extra audio downloads are required. A live sound change affects the next note attack. Held tones, shared legato notes and sustain tails finish with their original sound. Stop and replay a chord to hear all of it with the new instrument. The studio remembers your selection. Named instrument and song setups also retain it. Factory songs keep your selected sound. In **MIDI** mode choose the instrument in the receiving DAW. Changing the local sound sends no program change.

The built-in synth sends sound to this device's selected speaker or audio interface. During playback, **Device synth ready** confirms that the browser audio context is running. If the browser interrupts audio, **Enable sound** restores it from a new tap. An unanswered audio-activation request leaves the camera and **Stop & release** available. The test receipt appears after its C4 has been generated. Check the device's output volume to listen to it.

Choose vibrato, pitch bend, expression, volume, sustain, portamento, filter, wah or modulation. An external instrument determines how it responds to the corresponding MIDI messages. The device synth implements these controls locally. An open palm engages continuous Helpers. The selected lift policy determines whether their values return or hold after a gesture ends. Sustain releases on hand loss. Widely separated hands are easiest to distinguish. If tracking loses their identities during overlap, separate and reopen them before the next note.

## Accompaniment

Open **Accompaniment**, enable **Drum sequencer** and select **On note or chord**. The first played note starts the pattern. Releasing the last note stops it. The camera, a finger chord, a playable repertoire note, and a routed keyboard can supply the trigger. **Latch** lets a rhythm continue after release. Uncheck it or use **Stop accompaniment** to silence the latched rhythm. For a backing beat before anyone plays, choose **Run continuously** and start the transport.

**Accompaniment → Drum kit** uses the 20 Air Drums kits independently of the groove. Try the Darbuka kit over the hand-percussion pattern, or Brushes over Bossa nova. Changing kits leaves the 16 steps, tempo, trigger, mutes and latch intact. Duplicate mapped MIDI notes on a step play once. The kit is saved with the accompaniment and in your named presets.

**Drum style** loads one of eight editable patterns. Each of the four lanes has its own instrument, 16 steps and mute switch. Muting the hi-hat silences its repeating hits. **Custom groove** recalls your most recent edited pattern. MIDI percussion uses channel 10. **Drum sequencer metronome** adds a quarter-note click only while the drum pattern runs. It starts off and uses high wood block (GM 76) on MIDI. The score player has a separate **Metronome** checkbox next to the performance controls, off by default. The arpeggiator and bass follow played pitches. Turn off the direct chord to hear those parts on their own.

## Choose a chord octave

In Free play, choose a finger-chord layout and open **Edit these five chords**. On the finger you want to change, use **Chord octave · bass note**. The menu labels show the lowest sounding note. For example, moving a root-position C-major chord from C4 to C3 moves E4 and G4 to E3 and G3. Each other finger keeps its own register. Custom per-note tuning and inversions carry across the move.

In **Song**, choose the accompaniment style, section bank and finger before adjusting that chord’s octave. The edited pitches appear in the chord preview. Save the song preset to reuse the assignment. In the **Chords** and **Chords + Helpers** layouts, the chord octave control sets the register of the chord part across its pitch lanes.

## Pitch and chords

Choose **Scale collection**. For makam, select **World → Turkish / Anatolian**, then choose the tuning in **Scale or makam**. **Experimental** groups the equal divisions of the octave. The camera and the Mac use the same 113 collections: 16 chord scales, 17 jazz scales and 80 additional tuning references. The World collections include Turkish/Ottoman makam, Persian and Arabic references, historical tunings and equal divisions up to 128-EDO. **Tuning details & personal scales** shows the degrees in cents, tuning notes and the source. Turkish 53-part references also show their comma positions. Eight finite references stop at their documented last degree. The other 105 collections repeat at the octave.

For an audible comparison, choose **Turkish / Anatolian → Uşşak · 53-comma**, set the root to C4 and pinch the second degree in **Melody**. Stop and select either Uşşak second-degree variant. The theoretical model uses 8/53 of an octave above the tonic, and the two variants use 7/53 and 6/53. Each has its own pitch on the camera guide and in the output. The separate **Classical & chord scales** collection also includes the Mac's 12-TET makam-inspired arranging choices.

To play your own saved scales, use **Scale workspace → My scales & favorites → Export saved scales for Hand Studio…** on the Mac. Open the JSON file under **Tuning details & personal scales** on each device where you want to use it. **My scales** includes the saved names, tonics and individual cent offsets for this session.

For applied World keyboard edits, select **Scale lock** in the Mac's keyboard scale panel and choose **Play this tuning with camera** below the piano octave. Hand Studio opens with the keyboard's permitted pitches, individual-key cent edits and original input-key labels. This snapshot includes every mapped keyboard octave and preserves different edits in different octaves. **Save camera tuning for phone…** writes the same snapshot as JSON for importing on a phone or tablet. Reopen or export the tuning after applying new keyboard edits. The imported collection is finite and its **Transpose** control shifts the whole snapshot. Snapshots of 53-division references also show fractional comma positions after individual cent edits; AEU ratio references retain their distinct cent values.

**Starting degree** and **Visible notes** choose the camera's playing range. Dense tunings start with eight broad note bands. Select a later starting degree to reach all 53-EDO or 128-EDO pitches. Imported keyboard snapshots start near the piano octave displayed on the Mac. Finger-chord assignments follow the selected starting degree, and the guide shows their sounding pitches before playback.

Scale-degree chords use degrees 1, 3 and 5 above the chosen position in the scale. Fixed major, minor, sus4 and dominant seventh shapes apply their intervals above the selected root. **Individual notes & cents** gives every voice its own written note, octave and tuning offset. The built-in synth renders fractional pitches directly. For example, MIDI pitch 69 is 440 Hz and 69.5 is approximately 452.89 Hz. The [World tuning audit](../studio/docs/WORLD_TUNING_AUDIT.md) identifies the source models and distinguishes 53-EDO, AEU ratios, measured collections and idealized references.

## MIDI for a DAW or hardware instrument

On the Mac, choose **MIDI · DAW or hardware instrument**. **Use Logic Pro Virtual In** requests MIDI access and selects the uniquely named port without sounding a note. In Logic enable this input under **Settings → MIDI → Inputs** and choose it on a record-enabled software instrument track. Use **Send test note** to check the chosen route. The receipt records the destination and channel sent by this player. To use a physical keyboard with Helper, enable both MIDI inputs on the DAW instrument track and use the chosen channel for both the keyboard and Helper. **NoSpeaker Haptic MIDI In** feeds Tihulu's trackpad vibration service.

In **Output → MIDI tuning**, choose **Melody · one channel** for a flute, organ, or other instrument that accepts ordinary pitch bend. Select the MIDI channel the instrument listens to and set its bend range to **±2 semitones**. A single note keeps its assigned cents. A chord plays its highest note. Channel 10 carries drums.

Choose **Chords · automatic channels** to play independently tuned notes together. When a scale or chord needs microtonal tuning, each sounding pitch gets its own channel, starting after the primary channel and skipping channel 10. For a Logic instrument that supports MIDI Mono Mode, select primary channel **1** here. Set the track’s MIDI input and output channels to **All**, the instrument’s common channel to **1**, and its Mono Mode Pitch Range to **2**. Reserve the note channels or give each player a separate MIDI destination.

With automatic microtonal routing in **Chords + Helpers** or **Melody + Helpers**, choose **Camera notes** to control the camera instrument. Each held note receives the selected effects on its own channel. Pitch bend moves the entire chord by up to 150 cents in either direction, leaving room for each note's tuning offset. **Return on Lift** restores the selected tuning after the bend pinch ends. **Keep Last Value** holds that bend. When camera sustain is active, a lifted note keeps its pitch and channel until pedal-up. If all member channels are busy, new gestures wait for a free channel.

Choose **Keyboard on the primary channel** to direct Helpers to that channel and release camera keys when the playing hand opens. An instrument that treats the primary channel as an MPE master may itself distribute master controls. **Helpers** targets the keyboard directly. Local synth mode applies Helpers to its own sound.

## Mobile use

On a private LAN, open the HTTPS address shown in **Phone & Tablet Connection**. **Open Hand Studio** under **Play on this device** plays the local browser synth or a MIDI destination available on that device. A Jam player uses the Mac invitation and **Play → Webcam Music** for notes and controls assigned by the Mac. The two paths have different MIDI destinations. Full Hand Studio scale and chord choices apply to its local synth/direct MIDI route. The paired route uses the host patch. With a standard-MIDI group session and Logic, open **Mobile group controllers → Camera scale on a Logic track** on the Mac. Select the player, scale, tonic and first degree. Choose **Save camera tuning for Logic (.pst)…**. On the software instrument track listening to that player's named port, open **MIDI FX → Scripter → Load Setting**, load the file and use **Per-note detune** with a compatible instrument. Repeat for other players to give them different tunings. The phone keeps the host's logical key labels. Scripter applies the scale after the notes reach Logic. The paired camera plays the first eight mapped key slots. Change the first degree in the export to reach a different window of a dense scale.

The lightweight Mac player contains the pinned MediaPipe runtime, WASM and model. The camera feed and detection run on-device. See the vendor notices in the download. Build the native Preview with these bundled resources for the new front page. The project also retains its older keyboard input and webcam tools under **Keyboard & MIDI tools**.


## Camera guide and finger chords

The note bands follow the palm center from low to high. Preview a band with an open hand, pinch thumb and index together to sound it, and separate them to release. The finger-chord layouts use the five numbered chord names on camera. Hold up the number, make a fist to release and open that number again to reattack. The Jazz progression starts with ii7, V7 and Imaj7 in a major scale. **My five chords** assigns each number independently.

If a playing hand briefly disappears, its skeleton disappears while its notes and same-hand continuous controls can continue. Under **Camera settings → When a playing hand briefly disappears**, choose **Release immediately**, **120 ms**, **250 ms** (default), **500 ms**, or **1 second**. The hold window runs from the last sighting and requires fresh camera frames throughout. The player releases notes on the next tracking or watchdog check when it expires. The stale-frame guard still releases music when the last accepted capture becomes 150 ms old and rejects observations already that old when delivered. Consecutive captures use their capture timestamps, so ordinary recognition time is counted once; repeated timestamps cannot renew the deadline. Opening a pinch, confirming a fist or pressing Stop releases the notes. Missing hands release sustain even during a note hold window.

**Finger-count debounce** accepts 40–500 ms, and **Matching hand checks** accepts 1–5. The defaults are 100 ms and two matching checks. Both conditions must be satisfied before a new finger count selects a chord. Increasing either setting gives transient finger shapes more time to settle and delays a deliberate change. **Legato chord changes** keeps common pitches sounding between chords. Turning it off rearticulates newly confirmed chord changes while preserving a pitch still held by another playing source.

### Choose Helpers in every combination

Choose **Helpers**, **Melody + Helpers**, **Chords + Helpers**, **Two Helpers**, or a finger-chord layout with Helpers under **Play with**. The **Helpers** fieldset opens directly beneath it, with all nine effect checkboxes. Select one effect or combine several before starting. Each selected row explains its current gesture. **Two Helpers** and **Finger chords + Helpers · two hands** show two banks. In the latter, one bank belongs to the chord hand itself and the other to the separate Helper hand. A controller assigned to one bank becomes available to the other when cleared. **Stop & release** makes assignments editable again.

To reassign a movement, check the effect and open its gesture menu. For example, choose wrist rotation for **Expression**, palm height for **Filter Cutoff**, and a thumb–middle pinch for **Vibrato**. You can now turn your wrist to shape the level of a held chord, raise your palm to open the filter, and add vibrato by touching two fingertips. Selecting the same movement for two effects controls both together. Choose the automatic option to restore an effect's original gesture for that layout.

The player saves Helper choices separately for each layout and hand bank in the current browser when local storage is available. Reopen the same site at the same address and port, then select the layout to recall them. For a repeatable local address, use a fixed port, for example `./Mac-Telefon-Tablet.command --port 8443` on the LAN. In a two-role layout, swapping sides moves the assignments with their role. Free play and Song performance use the assignments of their active camera layout. Configure the hands before **Start camera**, or use **Stop & release** to change a running setup.

Each Helper hand has **Return on Lift** and **Keep Last Value** choices. Return resets continuous values when the hand disappears and centers a released default bend pinch. Keep retains the last continuous values and continues a new default bend pinch from its retained position. Missing hands release sustain. A stale video stream, camera interruption, page freeze or Stop resets owned controls under both policies.

Each bank has **Gesture sensitivity** from 0.25× to 4× and **Smoothing** from 0 to 0.95, displayed as 0–95%. The defaults are 1× and 0%. Greater sensitivity reaches the control extremes with less movement; greater smoothing makes continuous changes more gradual. Smoothing uses elapsed capture time so the response does not depend on a fixed camera frame rate. These settings apply to that bank's selected continuous controls. Sustain remains a hold or latch gesture.

| Effect | Automatic gesture |
| --- | --- |
| Vibrato · CC76/77 | Move the palm closer to the camera. The device synth adds vibrato rate and depth to its sound settings; external MIDI sends rate and depth controllers. |
| Pitch bend | Pinch thumb and index finger, then slide sideways. The lift policy determines the bend value after opening the pinch. |
| Expression · CC11 | Raise your palm. In a separate or keyboard Helper bank with Modulation also selected, move closer to the camera while height controls Modulation. |
| Volume · CC7 | Raise your palm to change volume. It can share height with another selected effect. |
| Sustain · CC64 | On a Helper hand, open to arm and hold a fist; on a finger-chord hand, hold thumb and middle finger together. Select the bank's latch option to toggle with each gesture. |
| Portamento · CC5/65 | Open thumb and index farther apart to lengthen the glide. A fist turns glide off. The local synth glides between departing and arriving pitches. |
| Filter · CC74 | Rotate your wrist to sweep the filter. |
| Wah · CC4 | Move the palm sideways. The device synth sweeps its wah filter; the receiving MIDI instrument determines its CC4 response. |
| Modulation · CC1 | Raise the palm on a Helper hand. On a finger-chord hand with Expression also selected, move closer to the camera while height controls Expression. |

The tracker estimates proximity from apparent palm size. Several selected effects can share a movement; the displayed hints describe that bank's assignments. Local **Vibrato** adds up to 40 cents of depth and 4 Hz to the configured vibrato, while **Modulation** independently adds up to 42 cents of depth. Pitch bend and vibrato retain each voice's underlying tuning. Portamento is the control that deliberately moves between baseline pitches.

For example, select **Expression** and **Pitch bend**. Raise the hand to swell a keyboard note, then pinch and slide sideways to bend it. To combine physical wheel and pedal input with camera Helpers, choose the keyboard in **Keyboard input to combine with camera controls**, use the same MIDI channel and select the merged output on the DAW track.

For **Finger chords + Helpers · one hand**, show a stable finger count to select a chord. The chord holds its assignment during a pinch used by an enabled effect. Release the pinch and show a stable finger shape to choose the next chord. A confirmed fist releases the chord. The chord hand reserves the fist for this action. A dedicated Helper hand can assign a fist to an effect. These chord-hand controls also work in **Finger chords + Helpers · two hands** and **Finger chords + Melody · two hands**.

The paired Jam camera displays its host-advertised playing surface. Open Hand Studio to use its eleven visible layouts with the device synth or a browser MIDI output.

### Edit the five finger chords

Select **First five degrees in range** or **Jazz progression**, then choose **Edit these five chords**. This opens an editable copy of all five assignments. Each finger can use a factory chord or **Custom notes…**. Choose **Edit notes** beside an assignment to change its name and representation.

| Choose notes by | What the editor preserves |
| --- | --- |
| Scale degrees | Increasing degrees beginning with 1, such as `1, 3, 5`. Each degree takes its exact pitch from the selected scale or makam. Root degree 1 starts at the selected **Starting degree**. |
| Semitone intervals | Increasing intervals beginning with 0, such as `0, 3.8, 7.02`, measured above the selected root degree. Decimal intervals retain fractional pitches. |
| Individual notes & cents | Each voice has its own **Note**, **Octave** and **Cents** value, with offsets from −200 to +200 cents. **Add note** and **Remove** change the voicing. These absolute notes keep their pitches when the Free play scale or root changes. |

**Inversion** is available for individual notes. It raises the chosen number of lowest sounding voices by one octave and preserves their cent offsets. Each chord supports 1–12 distinct sounding pitches within MIDI 0–127. The preview shows every resulting pitch. Invalid values, duplicate voices or an out-of-range inversion prevent playback until corrected.

Changing representation preserves the sounding pitches at the moment of conversion. Converting to individual notes resolves the current scale and root into note-and-cent rows. Returning to scale degrees succeeds only when each pitch exactly matches that scale; returning from absolute notes also requires the bass to match a degree in the selected range. An incompatible conversion leaves the existing definition in place and explains the mismatch.

The camera guide and output use the same edited definitions. With automatic channel routing, any fractional voice selects per-note microtonal MIDI, including when the selected scale is equal-tempered. A running session keeps its own copy of the five definitions; Free play edits remain in the current page session.

## Named presets and studio views

On first use Hand Studio opens in English in **Basic**, with the camera, instrument, common Helpers and output controls. Select **Türkçe** to use Turkish. The browser remembers the language. **Pro** adds gesture assignments, detailed tuning, synth controls, tracking settings and note audition controls. The view choice is remembered on this device. A chord bank can be loaded and played in either view.

Open **Repertoire stage** to choose the piece for a performance. In **World**, choose a country or tradition, then optionally narrow the list by scale or makam. **Jazz** includes a **Microtonal jazz** filter. **Open on stage** shows the selected piece, playing tip, source and five finger assignments. Hold a card to play it, or use the camera. The transport plays the supplied practice phrase or the five-pad exercise shown for that bank. *Kimseye Etmem Şikâyet* also has its full score, sections and accompaniment choices. The stage and the instrument use the same output setting.

Open **Song presets → World**, choose a tradition and select a title. For example, **Turkish / Anatolian** includes *Kimseye Etmem Şikâyet* and *Üsküdar’a Gider İken (Kâtibim)*. **Jazz** and **Experimental** are separate collections. Each entry has five finger assignments, a playing tip and a source. Use the optional scale filter to narrow a long list. Choose **Load finger assignments** for live playing. To start, choose **Start camera** and hold up the number of fingers shown in the guide. With playback stopped, select a finger card to open its assignment. You can also expand that finger under **Chord assignments**.

To keep a setup, stop playback, open **Song presets**, enter a **Preset name** and choose **Save new preset**. Reopen **My presets** to load it after restarting. Saving a different name creates a separate entry. **Update loaded preset** updates the named setup you loaded. Device storage keeps instrument layouts, the selected scale, five voicings with octave and individual cents, Helpers and synth settings. Scored presets keep accompaniment banks, tuning, tempo, loop, metronome and performance mode. MIDI destinations and camera permissions stay with the current device. The web, embedded Mac app and standalone camera each keep their own library. Open the standalone launcher with the same browser profile to recover its library. It uses port 47813 on each launch.

## Song performance

Choose **Song presets → World → Turkish / Anatolian → Kimseye Etmem Şikâyet → Open full score**. **Listen · melody & accompaniment → Play song** starts the score with the selected accompaniment through the current output. The default output is the device synth. The other performance choices combine automatic score parts with live playing:

| Performance | Automatic part and live action |
| --- | --- |
| Play melody · automatic accompaniment | The arrangement supplies accompaniment. Choose **Start camera**, arm the melody hand and pinch notes in the song's tuning. |
| Play finger chords · automatic melody | The score supplies the melody. Show 1–5 fingers for the displayed main or meyan bank. **Other hand** can remain unused, control Helpers, or play the melody itself. Choosing Melody switches off the automatic melody. |
| Play melody & chords · two hands | One hand selects finger chords; the other pinches melody notes. **Play song** advances the score position and section cues while you supply both musical parts. |
| Melody only | Listen to the score melody and follow the sounding notes and their tuning, without accompaniment. |

The five finger assignments and sounding pitches appear beside the camera during performance. Expand **Position & section cues** to see the current chord, next chord and phrase. In Pro, **Tuning & accompaniment → Audition tuned notes** lets you choose pitches to hold and hear alongside the chord pads. Each held note has independent ownership. Main and meyan chord banks follow the score position. **Pause** releases the automatic parts and retains the position; **Stop & release** or **Panic** releases all owned playback and controls. Choose **Play song** to resume from the current position, or select a phrase or position explicitly.

**Practice** provides tempo, phrase loops and Curcuna metronome patterns. **Accompaniment** offers **Traditional / Makam**, **Turkish Quartal Harmony** and **Western Minor Harmony**. These accompaniment choices are editable arrangements. Under **Tuning & accompaniment**, choose the score's 53-EDO reference, the AEU ratio reference, the labelled initial F-sharp proposal, or 12 equal divisions. Edit pitch-class cents and individual chord voices separately. Stop playback to change tuning or voicings. **Export song file** downloads the settings and chord banks; **Load a song preset** validates and restores them.

See the [song performance and tuning guide](../studio/docs/KIMSEYE_ETMEM_SIKAYET.md) for the score structure, source decisions, chord-bank reasoning and practice details. **Score & credits** opens the separate song-data attribution and CC BY-NC-SA 4.0 terms. The player software retains the repository's existing software license policy.

## Shape the built-in sound

Choose **This device · synth** and open **Shape sound & effects**. The controls work while the local synth is running. Their values show seconds, milliseconds, percentages or the relevant frequency units. **Reset sound settings** restores the initial sound.

| Section | Controls |
| --- | --- |
| Envelope | Attack, decay, sustain level and release. Sustain level sets the held note's amplitude. |
| Filter & vibrato | Low-pass or band-pass, cutoff, resonance, vibrato rate and depth in cents. Camera modulation and filter gestures combine with these sound settings. |
| Delay | Time, feedback and mix. Feedback is bounded below unity. |
| Compressor | Threshold, ratio, attack and release. A ratio of 1 uses the uncompressed signal. |
| Arpeggiator | Off, Up, Down, Up & down or As played, with 0.5–12 notes per second. It follows exact chord pitches and the selected sustain gesture. |

Ordinary note release follows the selected envelope. Stop and camera interruption retire voices, scheduled arpeggio steps and delay echoes promptly. The initial parameter values reproduce the earlier built-in synth sound. The waveform selector offers Triangle, Sine and Sawtooth.

## Lightweight private Wi-Fi player

The camera ZIP includes **Mac-Telefon-Tablet.command**. Open it on the Mac and use the printed HTTPS address on phones and tablets connected to the same private network. The server supplies the player and pinned camera assets to each device. Camera recognition and audio run on each participating device. **Telefon-Tablet.txt** explains first-time certificate trust and the location of the public certificate. The private server identity stays on the Mac. The launcher reuses its certificate on subsequent launches at the same address. An address change or certificate renewal requires renewed device trust.

The static server has a bounded pool of 48 file-transfer workers. Twelve simultaneous TLS file clients and a stalled TLS handshake are covered by the local server test. Actual simultaneous camera performance depends on the participating devices and wireless network. Native Mac MIDI sessions use the existing invitation and player-capacity controls.

## Local Drum Pads and Air Drums

Open **Drum pads & two-pen camera kit** from Hand Studio and choose **Enable sound**. Eight drum pads play the device's built-in percussion. Touch screens accept simultaneous pads, and the computer keyboard uses A S D F G H J K. A phone can also use **Phone air stick**. Choose the strike sound and sensitivity, enable the motion permission, hold still until Ready appears, and make a small controlled stroke. Each stroke uses its acceleration to set loudness. The default **Flow - lift and strike** response learns the first strike's direction and accepts a measured return followed by a new strike. A return alone does not play. **Separate hits - hold still** retains the original quiet reset. Changing the sound, response or sensitivity starts a fresh arming interval.

The local instrument releases its percussion on Stop, page freeze or close, and interrupted audio. Suspended audio shows an explicit resume button. Missing sensor samples clear the armed stroke, and fresh still samples restore readiness. In the native paired player, the Mac pairing link returns to the host-routed Air stick when that route is needed. A complete current bundle shares the same stroke detector and exposes soft, normal and firm sensitivity plus rebound or quiet response. The paired route retains its independent 80 ms note pulse, 150 ms minimum strike interval and acknowledgement/expiry safeguards. The local browser instrument can accept a faster measured series; neither path promises a hardware latency or a physical maximum playing speed.

### Two pens on camera

Keep both pen tips in view and choose **Start pen camera**. In **Open lanes**, move sideways to choose one of four sounds, then make a short downward wrist stroke at a comfortable height. The same sounds are available along the height of the lanes. Lift the tip a little and tap again for a roll. Select **Expand stage** to fit the playing area to the window. Use **Exit large stage** or press Escape to return to the controls while the camera keeps running.

For a spatial layout choose **Drum kit**. **Edit kit** lets you select a piece, drag it, resize it by its handle, change its drum sound, or add and remove pieces. Position and size fields support precise placement with a keyboard. Layout and mirror preferences are saved in this browser. Return to **Play kit**. Aim at a drum or just above its top edge. The highlighted head and the name beside the numbered tip show which drum is ready. Make a short downward tap and lift slightly to repeat it. To change drums with the same stick, move it sideways as it rises, then tap when the next head is highlighted. When moving to a different playing height, you can also hold the pen steady for about a quarter of a second and begin a new downstroke from there. You can strike through the upper edge with a wider motion. Each pen can play its own drum on the same frame. Stroke speed controls velocity. Editing and sampling pause strikes.

**Shaft tracking** follows both edges of a plain pen and checks where its body ends. A pen can hold still or move slowly sideways. For a thin or reflective pencil, choose **Mark both pens**, tap the striking tip and then the centre of that pen's shaft, and repeat for the other pen. Marked thin neutral and colored shafts can use a detailed crop from the original camera image. Colored crops must still match the marked ink; another colored pen cannot inherit that identity. Front and rear cameras remember their marks separately.

A pen's number remains reserved when it leaves view. A similar stationary object in the room cannot claim it merely by sharing its color; moving or returning material must provide fresh image evidence. This also applies to previously saved **Classic** and **Sampled pens** tracking modes. A detailed colored crop refines an independently measured free end without moving the number to a patch farther along the barrel. Moving the grip up a thin colored pen can shorten its visible body while its exposed tip remains tracked.

A solid numbered tag indicates a measured tip. A dotted ring can briefly carry its number close to the last measured tip when that tip is obscured. It fades after 140 ms without a new observation, or after 210 ms when a nearby part of the same shaft is still visible. A distant partial shaft cannot pull this ring away or extend its deadline. Only a measured tip can aim at a drum, move a piece, or start a hit. When the tip is fully lost, let it reappear before the next downstroke.

Each pen has a live readout showing **Tracked**, **Brief gap**, or **Searching**, its measured target and its accepted hit count. These readouts remain visible in the expanded stage. The performance bar shows the last accepted drum, resulting velocity and total hits from all inputs. **Clear count** resets those counters. Camera FPS and milliseconds of tracking work describe the actual processed frames, not audio or round-trip MIDI latency.

To place a drum using the camera alone, open **Edit kit** with the camera running and enable **Move with a pen**. Keep one tip visible. Rest it over the piece until it is selected, move it across the preview, and hold still at the new position to save. Lift the tip clear of that piece before selecting it again. Losing the tip or showing a second pen during the move restores the last saved position. Switch back to **Play kit** to drum with both pens.

**Automatic · shape and color** follows pen shafts. Move a faint pen briefly to bring up its cursor. To identify one particular pen, choose **Sample pen 1** or **Sample pen 2** and tap the barrel or cap in the paused image. The button reports **Color saved** or **Outline saved**. For a pale, reflective or grey pen, choose **Mark tip and shaft** in that paused image, tap the exposed striking tip, then the middle of the same shaft. **Retake frame** captures a new picture. Each camera direction remembers its own two pen references. **Clear pen samples** restores automatic acquisition. To lock an upright or downward-pointing pen to a specific visual end, choose **Tracking & calibration → Tracked end → Upper end** or **Lower end**.

If the camera picture is live but neither numbered cursor appears, press **Find missing pen**. Tap roughly where the pen is in the frozen picture. In the 3× close-up, tap its free striking tip and then the middle of its visible shaft. The tracker now follows that pen in a small region sampled directly from the camera. Repeat for the other pen. A dashed number marks the last saved or observed position while the camera searches. A solid number means a live tip was measured. If you move the pen while marking the paused picture, hold its free tip in view briefly. The tracker searches the full camera and confirms the relocated pen on successive frames before it can strike. The readout below the preview shows camera dimensions, processed frames per second and the number of live tips. Return to **Play kit**, move over the sound you want and tap down. A small lift prepares the next hit in the same place.

**Kit sound** offers 20 kits covering the four original setups, rock, brushes, funk, electronic and hip-hop kits, darbuka, davul, bendir, riq, Latin percussion, African percussion, samba and cajón. Use **Edit kit → Drum sound** to assign any of the 80 synthesized percussion voices to your pieces. The same kit is available on the quick pads, keyboard, phone stick and four camera lanes. Each page remembers its own selection. Kit changes leave the spatial layout in place. The original Studio kit and saved assignments remain available.

### Arrange, mix and keep a kit

**Edit kit** is silent. **Arrange pieces** offers standard, compact, left-handed and practice-grid layouts. Applying a layout keeps each piece's ID, sound and mixer settings. **Swap positions** exchanges two pieces' complete rectangles without exchanging their sound assignments. **Reset this position** restores one starter piece's position and size; other pieces remain where they are. For an added piece it uses the original add-piece rectangle. **Undo edit** and **Redo edit** keep up to 40 completed changes, including sound, mirror and surface choices. Canceling a pointer drag restores the previous geometry. Removing every piece is reversible, and applying a layout to an empty kit restores the starter pieces.

Each spatial piece has **Piece level** from 0% to 150% and an independent mute. In **Drum output → Feel & dynamics**, choose natural, light-touch, wide-dynamic or fixed-strength response. The response applies equally to local audio and MIDI; piece level is applied after it, and muted pieces stay silent even with fixed strength. **Tracking sensitivity** determines which motions become hits and remains separate from their resulting strength.

Open **My kits & files**, enter a name and choose **Save kit**. Up to 24 named setups are retained on the device; saving the same name updates it. Loading a setup enters silent edit mode. Choose **Play kit** to resume. **Export kit** writes a portable JSON file, and **Import kit** opens it in another web, desktop or plug-in instance. Import validates the file before replacing the current arrangement. It preserves kit geometry, sound styles, lanes and per-piece mixer settings; camera calibration and output ports remain local to the host. A Hand Studio FX editor stores these setups in its own DAW project state. The original un-named kit settings continue to load.

Physical camera, lighting, phone orientation and sensor cadence still need a rehearsal on the actual device. The automated fixtures exercise thin colored pens, alternating rolls, lost or ambiguous tips, sensor rebound and stale samples, silent editing, actual browser MIDI messages and project recall. They do not measure acoustic latency or establish physical-device acceptance.

For repeated strikes, let each pen rebound between downstrokes. In the spatial kit the tip can remain over the same piece throughout a roll. The player requests up to 60 camera frames per second and processes each new frame the browser delivers. The camera, lighting and browser determine the available rate.

**Drum output** starts with the device synth. For a drum instrument in your DAW, choose MIDI or dual output, find the browser's MIDI destinations, select the connected drum port and route MIDI channel 10 to a kit. The original Studio kit MIDI note assignments are kick 36, snare 38, closed hat 42, open hat 46, high tom 50, mid tom 47, low tom 45 and crash 49. Other kits use percussion-note equivalents on the receiving instrument. Its own samples determine the sound heard via MIDI. **Stop camera** releases the camera and its outstanding MIDI strikes. **Stop all** also silences the other drum inputs.
