# Pocket Studio phone pairing

Open **Mixer → Pair phone · Wi-Fi / Internet QR** on the receiving computer. The same controls appear in Pocket Studio, the Pocket pane in Performance Stage, Desktop Studio, the full Mac Pocket editor and Pocket Studio FX.

## Choose what plays

* **Play through this computer’s sound bank** is on by default for a fresh Pocket session without a saved MIDI receiver. No MIDI hardware, driver or DAW is needed. Press a pairing button to allow this computer to start audio. Keep this window open. On the phone choose a sound, play the pads, or change the instrument while holding a chord. The computer shows the latest instrument and plays the same pitches using its own local sound bank. Pad overrides and the second seat keep their own sounds.
* **MIDI** uses the receiving output you select. Choose **Connect MIDI** first if needed. Selecting a port on initial setup switches to MIDI unless you explicitly selected the sound bank. On Mac, select the DAW’s virtual MIDI input or an enabled IAC bus and monitor the corresponding track. Pocket Studio FX can use its DAW track. On the phone select **Paired MIDI receiver** for the parts that should send MIDI, check their channels and select MIDI or both outputs.
* **Both** are available by selecting a receiving MIDI port and checking the sound bank. The bank follows all parts independently of channel MIDI. If the DAW also produces sound, you may hear two instruments. Uncheck the bank for MIDI only.
* On a paired phone, clear **Also play on this phone** to listen through the computer alone. This mutes just the phone’s built-in sound for the session. Disconnection restores monitoring. It does not overwrite the computer’s saved patches or the phone’s MIDI routes. Use the computer’s master volume to set its listening level. Use **Panic** to release notes.

Use matching versions on both devices for new instrument IDs and bank playback. Keep both pages awake. These modes send performance events, not recorded audio. Network latency and device audio buffers affect timing.

## Recording automatic parts

On the computer, open **Mixer → Pair phone**, connect MIDI, then select the DAW’s virtual input under **Receiver MIDI output**. For Logic Pro Virtual In, enable it in **Logic Pro → Settings → MIDI → Inputs**. Use matched channels on the phone and in the DAW. A typical layout uses 1 for chords, 2 for arpeggio, 3 for bass and 10 for drums. Turn off the computer sound bank and phone monitoring when listening through the DAW alone.

### Trackpad glide

In **Fretted** mode, **Glide** beside **Output** controls how long a held finger takes to reach the next fret. **Auto** uses 36 ms when the playable notes include microtonal pitches. Select **Off** for separate MIDI keys or choose a time from 20 to 160 ms. The choice is saved on this device. **Fretless** follows finger position directly.

For a DAW, turn on **Per-note MIDI tuning** for Trackpad and set the receiving instrument's pitch bend range to **±2 semitones**. Keep its own portamento off when comparing. A slide uses the tuned pitches at both ends. The receiver may see several pitch changes on a single held MIDI key. When the next pitch exceeds the bend range the sender changes keys, which can retrigger the synth envelope. Ordinary single-channel MIDI rounds to whole notes.

### Computer Sequencer

1. On the computer select **Automatic MIDI timing → Computer Sequencer · Local QR**, then **Connect phone**. Use the same local network on both devices. You can also switch a connected pair while stopped.
2. Scan the invitation on the phone. In its mixer, route the desired backing parts to the paired MIDI output. Choose MIDI to monitor through the DAW alone. For a live Trackpad solo, assign a spare channel such as 5.
3. Load a song or create a custom set. Choose your accompaniment on the phone and press **Play**. Check for **Computer Sequencer · Playing** on the computer. Keep both pages open. Use **Stop song** to end the score while sustaining your solo. Use **Panic** to release everything from this session.

