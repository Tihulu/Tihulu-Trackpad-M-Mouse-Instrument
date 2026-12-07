# Tihulu Instrument DAW plug-ins · Preview

Play a tuned instrument and two independent MIDI controllers inside your DAW. On macOS the bundle contains three Audio Units for Logic Pro and three VST3 plug-ins for hosts such as REAPER. The Linux bundle contains the three VST3 plug-ins.

| Plug-in | DAW slot | What to play |
| --- | --- | --- |
| Tihulu Scale Piano | Instrument | Choose a scale or makam, select a tonic and play the on-screen keys or any MIDI input. The synth renders up to 32 voices and tunes each note independently. |
| Tihulu Touch Bar | MIDI FX before the instrument | Play eight keys from the physical Mac Touch Bar or the editor. Use Hold sustain, Latch sustain or the Position control. |
| Tihulu Lid Pedal | MIDI FX before the instrument | Move the lid on a Mac with a supported angle sensor, play the on-screen angle simulator, or automate Position. Expression (CC11) is the default output. |

## Install on Mac

1. Unzip the download and quit your DAW.
2. For Logic Pro, use Finder → Go → Go to Folder and enter `~/Library/Audio/Plug-Ins/Components`. Copy the three **.component** bundles from **Components** into that folder. Create the folder if needed.
3. For a VST3 host, copy the three **.vst3** bundles from **VST3** into `~/Library/Audio/Plug-Ins/VST3`. On Linux the user directory is `~/.vst3`.
4. Open your DAW. If Logic hasn't picked up a component, open **Logic Pro → Settings → Plug-in Manager**, find the Tihulu entries, and use **Reset & Rescan Selection**. Use a build that matches your DAW architecture. These are development builds with ad hoc signatures on macOS.

## First performance in Logic Pro

1. Add a software instrument track. In the **Instrument** slot choose **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo**. Open Scale Piano and click a piano key to check the audio path.
2. Insert **Tihulu Touch Bar** in a **MIDI FX** slot above that instrument. Start with its on-screen keys. On a Touch Bar Mac, click **Use physical Touch Bar** in the plug-in window and play the keys on the strip. Switch the strip to **Controls** for the continuous ribbon and sustain controls. The ribbon sends the destination selected in **Controller**. The physical layout is contextual: the plug-in window needs focus and the host must expose its Touch Bar responder. The Mac Studio application can also send Touch Bar MIDI to the armed DAW track when the host owns the strip.
3. Add **Tihulu Lid Pedal** to a second MIDI FX slot before Scale Piano. Keep **Controller** on **Expression (CC11)** and match **Channel** to the notes (both controllers default to 1). Hold a note on the Touch Bar editor or a MIDI keyboard and move **Position** to hear the level change. For hands-free expression, click **Start lid sensor** and gently vary the opening. The editor shows live degrees and pedal percentage when it receives samples.
4. To hear another synth, replace only the instrument. Choose a MIDI destination the new synth responds to, such as modulation, expression, a MIDI-learned filter or pitch bend. For sustain, select **Sustain (CC64)**.

The lid reads the supported Apple HID angle report with the editor open. Set **Closed angle** and **Open angle** to the ends of your comfortable playing range and enable **Reverse lid direction** if desired. The more open value must be higher. Physical access depends on the Mac model and the way the DAW hosts the plug-in. A failed read is reported in the editor. The **Manual angle** slider uses the same degree calibration and direction as live input. **Position** supplies a normalized pedal value and is available for DAW automation. Physical capture is explicitly started for each session.

The 13-inch M2 MacBook Pro (2022, `Mac14,7`) has a Touch Bar. This model does not expose the continuous lid-angle sensor used here. Use **Manual angle**, **Position** automation, or a MIDI expression controller for the pedal on that machine. The project records the [model-specific hardware inventory](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c4ee91aa7df133afc06651a93b78a91aad745038/docs/PRODUCT_ACCEPTANCE.md#L379-L382), and the [upstream compatibility table](https://github.com/samhenrigold/LidAngleSensor/blob/8e023cefd1b707c008b876e203c6d3b540110915/LidAngleSensor/HardwareCompat.swift#L147-L154) identifies the same limitation. The read-only sensor signature is based on research by Sam Gold (LidAngleSensor, Apache-2.0).

## REAPER and other MIDI sources

In REAPER open the track FX chain, insert **VST3: Tihulu Touch Bar**, **VST3: Tihulu Lid Pedal**, then **VST3i: Tihulu Scale Piano**. For an external controller, select its MIDI input, arm the track and enable input monitoring. The two controllers also pass incoming notes and audio. Hosts must forward plug-in MIDI output, including controller messages, to the next instrument.

For a Trackpad, Magic Mouse, Xbox or Pocket Studio performance, enable MIDI output in its Tihulu Studio and select that source as the DAW track input. For example, Gamepad Studio can send to **Tihulu Gamepad Studio Out**. The track can feed the same Scale Piano instance while the Lid Pedal adds expression on its channel. The DAW plug-ins do not need to own those devices. The app's Touch Bar MIDI-only route uses **NoSpeaker Touch MIDI Out**. Its combined trackpad and MIDI output uses **TIHULU Touch Bar**. Choose one performance input for each physical control to avoid doubling events.

## Tuning and saved sessions

**Pitch source → Scale catalogue** uses the same 113 presets as the web instrument. Select the tonic and use **Scale lock** to mute out-of-scale keys in chromatic layouts. Dense tunings use consecutive keys for successive degrees. Finite scales stop at the ends of their documented pitch set. Incoming note velocity, per-channel pitch bend, expression and sustain shape the synth.

**Pitch source → Incoming MIDI** is for sources that already send tuned notes and pitch bends, including the Mac Scale Piano MIDI output. Preserve their MIDI channels through the DAW so each bend affects the intended notes. The plug-in also honours pitch-bend sensitivity messages. Choose this mode to keep the incoming tuning.

Scale selection, tonic, output level and controller settings are stored with the host project. Scale Piano's **All notes off** clears its sounding notes. A controller's **Release** clears its local gestures. Attached hardware and held gestures must be activated again in a new session.

## Build and validation

Requirements include CMake 3.22+, a C++17 toolchain and Python 3. On macOS install Xcode Command Line Tools. On Linux see the dependency list in `.github/workflows/daw-plugins.yml`. JUCE 8.0.14 is pinned by revision and archive checksum.

```sh
cmake -S daw-plugins -B build-daw -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build-daw --config Release --parallel 3
ctest --test-dir build-daw -C Release --output-on-failure
bash daw-plugins/scripts/package.sh build-daw dist-daw
```

Use an X server for Linux host validation (for example, run CTest under `xvfb-run -a`). With Steinberg's VST3 SDK validator installed, pass `-DTIHULU_VST3_VALIDATOR=/absolute/path/to/validator` at configure time to run its extended suite on each bundle through CTest. The host test opens the actual VST3 bundles and exercises audio and MIDI. The macOS CI job also registers the Audio Units in its temporary runner account and runs Apple's `auval`. Physical Touch Bar, hinge and DAW-specific UI behaviour require testing on the intended Mac. Archives contain the matching project and JUCE source, build revision and licenses. To build offline, extract both source archives, enter the project source directory, and pass `-DFETCHCONTENT_SOURCE_DIR_JUCE=/absolute/path/to/extracted/JUCE` to CMake.
