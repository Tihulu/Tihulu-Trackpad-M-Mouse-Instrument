# Tihulu Mac Studio Companion

On macOS 13 or later, unzip the download and open **Build and Open.command**. The script uses Apple’s Command Line Tools and saves a locally ad-hoc-signed **Tihulu Mac Studio.app** in the adjacent **build** folder. If the tools are missing, install them with `xcode-select --install` and reopen the command. You can launch the built app directly on later sessions. This source package builds for the Mac on which it runs.

The companion opens the official Mac Studio page in a WebKit window. Internet access is required to load that page. Use **Start** in the page to arm native inputs. Switching applications, closing the window, or reloading the page releases held controls and disarms capture. If you enable pointer lock, press **Escape** to release it. Native Touch Bar slots show the labels assigned in the page. Touch a slot to press it, slide within it to change its value, and lift to release it.

To send MIDI to your DAW, select **Tihulu Mac Studio** as the Mac Studio MIDI output. Enable that source in the DAW and select a software-instrument track with a loaded patch. Existing CoreMIDI hardware or IAC destinations also appear in the output list. Choose an external keyboard from the MIDI input list to receive channel voice messages. **Tihulu Mac Studio** is a CoreMIDI virtual source and appears to receiving apps while this companion is running.

The private macOS MultitouchSupport framework supplies available trackpad contacts and uniquely identifiable Magic Mouse contacts. The bridge uses the existing Tihulu/NoSpeaker contact layout and normalizes coordinates with the top-left corner at (0,0). A contact’s reported size is separate from force. Multiple ambiguous external surfaces are omitted. Force Touch haptic cues use AppKit’s feedback performer. Instrument haptics use the native actuator, the original Swift pitch/octave-folding renderer and named GM drum profiles. A short bounded frame stream mixes up to six simultaneous tones; gain and blur/stop control the output. Actual click pressure, when AppKit supplies it, is associated only with a single fresh clicked trackpad contact. Clicks with ambiguous attribution produce no pressed note. A Touch Bar is reported when macOS attaches the native strip. The lid sensor is available only after a valid Apple HID angle reading. Device presence, support on each macOS release, and tactile response require testing on the actual Mac.

The bridge accepts controls only from the foreground companion’s official Mac Studio main document. Touch and MIDI inputs go to that local document. The companion opens no network listener.

## Original Mac device editor

Choose a device in the web workspace and use **Open original Mac editor** in **Mac hardware**. The companion opens the original SwiftUI editor in another window of the same process. Trackpad and Magic Mouse use Touch Instrument, MIDI Helper has its own page, and lid and Touch Bar open Touch Bar & Tilt. Web capture releases before the handover. Use the original editor’s workspace controls for native presets. The web editor stores its own setups and exports JSON.

The first local build fetches the exact native Preview source from GitHub and requires a Swift 6 toolchain. The dependency is pinned to commit **a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812**. Open an already built app directly for later sessions. To build from a local repository containing that commit, set **TIHULU_MAC_EDITOR_SOURCE** to its absolute path before launching the build command.

## Source and build

The native implementation uses Objective-C, AppKit, WebKit, IOKit and CoreMIDI. The MT contact record and actuator inventory follow the repository’s **studio/Sources/NoSpeakerMac/HapticTrackpadDriver.swift**, derived from Cody Collier’s **os6/nospeaker**. The Apple lid feature-report layout follows **NoSpeakerMac/LidAngleHID.swift** from the native studio. The original Swift haptic components in **NativeCore/** are pinned to Tihulu’s native Preview commit `a41b4efb99e6a366e28f03ddeb0a9e4f00cc3812`. The Apple lid protocol was documented by Sam Gold’s [LidAngleSensor](https://github.com/samhenrigold/LidAngleSensor) project. Copyright and license notices accompany this download. Source for this companion is available in **tools/mac-studio-bridge/**.

Run `bash "Build and Open.command" --build-only` to build without opening the application. The portable CoreMIDI byte-parser test can be run with `cc wire-test.c -o /tmp/tihulu-wire-test && /tmp/tihulu-wire-test`.
