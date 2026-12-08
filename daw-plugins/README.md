# Tihulu DAW plug-ins

English · [Türkçe](README.tr.md)

Play a software instrument on a DAW track with your hands, phone, Xbox controller, Touch Bar or lid pedal. Each Mac build contains six Audio Units for Logic Pro and six VST3s. The Linux build contains the six VST3s. The standalone Mac app and the public studios can also act as MIDI sources.

| Plug-in | Insert in | Performance |
| --- | --- | --- |
| **Tihulu Scale Piano** | Instrument | Play a 32-voice synth from the on-screen piano or MIDI. Choose among 113 scales and makams, or follow incoming tuned MIDI. |
| **Tihulu Hand Studio FX** | MIDI FX | Use a camera to play melody, finger chords and expression. Edit individual chord voices, choose a repertoire bank, save a setup or tap the drum pads. |
| **Tihulu Pocket Studio FX** | MIDI FX | Play the desktop Pocket editor or pair a phone as a wireless controller. Send pads, chords, sequencer parts, motion, hand-camera and touch controls to the track. |
| **Tihulu Gamepad Studio FX** | MIDI FX | Map up to four compatible gamepads to drums, notes, tuned chords and MIDI controls. Edit player mappings and use song banks or the sequencer. |
| **Tihulu Touch Bar** | MIDI FX | Play eight keys, a continuous control ribbon, momentary sustain or latched sustain. The editor has on-screen controls. |
| **Tihulu Lid Pedal** | MIDI FX | Convert supported lid-angle readings, a manual angle or DAW automation into expression, sustain, pitch bend or another selected control. |

## Install

**Mac.** Quit the DAW, extract the complete macOS ZIP for your architecture and double-click **Install Tihulu.command** inside the extracted folder. Keep the installer alongside **Components**, **VST3** and the checksum manifest. It verifies the package, installs in your user Library and runs Apple's Audio Unit validation. Reopen Logic. If an entry is missing, use **Logic Pro → Settings → Plug-in Manager → Tihulu → Reset & Rescan Selection**. Preview builds use ad hoc signatures.

For manual installation, copy the six `.component` bundles from **Components** into `~/Library/Audio/Plug-Ins/Components` and the six `.vst3` bundles from **VST3** into `~/Library/Audio/Plug-Ins/VST3`. Create the folders if needed. On Linux copy the six bundles from the Linux ZIP into `~/.vst3` and rescan your host.

## Hear the first note

1. **Logic Pro**. Create a **Software Instrument** track. In its **Instrument** slot, choose **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo**. Open the piano and click a key. Then choose one of the five controllers in a **MIDI FX** slot above it.
2. **REAPER**. Open the track's FX chain and place the desired Tihulu **VST3** controller before **VST3i: Tihulu Scale Piano** or another synth. When recording an external MIDI keyboard, choose the track input, arm the track and enable input monitoring. Other hosts need to forward plug-in MIDI, including CC and pitch bends, to the receiving instrument.
3. **Hand, Pocket or Gamepad**. Click **Hold test note** in the native FX panel and hold it. You should hear C4 from the downstream instrument. Release, then click **Open in browser** to open the full editor linked to this particular track. The editor's MIDI destination is **DAW track**. The MIDI **channel** controls which channel the receiving synth listens to.
4. On macOS, **Open in plug-in** also opens the editor within the DAW. Use **Open in browser** for camera, gamepad and phone pairing when the host's embedded browser has limited hardware support. Opening a new editor for the same instance transfers control to that editor. Keep the playing editor open. **Stop** in the native panel releases that instance's performance and disconnects its editor.

### Hand camera and microtonal chords

Open **Tihulu Hand Studio FX**. Choose a layout in **Play with**, click **Start camera** and grant camera access to the browser. In the melody layout, show an open hand and pinch your thumb and index finger to play. For a tuned finger bank, choose **Song presets → World → Turkish / Ottoman**, select the scale and piece, and click **Load preset**. Show one to five fingers to play the displayed assignments. **Open full score** opens the *Kimseye Etmem Şikâyet* repertoire stage. Hold one of the five on-screen chord buttons there to hear its tuning even with the camera off.

Use **MIDI tuning → Chords · automatic channels** for independent pitch bends. On Tihulu Scale Piano select **Pitch source → Incoming MIDI**. On a third-party synth, accept the incoming note channels and set its pitch-bend range to **±2 semitones** or enable receiving pitch-bend sensitivity via RPN. Preserving channels lets two notes in a chord have different cent offsets. **Song presets → Save this setup** keeps the edited bank in **My presets**. The drum and pen-camera page is accessible from the Hand editor's header and sends GM drums on channel 10.

### Pocket Studio on your phone

1. Put the computer and phone on the same Wi-Fi network. Open **Tihulu Pocket Studio FX → Open in browser** on the computer. Click **Pair phone → Create invite**.
2. On the phone, open the public Pocket Studio page. Choose **Mixer → Pair with a MIDI receiver**, paste the invitation and tap **Reply to invite**. Copy the reply back to the computer's pairing panel and click **Accept reply**. [Open Pocket Studio on the phone](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/)
3. In the phone's **Mixer → Part outputs**, set the parts you want to send to **MIDI → Paired MIDI receiver**. On the computer the receiver feeds **DAW track**. Play a pad. For microtonal chords, turn on tuning for the part and use the synth settings above.
4. Keep both pages and the DAW track active. Enable camera or device-motion access on the phone when using those controls. The pairing uses a direct WebRTC data channel. Networks with client isolation can block it. If the phone can play locally but the DAW stays silent, check the pairing status and the selected output for that specific part. Re-pair after reopening the project.

