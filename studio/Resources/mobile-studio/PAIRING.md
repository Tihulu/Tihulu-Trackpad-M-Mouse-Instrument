# Pocket Studio MIDI pairing

Open **Mixer → Pair over Wi-Fi · QR** in Pocket, including the Pocket window in Performance Stage, Desktop Studio, the Mac preview, or a Studio FX plug-in.

## Wi-Fi with two QR codes

1. Connect the phone and computer to the same local network. On the receiving computer, enable MIDI and choose the receiving output. In a Studio FX plug-in choose its DAW track; for a separate DAW on a Mac, choose an enabled IAC bus and listen to that bus in the DAW.
2. Choose **Create invite QR** on the computer. Scan the invitation with the phone camera, open its Pocket link, and choose **Create reply QR**. You can also use **Scan QR** inside an already open Pocket window.
3. Keep the computer's original window open. Choose **Scan QR** there and show it the reply on the phone. **Read QR image** accepts a clear screenshot when a camera is unavailable.
4. Wait for **Receiving MIDI** on the computer and **Paired** on the phone. Choose **Paired MIDI receiver** as the output for the parts you want to send and keep their intended MIDI channels.

The reply belongs to the window that created the invitation. Opening the reply link in another window cannot complete that original connection. If the original window has closed, create a new invitation.

**Use a code instead** retains the original invite/reply workflow and accepts both manual codes and QR links. Large connection descriptions that cannot fit in a single QR automatically expose this fallback.

QR generation, image decoding, and signal compression run locally. Pairing uses the existing local WebRTC data channel without an external signaling or relay server. A QR exchanges connection information; both the invitation and reply must reach the other device. Guest Wi-Fi or network client isolation can prevent a direct connection even when both devices show the same network name.

Camera access starts only after **Scan QR**. Stopping the scanner, closing the pairing section or mixer, leaving the page, or hiding the page stops its camera tracks. QR image upload and manual codes remain available when camera access is declined or unsupported.

## Bluetooth in Brave and native hosts

If the direct Bluetooth button is unavailable in Brave, open `brave://flags/#brave-web-bluetooth-api`, enable **Web Bluetooth API**, and restart Brave. Platform support still applies; Linux browser Bluetooth support is experimental. QR Wi-Fi pairing remains a separate connection option.

Native hosts can expose **Open Bluetooth MIDI setup** and operating-system MIDI outputs even when their embedded browser does not implement Web Bluetooth. Refresh the outputs after system pairing and use **Send test note** to check the selected output and channel.

A supported web browser connects to an advertising Bluetooth MIDI device. To receive on a Mac, use Audio MIDI Setup → Window → Show MIDI Studio → Configure Bluetooth → **Advertise**. The browser does not itself become an advertising Bluetooth MIDI peripheral.

Sources: [Brave's Bluetooth flag](https://github.com/brave/brave-browser/issues/9586), [Chrome Web Bluetooth support](https://developer.chrome.com/docs/capabilities/bluetooth), [Apple Bluetooth MIDI setup](https://support.apple.com/guide/audio-midi-setup/ams33f013765/mac).

The automated QR checks cover rendered codes, a real browser-to-browser MIDI connection, note release, cancelled scanning, malformed signals, and packaging. Physical camera focus, Bluetooth radios, a particular Wi-Fi network, and sound in a user's DAW still depend on those devices and their setup.
