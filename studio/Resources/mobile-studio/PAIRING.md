# Pocket Studio MIDI pairing

Open **Mixer → Pair over Wi-Fi · QR** in Pocket, including the Pocket window in Performance Stage, Desktop Studio, the Mac preview, or a Studio FX plug-in.

## One scan

1. Put the computer and phone on the same Wi-Fi network. On the computer, choose **Connect MIDI** if needed and select the receiving output. In Studio FX use the DAW track. For a standalone Mac browser, select an enabled IAC bus and listen to it in the DAW.
2. Choose **Connect phone**. Leave the computer window open. A fresh invitation lasts up to two minutes. Anyone with the QR or its full link can use it during that time, so keep it private.
3. Scan the QR with the phone's camera and open the link. Pocket creates and sends the reply automatically. No camera is needed on the computer. If Pocket is already open on your phone you can also use **Scan QR** under **Two QR codes or manual pairing**.
4. Wait for **Receiving MIDI** on the computer and **Paired** on the phone. Choose **Paired MIDI receiver** for the parts you want to send. Keep your intended MIDI channels and choose MIDI or both outputs for those parts. Pairing preserves your existing routing.

The receiver opens a temporary WebSocket subscription to [ntfy.sh](https://ntfy.sh/) when you request one scan. The phone needs internet access to send one encrypted reply to that subscription. The QR link carries the offer and a random 256-bit key in its fragment. Pocket removes the fragment from the address bar on opening. The reply is authenticated with AES-GCM and bound to the exact offer and expiry. The service sees network metadata such as IP addresses, time, an opaque topic and the encrypted message. The sender requests no message caching or Firebase forwarding. The subscription closes after the first authenticated reply, cancellation, failure or expiry.

MIDI uses a direct WebRTC data channel without a TURN relay. It never goes through ntfy.sh. Internet access is also needed to load the hosted Pocket page if it isn't already available. Guest Wi-Fi, VPNs and client isolation can prevent a direct connection. A delivered reply alone does not mean the devices have connected.

## Two QR codes or manual pairing

Use this option to avoid the notification service or when it is unavailable. Load Pocket on both devices first. QR generation, image decoding and compression happen locally.

1. Under **Two QR codes or manual pairing**, choose **Create offline invite QR** on the computer. If a fallback QR already appears, use it directly.
2. Open the invitation on the phone and choose **Create reply QR**. The in-app scanner can create the reply for you. If automatic delivery failed on the phone, use the reply already on screen.
3. In the original computer window choose **Scan QR** and show it the phone's reply. **Read QR image** also accepts a clear screenshot. A new computer window cannot accept the reply.
4. Wait for both connection indicators, then check the part outputs as above.

**Use a code instead** accepts manual codes and QR links. It also appears when the connection is too large for one QR. If a session has expired or you closed its window, start a fresh invitation.

Camera access inside Pocket starts only after **Scan QR**. Stopping the scanner, closing the pairing section or mixer, leaving the page or hiding the page stops its camera tracks. Reading a QR image and using the manual code remain available if camera access is declined or unsupported.

## Bluetooth in Brave and native hosts

If the direct Bluetooth button is unavailable in Brave, open `brave://flags/#brave-web-bluetooth-api`, enable **Web Bluetooth API**, and restart Brave. Platform support still applies; Linux browser Bluetooth support is experimental. QR Wi-Fi pairing remains a separate connection option.

Native hosts can expose **Open Bluetooth MIDI setup** and operating-system MIDI outputs even when their embedded browser does not implement Web Bluetooth. Refresh the outputs after system pairing and use **Send test note** to check the selected output and channel.

A supported web browser connects to an advertising Bluetooth MIDI device. To receive on a Mac, use Audio MIDI Setup → Window → Show MIDI Studio → Configure Bluetooth → **Advertise**. The browser does not itself become an advertising Bluetooth MIDI peripheral.

See [Brave's Bluetooth flag](https://github.com/brave/brave-browser/issues/9586), [Chrome Web Bluetooth support](https://developer.chrome.com/docs/capabilities/bluetooth), [Apple Bluetooth MIDI setup](https://support.apple.com/guide/audio-midi-setup/ams33f013765/mac).

The automated QR checks cover rendered codes, a real browser-to-browser MIDI connection, note release, cancelled scanning, malformed signals, and packaging. Physical camera focus, Bluetooth radios, a particular Wi-Fi network, and sound in a user's DAW still depend on those devices and their setup.
