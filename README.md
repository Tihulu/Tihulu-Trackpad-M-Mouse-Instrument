# Tihulu Instrument

**English** | [Türkçe](README.tr.md)

Play a makam on a USB keyboard, drum with a phone, or use the Mac trackpad to shape a note while your hands are on the keys. Tihulu has six browser instruments, a native Swift app for Mac hardware, and three plug-ins you can save inside a DAW project.

![Tihulu Instrument icon](studio/Resources/TihuluTrackpadMouseIcon.svg)

**[Open the web studio catalog][catalog] · [Download the stable Mac app][stable-dmg] · [Quick install for Logic Pro / macOS VST3][mac-quick] · [Download Linux VST3][linux-plugins]**

[Web studios](#web-studios) · [Phone to DAW](#play-pocket-studio-from-a-phone-into-your-daw) · [Native Mac app](#native-mac-app) · [DAW plug-ins](#daw-plug-ins) · [Logic setup](#play-the-plug-ins-in-logic-pro) · [REAPER setup](#play-the-vst3-plug-ins-in-reaper) · [Quick start](#quick-start)

| What would you like to do? | Start here |
| --- | --- |
| Play straight away with the equipment you have | Open the [web catalog][catalog], pick an instrument and enable its built-in sound. |
| Play phone pads, gestures, gamepad and keys together in a browser | Open [Performance Studio][performance] or go directly to [Stage][stage]. |
| Play the Mac trackpad or Magic Mouse, or feel notes through a Force Touch trackpad | Install the [standalone Mac app v0.2.3][stable-dmg]. The [Swift Studio preview][native-preview] also includes four instrument rooms and a shared Stage. |
| Play a tuned instrument and add Touch Bar or pedal expression in Logic Pro | Open **Install Tihulu.command** from the [Apple Silicon quick installer][mac-quick]. |
| Load the same three plug-ins in a VST3 host | Download for [macOS Apple Silicon][mac-plugins] or [Linux x86_64][linux-plugins]. Both ZIPs include installation notes, licenses and matching source. [Release notes and checksums][plugin-release] |

## Web studios

| Open the studio | What you can play | A first thing to try |
| --- | --- | --- |
| [Performance Studio][performance] · [Stage view][stage] | Pocket, Hand, Gamepad and Scale Piano share one browser workspace. Use **Grid**, **Windows** or **Focus** to arrange them for a performance. | Open a rhythm part and a melody part. Set the session BPM for the Pocket, Hand and Gamepad accompaniment. Start each part's transport and choose its sound or MIDI output. |
| [Pocket Studio][pocket] | Phone or tablet chord pads, drums, fretted or fretless trackpad, Y-axis vibrato, air instrument, MIDI Helper, accompaniment and loops. The mixer routes each part separately. | Start audio and tap a pad. Use built-in sound for a phone-only performance, or pair a computer to send the played notes into your DAW. |
| [Hand Studio][hand] | Play notes by pinching, trigger assigned chords with finger shapes, and map hand movement to expression, pitch or sustain. Basic and Pro views share the instrument. Song presets include editable voicings for *Kimseye Etmem Şikâyet*. | Start the camera, bring an open hand into view, then pinch to play. Hold the gesture and use an enabled helper to shape the sound. |
| [Drum Pads & Air Drums][drums] | Play an on-screen kit with touch or computer keys, use two coloured pen tips as camera drumsticks, or use a phone motion stick. Route the kit to internal sound, MIDI or both. | Try a pad first. For the camera kit, capture the pen colours and position the lanes or kit before playing. |
| [Gamepad Studio][gamepad] | Up to four Xbox-compatible controllers can play different parts. Map buttons, sticks or triggers to melodies, chords, drums or continuous MIDI controls. Use the sequencers and mixer for accompaniment. | Connect a controller, press a button and assign a part to its player. A second player can take drums while the first plays chords. |
| [Scale Piano][piano] | Play the 113-preset catalog on screen, on a computer keyboard or from a USB MIDI keyboard. Choose a tonic and a tuning from the world, jazz or classical collections, including makam presets. Inspect cents and choose how scale lock treats outside notes. | Choose a makam and play with **Instrument only**. For a MIDI instrument, choose **Connect MIDI**, a destination, and **Per-note chords (MPE)** or **Single-channel melody (CH 1)** to match the receiver. |

Performance Studio opens in English on first use. Select Türkçe to switch languages. For simultaneous playing, leave the studio pages open and enable the devices each part uses. Camera modes request camera access on the device doing the tracking. Built-in sound works without a DAW. To use a browser MIDI destination, open the studio in a Web MIDI-capable browser and grant MIDI access. [Browse all six studios][catalog]

### Play Pocket Studio from a phone into your DAW

The phone can play the pads while a computer on the same Wi-Fi supplies the MIDI port. Both devices use [Pocket Studio][pocket].

1. On the **computer**, open **Mixer → Connect MIDI → Pair with a MIDI receiver**. Under **Receiver MIDI output**, select a destination your DAW can receive, such as an enabled macOS IAC bus. Click **Create invite**.
2. On the **phone**, open the same pairing panel, paste the invite and choose **Reply to invite**. Paste that reply back on the computer and choose **Accept reply**. Keep the receiver page open.
3. On the phone, open **Mixer → Part outputs**. Set the part to **MIDI** or **Both**, then select **Paired MIDI receiver** under **MIDI port**. In the DAW, monitor a software-instrument track listening to that MIDI port and channel. Tap a pad to play it.

## Native Mac app

**Stable v0.2.3** is a standalone SwiftUI workstation for macOS 13 and later. Play the trackpad and Magic Mouse as independent melodic surfaces or GM drum pads. Send notes to CoreMIDI, feel them on a compatible Force Touch trackpad, or use both outputs. MIDI Helper lets one hand add vibrato, pitch bend, expression or sustain while the other plays a keyboard. The app also includes Voice, note and drum sequencers, and audio-file or system-audio haptic playback. The stable app appears in Finder as **Tihulu Trackpad & M. Mouse Instrument**. [Download the stable DMG][stable-dmg] · [Full stable feature list](#features)

**Swift Studio Preview** adds **Play Setup → Open Stage → Swift instruments → All four**. Pocket, Hand, Gamepad and Scale Piano share a resizable Stage, and each can open in a separate window under **Studio → Instrument windows**. The full editors remain available for their additional presets, mixers and playing modes. Use **Mac controls** for trackpad, Magic Mouse, Touch Bar, MIDI Helper and lid controls. The separate [tested Preview DMG artifact][native-preview] is from revision `c1a87c4`. GitHub sign-in is required for that Actions download. [Preview guide and device routes][native-guide] · [Development branch and progress][native-pr]

| Swift Preview room | Native performance controls | What to select on the receiving DAW track |
| --- | --- | --- |
| Pocket Studio | Pair a Mac-hosted phone or tablet surface to play notes, drums or pedals. Edit the shared 16-step drum pattern. This pairing uses the invitation shown by the native app. | **TIHULU Instrument Builder** for the paired surface |
| Hand Studio | Native camera tracking for pinch notes, theremin or wah, with root, channel and input monitoring. | **TIHULU Native Hand Studio** and the channel selected in the room |
| Gamepad Studio | Bind a controller to melody, drums or an expression/pedal role. | **TIHULU Native Gamepad Studio**. Melody uses channel 4, drums use channel 10 and pedals use their selected channel. |
| Scale Piano | Play the native manual with built-in sound or tuned MIDI. Open the physical-keyboard editor for the external keyboard workflow. | **Tihulu Scale Piano Out**, preserving channels 2–9 for independent pitch bends |

### Which MIDI connection do I use for trackpad haptics?

- **Mac trackpad or Magic Mouse → DAW synth.** Enable MIDI output in the standalone Touch Instrument and select **NoSpeaker Touch MIDI Out** as the track input. Load a software instrument and enable input monitoring.
- **DAW MIDI notes → Mac trackpad.** Enable the standalone app's MIDI/haptic input and send a MIDI track's output to **NoSpeaker Haptic MIDI In**. Choose the port first, then the channel. A MIDI channel picker by itself only sets the channel for the current destination.
- **Pocket or Xbox → Mac trackpad in the Swift Preview.** Open **Live Routes**. Pocket receives notes on **TIHULU Pocket Haptics** when its input is armed. The controller route has its own enable control and **Test trackpad**. Touch the Force Touch trackpad to check the physical result. [Preview routing and hardware test][native-guide]
- **Recorded audio → Mac trackpad.** Use the standalone app's **Audio File** or **Trackpad Speaker** mode for recorded audio and system sound. The DAW plug-ins below exchange notes, controllers and instrument audio with their host. [Stable app features](#features)

## DAW plug-ins

**[Mac quick installer][mac-quick] · [Apple Silicon manual AU + VST3 ZIP][mac-plugins] · [Linux x86_64 VST3 ZIP][linux-plugins] · [GitHub prerelease and SHA256SUMS][plugin-release]**

The **0.1.0 Preview 1** bundle contains one instrument and two MIDI controllers. Put all three on one track, or use either controller with another synth. The standalone app is optional when playing directly through the plug-ins.

| Plug-in | DAW slot | Controls |
| --- | --- | --- |
| **Tihulu Scale Piano** | Software instrument | A 32-voice synth with 113 scales and tunings, independently tuned notes, tonic, scale lock and an on-screen keyboard. MIDI velocity, expression, sustain and pitch bend shape the sound. **Pitch source → Scale catalogue** tunes ordinary keyboard notes. Choose **Incoming MIDI** when the source already sends tuned notes and per-channel bends. |
| **Tihulu Touch Bar** | MIDI FX before an instrument | **Keys** plays eight notes. On **Controls**, **Ribbon** sends the selected CC or pitch bend, **Hold** sustains while touched and **Latch** toggles sustain. On a Touch Bar Mac, open **Use physical Touch Bar** and keep the editor focused. The on-screen controls also work with a mouse. |
| **Tihulu Lid Pedal** | MIDI FX before an instrument | Map a compatible MacBook's hinge to expression (CC11), modulation (CC1), filter (CC74), wah (CC4), sustain (CC64) or pitch bend. Choose **Start lid sensor** and calibrate **Closed angle / Open angle**. On the 13-inch M2 MacBook Pro (`Mac14,7`), use **Manual angle** or automate **Position**. This model has a Touch Bar and lacks the continuous hinge-angle sensor. |

### Quick install on an Apple Silicon Mac

1. [Download the quick installer ZIP][mac-quick] and open it in Finder. In the **Tihulu Logic Quick Install** folder, double-click **Install Tihulu.command**. Keep the **Payload** folder beside it for offline installation.
2. Terminal shows the package check, installation and validation results. The installer checks the release's SHA-256, copies the three Audio Units and three VST3 plug-ins into your user Library, and tests all three Audio Units with Apple's `auval`. Look for **OK** beside each name. Your own macOS account is sufficient.
3. If Logic Pro is installed and closed, a Finder launch of the installer opens Logic after validation. If Logic is already open, save your session and reopen it. On a software instrument track, select **Tihulu Scale Piano** in **Instrument** and add **Tihulu Touch Bar** or **Tihulu Lid Pedal** in **MIDI FX**.

Running the installer again checks the existing copies. When it replaces a matching Tihulu bundle it saves the previous version in `~/Library/Application Support/Tihulu/DAW Plug-in Installer/Backups`. Audio Unit validation logs are in `~/Library/Logs/Tihulu`. If macOS requests approval to open the downloaded script, follow [Apple's instructions for opening a trusted download](https://support.apple.com/en-us/102445). [Inspect the installer source](installers/macos/Install%20Tihulu.command)

### Manual installation folders

| Host and platform | Copy from the ZIP | Personal plug-in folder |
| --- | --- | --- |
| Logic Pro on Apple Silicon, macOS 13+ | The three `.component` bundles in **Components** | `~/Library/Audio/Plug-Ins/Components` |
| REAPER or another VST3 host on Apple Silicon, macOS 13+ | The three `.vst3` bundles in **VST3** | `~/Library/Audio/Plug-Ins/VST3` |
| REAPER or another VST3 host on Linux x86_64 | The three `.vst3` bundles in **VST3** from the Linux build (Ubuntu 24.04) | `~/.vst3` |

For manual installation, quit the DAW, unzip the manual download and copy the complete bundles. In Finder, press **⌘⇧G** to enter the folder path. Reopen the DAW and rescan if needed. The Mac preview uses ad hoc signatures. Apple's `auval` passed for all three Audio Units. The VST3 tests loaded all three in one host on macOS and Linux. Physical Touch Bar focus in Logic and live lid capture still need hands-on verification with the target Mac. [Plug-in guide and source][plugin-guide] · [Build and validation results][plugin-tests]

### Play the plug-ins in Logic Pro

1. Create a **Software Instrument** track. In its **Instrument** slot choose **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo**. Click the plug-in keyboard. You should hear a note before connecting an external controller.
2. In a **MIDI FX** slot above the instrument, insert **Tihulu Touch Bar**. Play its on-screen keys or click **Use physical Touch Bar**. On a Mac without the strip, start with the on-screen keys.
3. In a second **MIDI FX** slot, insert **Tihulu Lid Pedal**. Leave **Controller** on **Expression (CC11)** and set its channel to the notes' channel. Hold a note on a MIDI keyboard, then move **Position**. The held note changes volume. Choose **Sustain (CC64)** to use the pedal for sustain.
4. To play your own synth, replace Scale Piano in the **Instrument** slot and leave the two MIDI FX in place. Map the selected controller in that synth if required. If a Tihulu entry is missing, open **Logic Pro → Settings → Plug-in Manager** and use **Reset & Rescan Selection**.

### Play the VST3 plug-ins in REAPER

Open one track's FX chain. Insert **Tihulu Touch Bar**, **Tihulu Lid Pedal** and then **Tihulu Scale Piano**. The first two send MIDI downstream and pass incoming audio. Scale Piano produces the audible signal. For an external keyboard, trackpad or Xbox performance, select its MIDI source on the track, arm it, and turn on input monitoring. In another VST3 host, use its MIDI routing to send notes and CCs from the controller plug-in to the instrument. [Controller routing guide][controller-guide]

<a name="tr-start"></a>
<a name="türkçe-hızlı-başlangıç"></a>

## Quick start

[Türkçe hızlı başlangıç](README.tr.md#tr-start)

- **Play in a browser.** Open the [studio catalog][catalog]. Pick [Pocket Studio][pocket] for phone pads or drums, [Hand Studio][hand] for camera notes and chords, [Air Drums][drums] for two-pen drumming, [Gamepad Studio][gamepad] for Xbox or [Scale Piano][piano] for keyboard scales and makams. To use the four main instruments in one window, open [Performance Studio Stage][stage].
- **Play in Logic Pro.** [Download the Mac quick installer][mac-quick], unzip it and double-click **Install Tihulu.command**. Look for **OK** beside all three plug-ins. If Logic is already open, save your project and reopen it. On a **Software Instrument** track, put **Tihulu Scale Piano** in the **Instrument** slot and **Tihulu Touch Bar** and **Tihulu Lid Pedal** in the **MIDI FX** slots. Hold a note and move the lid pedal's **Position** slider to change its volume.
- **Play the trackpad or Magic Mouse.** [Download the standalone Mac app][stable-dmg]. To feel DAW notes on the trackpad, send them to **NoSpeaker Haptic MIDI In**. To play a DAW synth from the trackpad, select **NoSpeaker Touch MIDI Out** as the track input. The [Mac preview][native-preview] includes the four Swift studios.

## Source and licenses

The web instrument pages are served from [the Pages source tree](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/gh-pages/docs). The [catalog repository](https://github.com/Tihulu/Tihulu-Web-Studio) hosts their shared directory. The stable Mac app's build instructions and upstream credit are below. The plug-in release includes the corresponding Tihulu and JUCE sources in each ZIP. See the [plug-in revision's licensing and attribution](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/daw-plugins-v0.1.0-preview.1/LICENSING.md) for the AGPL-3.0-only downstream code and preserved upstream licenses.

## Standalone Mac app reference

The installation commands, feature list, MIDI setup and diagnostics below apply to the stable Mac app.

> Based on [os6/nospeaker](https://github.com/os6/nospeaker) by **Cody Collier** under the MIT license. We retain the original attribution and upstream source. TIHULU additions are downstream work, not an endorsement by the upstream author.

## Install

**Download a macOS DMG** from [Releases](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/latest) and drag **Tihulu Trackpad & M. Mouse Instrument.app** into Applications.

**One-line install** (latest published DMG, with source-build fallback if unavailable):

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

Open after installation:

```bash
open "$HOME/Applications/Tihulu Trackpad & M. Mouse Instrument.app"
```

To build the current `main` revision instead of installing a release:

```bash
TIHULU_INSTRUMENT_CHANNEL=source sh -c 'curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh'
```

The source-build fallback requires Xcode or Apple Command Line Tools. The local icon renderer additionally uses `librsvg` (`brew install librsvg`); published DMGs already contain the rendered icon. The installer never requires `sudo` and installs into `~/Applications`.

To uninstall:

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/uninstall-studio.sh | sh
```

## Features

| Mode | What it does |
| --- | --- |
| **Voice** | English, Turkish and German speech sent to the Force Touch haptic motor. Lists installed macOS `say` and additional Apple Speech enhanced/premium voices when available. Local voice generation. |
| **Touch Instrument** | Fretted (scale-quantized) or Fretless (continuous pitch) controller, live finger map even before starting, configurable scale/root/zone width. **Fretted and Fretless size use the same 0.50×–2.00× range**. Touch or press triggers, fixed/size-derived velocity, multi-touch and optional local haptic sound. |
| **Independent surfaces** | Trackpad and Magic Mouse can each play **Melodic** or **GM Drums** and route output to the trackpad haptic motor, Logic MIDI, or both. |
| **Expressive MIDI** | CoreMIDI in/out, held notes, MIDI sustain CC64, pitch bend, mod wheel CC1, expression CC11, channel volume CC7, aftertouch, MPE finger channels, and GM drum pads on **MIDI channel 10**. |
| **MIDI Helper** | Independently combine Vibrato, Pitch Bend, Expression and Sustain checkboxes; use Trackpad/Magic Mouse/Both while playing chords on a separate keyboard; route CC64 on a chosen MIDI channel. |
| **Sustain** | Switchable Trackpad Touch Hold, Tap Toggle, Click Hold, Click Toggle, or Contact Threshold (Contact Size vs experimental Click Pressure). Magic Mouse Touch/Click Hold or Toggle. Local haptic and MIDI sustain in Touch Instrument. |
| **Global Capture** | Record a user-defined key or key combination. Opt-in keyboard shortcut captures/releases the system pointer **in every mode**; Esc is an emergency release/Panic Stop. |
| **Sequencers** | Note and drum step sequencers with adjustable tempo. |
| **Audio File** | Drag/drop audio, locally analyze melody/rhythm/voice/full mix for haptic playback. |
| **Trackpad Speaker** | Audio-file haptics and optional ScreenCaptureKit system audio conversion; **not** a virtual audio output driver. |
| **Diagnostics** | Frequency test, sweep, device reconnect, hard stop. |

## Logic Pro setup

1. Open **Touch Instrument**; select **Trackpad**, **Magic Mouse** or **Both** and choose `MIDI Instrument` or `Both` output.
2. In Logic Pro, enable the NoSpeaker virtual CoreMIDI source as input to a Software Instrument track.
3. For fretless independent multi-finger pitch, choose **MPE** and an MPE-compatible instrument.
4. For percussion, select the **Drums** surface map and a General MIDI-compatible drum kit. GM notes (Kick 36, Snare 38, Closed Hat 42, etc.) are sent on channel 10. Channel 10 alone does not select a drum kit.
5. For live expression alongside an external keyboard, open **MIDI Helper**, enable your desired CC mappings and set its target MIDI channel to your Logic instrument.

See [Logic & Magic Mouse guide](studio/LOGIC_DRUMS_MAGIC_MOUSE.md) and [Expressive Controls guide](studio/EXPRESSIVE_CONTROLS.md).

## Global capture and permissions

All modes share the same top-bar control. Press **Record Shortcut**, then any key or modifier combination (except reserved Esc), and enable **Global Performance Capture**. The shortcut toggles pointer interception while the app is running; **Esc** stops all outputs and releases the pointer. Your shortcut is stored locally; capture is OFF on launch.

macOS may require Accessibility and Input Monitoring grants. Pointer interception is **session-wide**, not limited to Magic Mouse; an event tap may be disabled by macOS and should release the pointer automatically. Contact Size is *not* calibrated Force Touch pressure; experimental Click Pressure may be unavailable. System audio capture separately requires Screen Recording permission.

## Troubleshooting unexpected stops and global capture

**Version 0.2.1** separates macOS input-monitor interruptions from the haptic engine. If a CGEvent monitor times out, the app releases the desktop pointer and attempts to restore the monitor. If macOS explicitly disables monitoring or recovery fails, Global Capture is safely turned OFF; the Force Touch motor and other instrument modes remain available. A deliberate **PANIC STOP** still closes the driver and shows **Stopped — press Reconnect to reopen the trackpad**.

If a recorded shortcut does not work outside the application:

1. Install the DMG to Applications (or use the documented one-line installer); avoid switching repeatedly between differently signed copies.
2. In **System Settings → Privacy & Security → Accessibility** and **Input Monitoring**, grant the installed **Tihulu Trackpad & M. Mouse Instrument** access when requested. Quit and reopen the app after changing permissions.
3. In the top bar, select **Shortcut**, press the desired key with optional Command/Option/Control/Shift modifiers (like a push-to-talk shortcut recorder), then enable **Global Capture**. Escape is reserved and cannot be recorded.
4. Test the shortcut while a different app is in focus. Press the same shortcut again to release the cursor. When captured, Escape releases the pointer and triggers the emergency stop.
5. If macOS disables the monitor, check the status text and re-enable the capture toggle after reviewing permissions. The haptic engine should not require Reconnect for a monitor-only interruption.

**Important:** Global Capture suppresses desktop pointer input from *all* mice/trackpads while active; the system event stream cannot safely distinguish Magic Mouse from other pointers. Keep the shortcut and emergency release accessible. On-screen Stop stops playback without closing the driver; Panic Stop intentionally requires Reconnect. If the driver still stops unexpectedly, note the mode, macOS version, which input surface was in use, and whether the input-monitor status changed. This behavior still needs physical-device acceptance testing.

## Global Capture diagnostics (v0.2.2)

If the recorded performance shortcut has no effect in another application, open **Diagnostics → Global Capture → Refresh Snapshot**. This is a read-only check: it never turns on capture or requests permissions, and it does not record raw keys, typed text, private recordings, user file paths or hardware IDs.

1. Record a shortcut in the top bar (avoid a key combination already reserved by macOS), then enable **Global Capture**.
2. Go to **Diagnostics** and **Refresh Snapshot**. Check Accessibility, Input Monitoring preflight, Event Tap Created/Enabled, and the active shortcut.
3. Switch to another application (for example TextEdit), press the recorded shortcut **twice**, and move the pointer between presses. If capture is working, desktop pointer movement should be suppressed after the first press and restored after the second.
4. Return to Diagnostics and **Refresh Snapshot** again. Check whether the key-down, shortcut-match and pointer-event counters increased, and whether macOS reported a tap timeout or disable.
5. Click **Copy Report** and share the sanitized text in the GitHub issue for troubleshooting. Counters are per process lifetime; quit and reopen the app to reset them.

**How to interpret the report:** If the event tap cannot be created, check the macOS permission and code-signing state. If key-down events increment but shortcut matches do not, try recording a different combination. If matches increment but the pointer still moves while captured, examine pointer counts and event-tap timeouts. If the pointer is successfully captured but Touch Instrument makes no notes, confirm Touch Instrument is **started** and the appropriate trackpad/Mouse surface and MIDI/haptic routes are selected: global capture only suppresses desktop cursor events, it does not automatically start musical playback.

The **Input Monitoring preflight** flag is an operating-system permission hint, not conclusive proof that an event tap can filter events. The **Event Tap Enabled** and observed counters are more useful when testing. While captured, the shortcut toggles release and **Escape** triggers Panic Stop. If you lose pointer control, the ordinary keyboard emergency release is available while the event tap is running.

## Capture timeouts, Logic Pro MIDI and source-build icon (v0.2.3)

If **Diagnostics** shows good Accessibility and Input Monitoring permissions and growing shortcut-match counts but frequent **event tap timeouts**, the input tap may be blocked by UI work. v0.2.3 moves the global filtering tap to a dedicated event thread, instead of the SwiftUI main run loop. Reproduce with the captured pointer active in another app, refresh diagnostics, and compare timeout counters. A pointer is intentionally released if macOS disables the tap; this remains a safety feature.

If Logic Pro or the virtual MIDI bridge drops with **CoreMIDI OSStatus -2** (for example while macOS changes audio devices or uses an iPhone microphone), the app now retains one CoreMIDI client for its lifetime. It also keeps the virtual MIDI endpoints published across normal MIDI mode stops. **Restart the app** if the process was already affected by OSStatus -2 before updating. When a phone microphone is connected through Continuity, real-device MIDI routing must still be tested in Logic; audio capture and MIDI are separate subsystems.

For **source installations**, a missing SVG-to-.icns renderer used to leave a generic blank icon in the Dock. Source builds now require a real icon and will attempt `brew install librsvg` when Homebrew is available. They stop with a clear error otherwise; install Homebrew/librsvg and retry, or use the prebuilt DMG from Releases (which already bundles the icon). If macOS retains a cached Dock icon, quit the app and reopen the newly installed bundle.

## Requirements and safety

- macOS 13 or newer; SwiftUI native app.
- A Force Touch trackpad for local haptic output; Magic Mouse gesture support depends on macOS private multitouch support.
- Logic Pro or another DAW is optional, only required for software-instrument audio.
- Haptic output stays within the source project's conservative motor bounds. Emergency Panic Stop is available.
- Private `MultitouchSupport` APIs can change across macOS versions; Mac hardware acceptance is **not** implied by a passing CI build.
- The first public DMG may be **ad-hoc signed and not notarized** until Developer ID and Apple notarization credentials are configured. Gatekeeper may require a manual review/open; do not bypass security warnings blindly.

## Build / verify

```bash
git clone https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git
cd Tihulu-Trackpad-M-Mouse-Instrument/studio
./scripts/verify.sh
./scripts/build-app.sh
open "dist/Tihulu Trackpad & M. Mouse Instrument.app"
```

On macOS with Homebrew, `brew install librsvg` enables icon rendering from the supplied **true path-based SVG**. GitHub Actions builds the macOS DMG on an Apple runner; code signing/notarization requires your own Apple developer credentials.

## Upstream credit

Original `nospeaker` v1.0, Cody Collier · [MIT license](LICENSE), upstream [os6/nospeaker](https://github.com/os6/nospeaker). See [studio/ATTRIBUTION.md](studio/ATTRIBUTION.md), [studio/NOTICE](studio/NOTICE) and [studio/LICENSE](studio/LICENSE).

[catalog]: https://tihulu.github.io/Tihulu-Web-Studio/
[performance]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/
[stage]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/?view=stage
[pocket]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/
[hand]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/
[drums]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/drums.html
[gamepad]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/gamepad-studio/
[piano]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/scale-piano/
[stable-dmg]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/v0.2.3/Tihulu-Trackpad-M-Mouse-Instrument-macOS.dmg
[native-preview]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47900109229/artifacts/16098914726
[native-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c1a87c4329a3de7e1c5f445abf67d24c89137a75/docs/NATIVE_MAC_STUDIO_PARITY.md
[native-pr]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/585
[plugin-release]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/tag/daw-plugins-v0.1.0-preview.1
[mac-quick]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-Logic-Quick-Install-macOS-arm64.zip
[mac-plugins]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-DAW-Plugins-macOS-arm64.zip
[linux-plugins]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-DAW-Plugins-Linux-x86_64.zip
[plugin-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/daw-plugins-v0.1.0-preview.1/daw-plugins
[controller-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/daw-plugins-v0.1.0-preview.1/daw-plugins/controllers/README.md
[plugin-tests]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47921718007