### Xbox and other gamepads

Pair the controller with the computer over Bluetooth or connect it by USB. Open **Tihulu Gamepad Studio FX → Open in browser**, focus the page and press a button to let the browser discover the controller. Release its controls, select the player card, check its device and click **Start playing**. Open the player's mapping to see which note, pad or controller is assigned to **A**. The MIDI route for a fresh player is **DAW track**. When opening an older saved session, check that player's output and destination. Use its on-screen pads to check the route separately from hardware detection.

To keep several players' instruments or expression controls independent, set their MIDI channels and the receiving instrument's routing accordingly. For simultaneous performances with overlapping microtonal channel allocations, use separate DAW tracks and synth instances. To play the Mac trackpad's haptics, configure that destination in the standalone Tihulu Mac app. The FX plug-in sends its performance to the DAW instrument.

### Touch Bar and lid pedal

In Logic, insert **Tihulu Touch Bar** and **Tihulu Lid Pedal** in two MIDI FX slots above Scale Piano. In Touch Bar, try the on-screen keys. On a Touch Bar Mac click **Use physical Touch Bar**, keep the plug-in window focused and use **Keys** or **Controls** on the strip. **Hold** sustains while pressed and **Latch** toggles sustain. **Controller** sets the ribbon's destination. If the host owns the physical strip, the Mac app can send Touch Bar MIDI to the armed track.

In Lid Pedal, choose **Expression (CC11)**, match the note source's **Channel** (default 1), hold a note and move **Position**. Click **Start lid sensor** on compatible Macs. Keep the editor open and set **Closed angle** and **Open angle** to the lower and higher ends of your comfortable range. **Reverse lid direction** changes the direction. **Manual angle** follows the same calibration, and **Position** supports normalized DAW automation. The 13-inch M2 MacBook Pro (2022, `Mac14,7`) has a physical Touch Bar and uses manual angle or automation for this pedal. [Hardware inventory](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c4ee91aa7df133afc06651a93b78a91aad745038/docs/PRODUCT_ACCEPTANCE.md#L379-L382) · [LidAngleSensor compatibility research by Sam Gold](https://github.com/samhenrigold/LidAngleSensor/blob/8e023cefd1b707c008b876e203c6d3b540110915/LidAngleSensor/HardwareCompat.swift#L147-L154)

## Scale Piano, recall and portable presets

Choose **Scale catalogue**, select the tuning and tonic, then enable **Scale lock** to mute out-of-scale keys in chromatic layouts. Dense tunings assign successive degrees to consecutive keys. Finite scales stop at the ends of their documented pitch set. Choose **Incoming MIDI** for a controller that already tunes the notes, including Hand Studio's automatic channels. The synth responds to velocity, pitch bend, bend sensitivity, expression and sustain. **All notes off** releases Scale Piano's voices.

Save the DAW project to recall instrument and controller settings. Each Hand, Pocket and Gamepad FX instance owns its editor's saved data. Use **Save preset…** in its native panel to export a `.tihulu-preset` file, then **Load preset…** in another instance of the same plug-in to reuse the setup. The studio's own named presets, arrangements and pad or mapping editors remain available. A phone that plays through Pocket retains its own phone-side selections. Reconnect physical devices and start camera, lid capture or controller input again when resuming.

For the standalone Mac app's Trackpad, Magic Mouse and other MIDI outputs, select the relevant Tihulu source as the armed track input. Gamepad Studio's Mac port is **Tihulu Gamepad Studio Out**. Touch Bar's MIDI-only route uses **NoSpeaker Touch MIDI Out**, and its combined trackpad/MIDI output uses **TIHULU Touch Bar**. Choose one input route for each physical gesture to avoid triggering duplicate notes. A MIDI channel and an output destination are independent controls.

## Build and test

Use CMake 3.22+, Python 3 and a C++17 toolchain. macOS builds use Xcode Command Line Tools. The Linux CI workflow lists system dependencies. The build verifies the pinned JUCE 8.0.14 archive and the camera runtime/model. The editors and the model ship inside the built studio effects.

```sh
cmake -S daw-plugins -B build-daw -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build-daw --config Release --parallel 3
ctest --test-dir build-daw -C Release --output-on-failure
bash daw-plugins/scripts/package.sh build-daw dist-daw
```

On headless Linux run CTest under `xvfb-run -a`. Configure `-DTIHULU_VST3_VALIDATOR=/absolute/path/to/validator` to include Steinberg's validator when available. The test host loads the VST3s. macOS CI also runs `auval` and checks the packaged installer. Physical camera, phone, controller, Touch Bar and lid interaction depend on the actual hardware and host.

For an offline build, supply `-DFETCHCONTENT_SOURCE_DIR_JUCE=/path/to/JUCE` and `-DTIHULU_HAND_VENDOR=/path/to/vendor`. The vendor directory is available inside a studio FX bundle's `Contents/Resources/tihulu-editor.zip`, under `camera/vendor/`. Distributions include the project and JUCE source archives, build revision, licenses and song-data credits.
