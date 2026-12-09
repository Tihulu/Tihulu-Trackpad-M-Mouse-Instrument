# Tihulu Instrument

**Make music with the devices you already own. Build the instrument you imagine.**

**DAW plug-ins · Eklentiler** — Trackpad and Magic Mouse MIDI, keyboard helpers, sung syllables and Force Touch, alongside the camera, phone and Xbox controllers for Logic and VST3 hosts. [English guide](daw-plugins/README.md) · [Türkçe kurulum ve çalma kılavuzu](daw-plugins/README.tr.md)

![Tihulu Instrument icon](studio/Resources/TihuluTrackpadMouseIcon.svg)

An open-source, local-first musical platform for beginners, performers, composers and developers. Turn touch surfaces into instruments and expressive MIDI controllers; explore new sounds, extend your existing gear and play together. Native macOS is the host. Phones, tablets, game controllers, cameras and motion sensors are part of the expanding experimental platform.

[Download stable](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/latest) · [User guide](#install) · [Logic Pro](#logic-pro-setup) · [Developer SDK](docs/DEVELOPER_SDK_AI_INDEX.md) · [Local RAG guide](docs/LOCAL_RAG_SDK.md) · [Roadmap](studio/docs/UNIVERSAL_INSTRUMENT_MASTER_PLAN.md) · [Report an issue](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues)

> **Release status:** the existing published app uses the previous name, Tihulu Trackpad & M. Mouse Instrument. New branding and advanced features are under development. Install stable for the published experience; preview and planned features below are not promises of physical compatibility.

## Install the current development Preview

On macOS with GitHub CLI installed and signed in, run:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/codex/performance-preview-installer/install-preview.sh | sh
```

The installer selects a revision with successful product and retrieval checks, verifies the GitHub artifact, checksum, embedded revision and signature, and places the Preview in `~/Applications/Tihulu Previews`. Finder selects the installed app. GitHub Actions artifacts require GitHub sign-in. These builds are development Previews.

## Play Gamepad Studio and Hand Studio in the Mac Preview

Open **Studio → Open Gamepad Studio** and **Studio → Open Hand Studio**. Both players, the camera tracker and its model ship in the Preview. Each window has its own built-in audio and MIDI output. Start camera capture in Hand Studio when ready. Gamepad Studio supports four Xbox controllers and restores its session and calibration on this Mac.

To play camera chords with Xbox accompaniment:

1. In Hand Studio select a chord layout, choose MIDI output and click **Use Hand Studio MIDI Out**.
2. In Gamepad Studio set P3 to **Note / Chord pads → Bass sequencer**, with P3 as its own chord source. Set P4 to **Synth sequencer**, with P3 as its chord source.
3. Connect MIDI in Gamepad Studio. In **Mixer** choose **Tihulu Hand Studio Out** as the MIDI input and **P3** as its target. Start playing in both studios. A held camera chord now drives the two patterns. A connected Xbox controller can play drums on P1 at the same time.
4. For a Logic jam, use **Tihulu Gamepad Studio Out** as the track input for the drum, bass and synth parts, with a different channel on each track. To hear the original camera instrument use **Tihulu Hand Studio Out** on its own track. The Gamepad and Hand Studio MIDI ports appear when MIDI is connected in their windows. The built-in instruments also play without a DAW.

The camera can send individually tuned notes with its own pitch bends. The Gamepad chord follower builds its patterns from incoming MIDI note numbers. Use the camera's direct output for its original microtonal voicing.

## Find your starting point

| I want to… | Start here |
| --- | --- |
| Play the touch, camera, phone and Xbox MIDI controllers, Scale Piano and Vocal Haptics in a DAW | Logic AU / REAPER VST3 preview guides · [English](daw-plugins/README.md) · [Türkçe](daw-plugins/README.tr.md) |
| Play notes, chords or drums with my Mac | [Touch and expressive controls](studio/EXPRESSIVE_CONTROLS.md), [Logic setup](#logic-pro-setup) |
| Enhance my keyboard or organ without extra controllers | [MIDI Helper](studio/LOGIC_DRUMS_MAGIC_MOUSE.md), [DAW setup](docs/PERFORMANCE_STUDIO_DAW_SETUP.md) |
| Explore microtonal music | [Tuned MIDI export](docs/TUNED_MIDI_EXPORT.md), [Anatolia MPE candidate](docs/ANATOLIA_MELODIC_MPE.md) |
| Play with a phone or tablet | [Remote preview guide](docs/REMOTE_R9_USER_GUIDE.md), [iOS](studio/mobile-ios/README.md), [Android](studio/mobile-android/README.md) |
| Use Xbox-compatible gamepads, motion or camera | [Gamepad mapping candidate](docs/GAMEPAD_CUSTOM_MAPPING.md), [Motion](docs/MOTION_GRAVITY_PERFORMANCE.md), [Camera MIDI Helper](docs/CAMERA_MIDI_HELPER_DAW.md) |
| Create my own layout and jam with friends | [Builder](docs/BUILDER_ROUTE_WORKSPACE.md), [Jam development checkpoint](docs/MULTI_DEVICE_PARTY_JAM.md) |
| Build an instrument, plugin or external tool | [SDK](docs/DEVELOPER_SDK_AI_INDEX.md), [Swift example](examples/EngineConsumer/README.md), [capabilities](docs/ENGINE_CAPABILITIES.json) |
| Use AI to understand the engine or app | [Local retrieval and RAG SDK](docs/LOCAL_RAG_SDK.md), [agent guide](AGENTS.md) |

## What makes it different?

- **Play:** touch maps, melodic and drum pads, fretted/fretless controls, haptic sound and expressive MIDI.
- **Extend:** use existing musical equipment with sustain, bend, modulation and configurable mappings. Microtonal workflows and independent MPE routes are being developed and tested.
- **Build:** create custom instruments from available inputs. The Builder, remote controls, gamepads, Air instruments and multi-device sessions are evolving candidates, not all stable features.
- **Connect:** local collaborative jam and DAW workflows aim to make music more social without requiring expensive specialist hardware.
- **Share:** reusable Swift libraries, documented offline CLI and local source retrieval help musicians and developers extend the project. No AI service is needed for real-time MIDI.

## Trust and compatibility

| Published / development boundary | What to expect |
| --- | --- |
| Published macOS release | See exact release notes; existing touch, MIDI, haptics and sequencer workflows |
| Experimental candidates | Mobile, gamepad, camera, Touch Bar, custom pad and multi-device functionality; consult exact-head CI and acceptance evidence |
| Vision and roadmap | Full collaborative, microtonal, cross-device and accessible platform; not a completed feature claim |

Private multitouch APIs, haptic output, real DAW routing and device sensors require physical acceptance. Permissions are opt-in, remote pairing is explicit, and emergency stop is a core requirement. No automatic cloud upload is part of the local repository retrieval tool.

[Known regressions](docs/REPORTED_PERFORMANCE_REGRESSIONS.md) · [Native MIDI acceptance](docs/NATIVE_MIDI_ACCEPTANCE.md) · [Hardware checklist](studio/docs/MAC_HARDWARE_ACCEPTANCE.md) · [UI/UX findings](docs/MUSIC_UX_FINDINGS.md)

## Community

Music should be limited by our imagination, not by the equipment we can afford. Contributions, reproducible bug reports, musical mapping ideas, accessibility feedback and independent hardware tests are welcome. Read the [contribution guide](studio/CONTRIBUTING.md) and retain the upstream MIT attribution. Share only sanitized diagnostics; never post private recordings, keys or sensitive device data.

> Based on [os6/nospeaker](https://github.com/os6/nospeaker) by **Cody Collier** under the MIT license. We retain the original attribution and upstream source. TIHULU additions are downstream work, not an endorsement by the upstream author.

## Developer SDK and AI retrieval (experimental)

Fork individual engine components without launching the Studio UI. The developer candidate includes standalone SwiftPM library products, a hardware-free JSON shell interface, and a commit-pinned local repository index with optional real embeddings from a trusted local model.

See [Developer SDK & AI index](docs/DEVELOPER_SDK_AI_INDEX.md) and the [machine-readable capability map](docs/ENGINE_CAPABILITIES.json). These interfaces are experimental; native hardware, live CLI and full group MPE remain separate acceptance gates.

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
| **Touch Instrument** | Fretted (scale-quantized) or Fretless (continuous pitch) controller, live finger map even before starting, configurable scale/root/zone width. **Fretted and Fretless size use the same 0.50×–2.00× range**. Touch or contact-size threshold triggers, fixed/size-derived velocity, multi-touch and optional local haptic sound. |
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
5. In the Preview, open **Scales & Tuning**, choose your physical keyboard and select **Show keyboard MIDI port in DAW**. In Logic, select **Tihulu Keyboard Scale Out** on the receiving track and start the keyboard in Tihulu. The track receives the notes, pitch wheel, modulation and sustain on the selected keyboard channel.
6. To add trackpad or Magic Mouse expression, open **MIDI Helper**, select **Use active Standard keyboard**, choose **Hybrid Preset** for bend, vibrato and expression, then **Start MIDI Helper**. Enable **Sustain CC64** to share the surface with the pedal. For a controller, choose **Play Setup → Gamepad**, prepare **Gamepad MIDI helper** or **Gamepad drums + Helper**, bind the controller and select **Standard keyboard** under **Helper output**. With the combined preset, route the drum track to **TIHULU Instrument Builder**, channel 10. For World tuning, select the named World port and receive all channels so the track gets both the master controls and the member notes.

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

## Experimental multi-surface, Touch Bar, lid-angle and Turkish voices

The **feature/multisurface-orientation-touchbar** development branch adds persistent independent Trackpad/Magic Mouse instrument/helper sessions, a global horizontal/vertical Magic Mouse orientation switch, customizable native/on-screen Touch Bar MIDI zones and an explicitly manual lid-angle MIDI simulator. The opt-in real hinge HID sensor probe is **unverified on the user's Mac** and disabled by default; a manual simulator remains available if the device is unsupported. See [Multi-surface and Touch Bar guide](studio/docs/MULTISURFACE_TOUCHBAR_TILT.md).

For Turkish voice profiles beyond the macOS-provided voices, opt-in local Piper ONNX voice discovery is included. The app does not download or redistribute unlicensed model files. See [Additional Turkish voice profiles](studio/docs/VOICE_PROFILES_TR.md).

These are **development features pending macOS CI and physical Mac acceptance**; do not mistake them for a completed stable DMG release.

## Experimental v0.3.0 Remote preview

This development candidate adds a customizable local MIDI controller for phones and tablets, integrated with Instrument Builder. It is **not the stable release** and has not completed physical acceptance. The install commands above still target stable; do not use them for preview.

- XY touch, drum pads, piano, pedalboard, tilt/Pocket Wah, acceleration/Air Drums and gyroscope.
- Source-specific MIDI routing, optional destination and custom-label disclosure, unified Play / Setup / Connection views.
- Conservative combinations by default; experimental combinations may interrupt under load. Release my controls releases the current peer's owners, not other performers.
- Trusted local TLS only, explicit invitation and private LAN confirmation, no automatic sensor permissions or certificate trust bypass.

See [Remote preview user guide](docs/REMOTE_R9_USER_GUIDE.md), [isolated package verification](docs/REMOTE_R9_PREVIEW_ACCEPTANCE.md) and [acceptance matrix](docs/REMOTE_R9_ACCEPTANCE_MATRIX.md). Use the matching successful CI artifact only, not a release installer or an arbitrary older preview.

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

Original `nospeaker` v1.0, Cody Collier · [MIT license](LICENSE-MIT), upstream [os6/nospeaker](https://github.com/os6/nospeaker). See [studio/ATTRIBUTION.md](studio/ATTRIBUTION.md), [studio/NOTICE](studio/NOTICE) and [studio/LICENSE-MIT](studio/LICENSE-MIT).

TIHULU downstream work is **[AGPL-3.0-only](LICENSE)**. Original upstream material remains MIT-licensed. See [licensing scope and source obligations](LICENSING.md). Earlier MIT grants remain valid.
