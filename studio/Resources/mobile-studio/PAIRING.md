# Pocket Studio phone pairing

Open **Mixer → Pair phone · Wi-Fi / Internet QR** on the receiving computer. The same controls appear in Pocket Studio, the Pocket pane in Performance Stage, Desktop Studio, the full Mac Pocket editor and Pocket Studio FX.

## Choose what plays

* **Play through this computer’s sound bank** is on by default for a fresh Pocket session without a saved MIDI receiver. No MIDI hardware, driver or DAW is needed. Press a pairing button to allow this computer to start audio. Keep this window open. On the phone choose a sound, play the pads, or change the instrument while holding a chord. The computer shows the latest instrument and plays the same pitches using its own local sound bank. Pad overrides and the second seat keep their own sounds.
* **MIDI** uses the receiving output you select. Choose **Connect MIDI** first if needed. Selecting a port on initial setup switches to MIDI unless you explicitly selected the sound bank. For a DAW on a Mac use an enabled IAC bus and monitor it on the track. Pocket Studio FX can use its DAW track. On the phone select **Paired MIDI receiver** for the parts that should send MIDI, check their channels and select MIDI or both outputs.
* **Both** are available by selecting a receiving MIDI port and checking the sound bank. The bank follows all parts independently of channel MIDI. If the DAW also produces sound, you may hear two instruments. Uncheck the bank for MIDI only.
* On a paired phone, clear **Also play on this phone** to listen through the computer alone. This mutes just the phone’s built-in sound for the session. Disconnection restores monitoring. It does not overwrite the computer’s saved patches or the phone’s MIDI routes. Use the computer’s master volume to set its listening level. Use **Panic** to release notes.

Use matching versions on both devices for new instrument IDs and bank playback. Keep both pages awake. These modes send performance events, not recorded audio. Network latency and device audio buffers affect timing.

## One scan on the same Wi-Fi

1. Connect both devices to a local network that allows clients to reach each other. Choose the sound bank or MIDI output above.
2. Choose **Connect phone**. Leave the computer window open. A fresh invitation lasts up to two minutes. Anyone with the QR or its full link can use it during that time, so keep it private.
3. Scan the QR with the phone's camera and open the link. Pocket creates and sends the reply automatically. No camera is needed on the computer. If Pocket is already open on your phone you can also use **Scan QR** under **Two QR codes or manual pairing**.
4. Wait for the paired status, close the mixer on the phone and play. For bank playback no further routing is necessary.

The receiver opens a temporary WebSocket subscription to [ntfy.sh](https://ntfy.sh/) when you request one scan. The phone needs internet access to send one encrypted reply to that subscription. The QR link carries the offer and a random 256-bit key in its fragment. Pocket removes the fragment from the address bar on opening. The reply is authenticated with AES-GCM and bound to the exact offer and expiry. The service sees network metadata such as IP addresses, time, an opaque topic and the encrypted message. The sender requests no message caching or Firebase forwarding. The subscription closes after the first authenticated reply, cancellation, failure or expiry.

Local MIDI and bank events use a direct WebRTC data channel without a TURN relay. It never goes through ntfy.sh. Internet access is also needed to load the hosted Pocket page if it isn't already available. Guest Wi-Fi, VPNs and client isolation can prevent a direct connection. A delivered reply alone does not mean the devices have connected.

## Different networks or mobile data

Choose **Internet QR · Beta** instead of the same-Wi-Fi button. Open the QR on the phone or copy its private link to the phone. This mode also works when a guest network blocks device-to-device traffic. Both devices need internet access throughout the performance. It makes no WebRTC connection, requires no port forwarding, and contacts the relay only after you choose Internet QR or open its invitation.

The WebSocket endpoint is the [public EMQX test broker](https://www.emqx.com/en/mqtt/public-mqtt5-broker) on port 8084. It is shared, best effort and can be blocked or congested. Anyone can observe the encrypted bytes, topic, size and timing. The service can see network metadata, including IP addresses. Never share a QR or link publicly. A random 256-bit session key is in the link fragment. It is removed from the phone's address bar. A hash-derived topic, separate direction binding and fresh AES-GCM IVs protect the contents. The receiver admits one phone, verifies a fresh challenge and only accepts ordered messages from that session. No retained messages or offline queues are requested. Disconnection, missing packets or a heartbeat timeout stops playback to avoid stuck notes. Start a new invitation to reconnect. The two-minute limit applies to joining, not the performance.

For the lowest delay, use the same local network and **Connect phone**. Two-QR pairing also requires a working local network.

## Two QR codes or manual pairing

Use this local option to avoid the notification service or when it is unavailable. Load Pocket on both devices first. QR generation, image decoding and compression happen locally.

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
