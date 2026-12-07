# Tihulu Mac Studio Companion

On macOS 13 or later, unzip the download and open **Build and Open.command**. The script uses Apple’s Command Line Tools and saves a locally ad-hoc-signed **Tihulu Mac Studio.app** in the adjacent **build** folder. If the tools are missing, install them with `xcode-select --install` and reopen the command. You can launch the built app directly on later sessions. This source package builds for the Mac on which it runs.

The companion opens the official Mac Studio page in a WebKit window. Internet access is required to load that page. Use **Start** in the page to arm native inputs. Switching applications, closing the window, or reloading the page releases held controls and disarms capture. If you enable pointer lock, press **Escape** to release it. Native Touch Bar slots show the labels assigned in the page. Touch a slot to press it, slide within it to change its value, and lift to release it.

To play Logic, select **Tihulu Mac Studio** as the Mac Studio MIDI output. Enable that source in the DAW and select a software-instrument track with a loaded patch. Existing CoreMIDI hardware or IAC destinations also appear in the output list. Choose an external keyboard from the MIDI input list to receive channel voice messages. **Tihulu Mac Studio** is a CoreMIDI virtual source and appears to receiving apps while this companion is running.

The private macOS MultitouchSupport framework supplies available trackpad contacts and uniquely identifiable Magic Mouse contacts. The bridge uses the existing Tihulu/NoSpeaker contact layout and normalizes coordinates with the top-left corner at (0,0). A contact’s reported size is separate from force. Multiple ambiguous external surfaces are omitted. Force Touch haptic cues use AppKit’s feedback performer. A Touch Bar is reported when macOS attaches the native strip. The lid sensor is available only after a valid Apple HID angle reading. Device presence, support on each macOS release, and tactile response require testing on the actual Mac.

The bridge accepts controls only from the foreground companion’s official Mac Studio main document. Touch and MIDI inputs go to that local document. The companion opens no network listener.

## Source and build

The native implementation uses Objective-C, AppKit, WebKit, IOKit and CoreMIDI. The MT contact record and actuator inventory follow the repository’s **studio/Sources/NoSpeakerMac/HapticTrackpadDriver.swift**, derived from Cody Collier’s **os6/nospeaker**. The Apple lid feature-report layout follows **NoSpeakerMac/LidAngleHID.swift** from the native studio. Copyright and license notices accompany this download. Source for this companion is available in **tools/mac-studio-bridge/**.

Run `bash "Build and Open.command" --build-only` to build without opening the application. The portable CoreMIDI byte-parser test can be run with `cc wire-test.c -o /tmp/tihulu-wire-test && /tmp/tihulu-wire-test`.