To play from **Hand Studio** or **Gamepad Studio**, choose its button in the paired phone's mixer. Use the song or custom set **Play** button in that studio. The computer uses the same backing channels you assigned in Pocket, for example chords 1, arpeggio 2, bass 3 and drums 10. Each part has one channel. The studio's own sound can play in parallel, so turn down local monitoring if you hear it twice. Check for **DAW playing**. If you see **Local only**, stop, check the routes and restart playback. Closing the studio stops the transferred score. Live gestures, controller buttons and separate practice modes stay local. Opening a studio directly always works without pairing.

Loading a factory song sets its BPM, a practice groove and its time signature when the arrangement has a single known meter. Changing or unspecified meters retain your grid. The groove remains editable and drums stay on or off as you set them. Recorded loops keep their meter. A shared Performance session passes the song tempo and meter to other panels, with independent drum patterns.

For Veridis Quo, try **107 BPM**, **Synthwave** arpeggio and **Groove** bass at **1/8**, with the **House** kit set to trigger on notes and drum latch off. Start DAW recording with some lead-in. Align the first downbeat in your project. The DAW and Pocket transports have independent clocks.

Play transfers the current arrangement, pad edits, channel assignments and accompaniment settings over the ordered local connection. The computer generates the DAW notes and gates on its own clock. Live playing, Start, Stop and setting changes still depend on the network. A detected disconnect silences the receiver. Running the built-in sound bank in parallel still uses the phone's performance stream.

Internet QR, older peers, tuned MIDI channel pools and scores that exceed the 24 KiB transfer limit use the previous MIDI timing setting. Editing the playback order during playback returns the remaining steps to the normal MIDI stream at the next chord. Press Stop and Play again to transfer the new order.

### Direct and buffered MIDI

The other **Automatic MIDI timing** options set a fixed playout buffer for timestamped automatic parts on the paired receiver. Select it before starting, since changing it releases received notes. The computer remembers your choice. Live taps and the local sound bank bypass this buffer. For overdubs where you need immediate feedback, try **Direct** or **Light**. For recording a backing track, start at **Recording** and leave a little lead-in. Align the first beat with your project afterwards. This does not synchronize the DAW transport or compensate its audio latency.

| Setting | Added wait | Use |
| --- | ---: | --- |
| Direct | 0 ms | No added delay |
| Light | 25 ms | Default for automatic parts |
| Balanced | 50 ms | Occasional short stalls |
| Recording | 100 ms | More room for uneven packet arrival |
| Unstable link | 150 ms | When late arrivals persist |

After pairing, the mixer shows the WebRTC heartbeat round trip when available. For timed MIDI, **Peak variation** is the largest measured delay above the fastest observed sender-to-receiver baseline. **Late** counts distinct musical timestamps arriving more than 1 ms past the buffer deadline. These include phone scheduling and browser delays. They do not measure one-way network or DAW audio latency. If the count keeps growing, increase the buffer or try a more stable local connection.

Use an up-to-date Pocket page on both devices. Compatible peers group simultaneous automated MIDI events on the same reliable, ordered connection. Older peers continue to use individual immediate messages. Stop and panic clear pending notes for the receiver. The buffer does not apply to raw MIDI from older devices, Bluetooth MIDI or sound-bank mirroring.

## Trying a local connection over iPhone USB tethering

This is an experimental network path. iPhone Safari cannot expose a physical USB MIDI endpoint. The local WebRTC invitation is the same as **Connect phone**.

1. Connect the iPhone to the Mac with a data cable. Trust the Mac when prompted and enable [Personal Hotspot over USB](https://support.apple.com/guide/iphone/iph45447ca6/ios). Check that **iPhone USB** is connected in the Mac’s Network settings.
2. To test the cable path, disconnect other network interfaces on the Mac before creating a fresh invitation. The one-scan invitation uses the internet and may consume mobile data.
3. Choose **iPhone USB tethering → Try local QR over USB tethering**. If both browsers can reach each other, the usual local WebRTC connection opens. Browsers cannot select the cable, verify the physical path or guarantee that iOS exposes a reachable interface to Safari. If the connection fails, return both devices to the same Wi-Fi and create a new QR.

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
