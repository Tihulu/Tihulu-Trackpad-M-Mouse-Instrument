# TIHULU Remote — experimental preview user guide

Web Remote lets a phone or tablet browser control an instrument on the Mac. The Mac serves a page over HTTPS and receives input over a secure WebSocket (WSS). MIDI is a separate output choice on the Mac. The instructions below apply to the development Preview. Real-device connection and first-sound evidence must name the tested build and browser.

## Choose a surface on the phone or tablet

After pairing, **Play → Choose an instrument** shows large buttons for the controls assigned by the Mac. A phone assigned only to drums offers **Drum pads** and **Air Drums**. A melodic player can open **Piano** or **Webcam Music**. Choosing a surface reveals its enable or start control. Touch **Open combined controls** to use the full layout, or open **All performance modes** for the sequencer and other tools.

On a paired camera using **Helper only**, choose the first hand’s Mac assignment. Under **Also control with first-hand height**, check any additional assigned effects that should rise and fall together. The second hand, when enabled, keeps its own assignment. The Mac may hide the MIDI target in its invitation. For independent height, distance, wrist, pinch and fist gestures use **Open Hand Studio → Helper only → Choose multiple effects…**.

## Play together on one Mac

In **Play Setup → Webcam Music**, choose **Connect up to four Jam players…**. The **Four-player camera and keys jam** layout gives each performer a separate MIDI input and channel. The four slots accept phones or tablets in any combination. Each player can use assigned touch keys, camera notes or a keyboard Helper.

On first use select **Set up the Mac connection check**. Follow the certificate steps below, start the Mac-only listener and run the TLS and source diagnostic. Stop that listener and return to the four-player setup. Load the preset, **Save groups**, then open **Mobile group controllers → Private LAN**. Select the Mac's private address and matching identity and choose **Start standard MIDI + LAN**. All players open the same HTTPS address or scan the same address QR. For each player, choose **Create one-time invitation** and pair within 60 seconds. The Mac selects the next free slot when the previous player joins.

In your DAW, select the named group input displayed for each player on its own software instrument track. Channels 1 through 4 carry lead, bass, keys and high melody respectively. Try a touch key before turning the camera on to check the sound route.

For a mixed group, choose **Instrument Groups → Party Jam → Three cameras + Air Drums**. The first three mobile slots play lead, bass and keys on separate inputs. The fourth plays the full eight-piece drum kit on its own channel-10 input. Each slot accepts a phone or tablet. Choose **Air stick** on the fourth device. To tune the melodic players individually in Logic, open **Camera scale on a Logic track** in the Mac's mobile group panel.

### Air Drums with one or two phones

Choose **One phone · Air Drum stick** for the complete eight-piece kit, or **Two phones · Air Drum sticks** for a split kit. Load and save the chosen group preset and start the same private LAN connection. Pair each phone to its own slot. Select **Air stick** on the phone, allow motion when prompted, tap a kit part, hold still to arm, then make a small stroke. After release, tap another part to retarget. The kit's XY editor sets the positions of the tappable pieces. Each phone shows the last hit the Mac accepted.

## Set up HTTPS for the first phone or tablet

In the Mac Preview, open the **Webcam Music** menu and choose **Connect one phone or tablet…** for one player. Use **Connect two Jam players…** for two players. In **Phone & Tablet Connection**, choose **Prepare camera certificates…**. Select the Mac address on the same private network as the phone, choose an identity password and click **Create certificate files on this Mac**. The sheet shows the public certificate's SHA-256 fingerprint. Choose **Show certificate files in Finder**. An existing server identity that your devices already trust can also be used.

1. **Mac.** Open `Camera-Root.cer` and add it to the login keychain. In Keychain Access, double-click that root, expand **Trust** and set **Secure Sockets Layer (SSL)** to **Always Trust**. Open `Mac-Identity.p12`, enter your chosen password and import it into the login keychain. Keep the encrypted identity on the Mac. Under **My Certificates**, the server identity is named **Tihulu Webcam** followed by the selected IP address.
2. **iPhone or iPad.** Transfer only `Camera-Root.cer` directly from your Mac and verify its fingerprint against the sheet. Install the downloaded certificate profile in Settings. Then go to **Settings → General → About → Certificate Trust Settings** and enable full trust for this specific root. [Apple certificate trust instructions](https://support.apple.com/en-us/102390)
3. **Android.** Transfer the same public `.cer` directly to the phone. In Settings, search for **Install a certificate** and choose **CA certificate** under **Encryption & credentials**. Check the issuer/fingerprint against the Mac before confirming. Exact menus vary by manufacturer. A managed phone may require its administrator. Open the displayed HTTPS address in a browser that uses the installed root.
4. **Pair.** In the Mac panel choose **Load Keychain identities** and select **Tihulu Webcam** for your chosen IP. Complete the Mac check below and start the LAN listener. On the phone, scan the address QR. A certificate warning means that the IP, expiry or device trust still needs attention. If the page opens but never pairs, check the fresh invitation and that the two devices can reach each other on TCP ports 9444 (page) and 9443 (musical controls). A guest Wi-Fi network may isolate its clients.
5. **Play.** Enable **Send paired controls to the DAW** on the Mac before starting the LAN session. On the paired browser, choose **Play → Webcam Music**, select **Notes only** or **Helper only**, and allow camera access when starting. For a shared output, select **TIHULU Instrument Builder** on a DAW software instrument track and match the mapped MIDI channel.

The generated identity covers the Mac-only address `127.0.0.1` and the selected private IPv4 address. The server certificate expires after 89 days. If the address changes or the identity expires, create a new pair and repeat trust setup. The issuing private key is discarded during generation. Remove the old root from your devices when retiring that pair.

## Play the Mac sound bank from a phone

In compact Pocket Studio choose **Phone surface → Sound bank and Internet QR**. This opens the pairing section in Full Pocket Studio. Select **Play through this computer’s sound bank**. Use **Connect phone** for the same Wi-Fi network or **Internet QR · Beta** for different networks. Keep the QR private and open the camera link within two minutes. Selecting an instrument or drum kit on the phone updates the Mac’s local playback. **Also play on this phone** lets you monitor both devices. Keep both editors open.

With one scan on the same Wi-Fi only the encrypted reply passes through ntfy.sh. Internet QR sends encrypted notes and controls through the public EMQX test service for the duration of the session. The Mac synthesizes the sound locally. Latency and availability can vary. The full editor does not expose the Mac’s private listener to the Internet.

## Connect a phone or tablet to the private local listener

In the compact Mac Pocket Studio, start the private LAN listener with a trusted TLS identity. Choose **Show phone pairing QR** and open the link with your phone’s camera within 60 seconds. This QR carries a single-use invitation in the URL fragment. The browser removes the fragment, then submits the invitation over the authenticated connection. Keep this QR private. **Pair manually** shows the address and invitation separately. Copying the address leaves out the invitation.

Builder and group sessions retain their address-only QR codes. For the Builder diagnostic, follow these steps.

1. Use the [isolated Preview](REMOTE_R9_PREVIEW_ACCEPTANCE.md). On the Mac prepare a valid patch with a phone or tablet touch route, choose native inputs, and keep MIDI output off for the first check. Open **Phone & Tablet Connection** and select the matching mapping.
2. Load a dedicated trusted Keychain identity for loopback. Choose **Start Mac-only listener**, then **Run TLS + source diagnostic**. The listener uses your current draft for this session. Choose **Save changes** in the instrument editor if you want to keep those mappings. The diagnostic checks pairing and source capabilities. It checks touch/release acknowledgments for mapped XY, or an idle heartbeat otherwise. The loopback address works only on the Mac.
3. After the check passes, choose **Stop diagnostic instrument and set up LAN**. Refresh local addresses and select the Mac's private IPv4 interface on the same network as the phone or tablet. Select an identity trusted for that address and confirm trust on the device. Start the private LAN listener.
4. On the device, scan the address QR or open the displayed HTTPS address (port 9444). On the Mac, create a one-time invitation for the selected phone/tablet mapping. Enter it on the device within 60 seconds. The QR and copied address contain only the page URL. Mapping details and custom labels are separate, optional disclosures.
5. Wait for the browser to finish synchronization and for the Mac to report a paired browser. Open **Play**, enable the mapped touch control, and check its activation and release in the Mac monitor. Acknowledgment records host delivery through the protocol. Check receiver MIDI and audible output separately after enabling MIDI on the Mac.
6. To try Air Drums, prepare an acceleration-strike mapping on the Mac, connect with that mapping, then enable acceleration on the device. Test the phone's motion permission, host events, drum receiver and sound individually.

## Choose an instrument
| Surface | Input | What can be mapped |
|---|---|---|
| XY | Touch position and contact | X/Y/contact to configured valid MIDI destinations |
| Drum pads | Eight logical pads | Note targets, including custom kit/channel |
| Piano | 25 logical keys in two overlapping ranges, sustain | Notes and sustain; default pitch scale guide only when verified |
| Pedalboard | Expression, volume, wah, sustain, two switches | Continuous CC/bend or compatible binary controls |
| Pocket Wah | Relative orientation | Tilt axes to CC/bend |
| Acceleration / Air Drums | Gravity-free motion magnitude/onset | CC/bend and configured percussive notes |
| Gyroscope | Rotation magnitude | CC/bend |

Labels are descriptive, not evidence of actual output. The host's patch decides MIDI targets; the client cannot set arbitrary destinations. Without disclosure, use logical control IDs. Sensor permissions are requested explicitly when enabling the relevant surface. Unsupported or stale sensors fail closed, not fabricated.

## Play and release
Conservative mode permits one of XY/drums/piano/pedals plus up to two sensor streams, or up to three sensor streams alone. The simulated 35 combinations passed six profiles and two workloads; real devices may still fail. Experimental mode is opt-in from Setup while idle, and can fail-close when overloaded. Never rely on the displayed Mac ACK round trip as MIDI or audio latency.

Use Release my controls to cancel unsent inputs and release sent owners. Wait for required acknowledgments, then re-enable controls explicitly. If release cannot be confirmed, the connection closes; Mac cleanup still needs verification in a MIDI monitor. Disconnect revokes only the peer's ownership. Panic Stop is the separate Mac emergency action; do not use concurrent stable/preview processes on shared hardware.

## Troubleshooting
- No LAN option: first complete trusted loopback diagnostic for a configured source.
- Pairing rejected: check source mapping, listener, trust, expiration and capacity. Request a fresh invitation; do not reuse refused or expired invitations.
- No mapped controls: check the Mac patch and source; do not bypass manifest validation.
- Sensor unavailable: check browser secure context and explicit permission, then choose a supported control.
- Input delayed: reduce enabled surfaces, use conservative mode and a reliable local network; reconnect explicitly after a fail-close.
- MIDI absent: ACK only proves host protocol acceptance. Verify MIDI ON, the selected virtual source and actual MIDI monitor/DAW routing. Never infer output from UI alone.

## Report acceptance
Use P01-P14 in [acceptance matrix](REMOTE_R9_ACCEPTANCE_MATRIX.md). Record exact artifact head/checkout, system/browser versions, control modes and observed MIDI commands. Redact secrets, addresses and private mapping text. No public release or stable replacement is authorized.

### Local performance layout (experimental)

In Setup, choose a mapped panel, move it earlier/later, toggle tablet full width, or select compact/normal/large playing surfaces. Release and disable controls before editing. Save stores only a versioned fixed-panel presentation preference in this browser; Reset restores the default and removes it. It never stores pairing codes, host mappings, device labels or active state. Unsupported/malformed stored data falls back to default. A different browser has its own layout. This is panel arrangement, not arbitrary new MIDI mapping or a freeform pixel editor.

Panel handles also accept touch/pointer drag to reorder mapped sections; move buttons remain a keyboard-accessible alternative. Reordering happens only on a completed idle drag. Cancellation, disconnect or leaving Setup discards the gesture. This does not create new controls or change their host assignments.

In Setup, panel-specific size and drum/pedal grid column preferences can override the overall size. Existing saved panel arrangements remain compatible. These are presentation-only; narrow screens retain a two-column fallback. Save/Reset includes the additional preferences. No new MIDI mappings, controls or wire messages are created.

Sustain and the two FX switches now have separate Hold/Toggle preferences in Setup (only mapped switches may be edited). Hold supports pointer and keyboard release, including cancellation and multiple fingers on one switch. Release All and disconnection clear local hold ownership. This is input behavior, not a change to the Mac mapping. The existing pedal snapshot protocol and safety deadlines are unchanged. Default remains Toggle.

Mapped drum pads and pedal controls can now be individually reordered within their existing panel. Dormant/unmapped identities keep their stored positions; unmapped pedal cells are hidden. Reordering actual control nodes does not create aliases or change the host bit positions, labels or assignments. Preferences persist locally alongside panel geometry and Hold/Toggle.

### Custom performance panel

Combine up to eight already mapped drum/pedal controls, including the existing expression/volume/wah sliders, into a personal mixed panel. Setup supports add, remove and reordering. The actual control node is moved, never cloned; original stream ownership, MIDI bit identity, enable/release rules and conservative workload limits remain unchanged. Unavailable saved selections stay dormant and never activate automatically. Layout editing requires an idle session. This is composition of existing host-mapped controls, not arbitrary new MIDI endpoints or freely assigned CCs.

Mapped expression, volume and wah sliders support horizontal or vertical native range controls and independent initial levels from 0–100%. Settings only change the local presentation and inactive value; the host receives nothing until the user explicitly enables and activates the mapped pedal. Custom panel placement follows the actual DOM/keyboard order. Moved controls are omitted from their original panel's individual reorder editor.

## App-free browser access (phone / tablet)

Native Android/iOS diagnostic apps are optional. The Mac serves the local Remote web page at `https://<selected-private-ip>:9444/` and its authenticated WSS controller at port 9443. The numeric address must be the Mac-selected RFC1918 interface, not a public address or arbitrary bind. Complete the Builder loopback diagnostic, select a trusted certificate matching that address and enable private LAN explicitly. Copy the web address or scan the address QR; enter the separate 64-hex-character invitation within 60 seconds. No public server, forwarding, certificate warning bypass, external CDN or installation of a mobile TIHULU app is needed. Trust provisioning on the client is still necessary. Loopback is Mac-only. Browser capabilities differ; use a current browser supporting secure WebSocket and the needed input APIs.

The unpaired Connection screen offers an optional local camera diagnostic. Choose front/rear preference or an available lens after permission, and zoom only if the active track advertises and confirms a valid range. Video stays in the browser; no audio, recording, network camera upload, hand recognition, depth or MIDI is performed by this check. Stop before pairing; pairing, hidden page and active-window focus loss stop capture. A cancelled permission request must settle before another starts. Native LiDAR/ToF APIs and browser hand inference are distinct future work. Existing mapped touch, piano, drum, pedal, arpeggio and motion controls remain available without an app.

### Experimental web camera motion helper

When the paired slot has an assigned continuous pedal, Play offers Camera motion helper. Select the mapped expression/volume/wah lane, keep the camera stationary, explicitly start the local camera, and move within its view. A small 16×12 luminance frame difference measures image change (including lighting or camera movement), not hand pose, distance, or direction. It sends only the existing pedalboard snapshot through the one-ACK scheduler, never video. The mode is exclusive, manual pedal controls are disabled, zoom is locked while playing, and unsupported video-frame callbacks cannot start. Quiet frames release the helper; stale/invalid frames, overdue release, focus loss, or camera end close the connection. Stop or switch modes to release. No hand-recognition model or native depth API is included; browser/physical latency and accuracy remain acceptance tasks.

Camera motion helper calibration options: choose motion amount, horizontal or vertical motion centroid (not hand position); sensitivity (low/normal/sensitive), full/center/left/right region, optional common brightness shift subtraction and inverted active output. The default startup calibration needs three consecutive quiet frame comparisons before any active output. Direct is an explicit experimental bypass of baseline calibration, not a bypass of permission, deadlines or ownership. Stop before changing settings. Inversion preserves neutral release; an active zero is a valid mapped helper level. Region values are full-frame normalized; lighting compensation is approximate, not a guarantee against false positives.

For paired camera performance, a stopped user can also request a numerical zoom factor. The selected camera must advertise that factor and report the same applied value before the video processing loop begins. Unsupported or unconfirmed zoom stops capture; blank means device default. The running helper never changes zoom, and late zoom completion after Stop cannot arm a sensor. Browser/device physical acceptance remains open.

The paired camera helper can explicitly assign up to three distinct mapped continuous pedal lanes to amount, X or Y metrics. All chosen values are delivered atomically in the existing v6 pedal snapshot (one ACK lane), with shared quiet baseline, inversion and release. Duplicate/unassigned lanes are refused before permission. These are image-motion metrics, not physical XYZ position. Existing single-target mode remains the default. No new wire schema or extra connection.

Camera settings can be explicitly saved, loaded or reset while idle. The versioned, bounded browser-local record contains only primary metric, sensitivity, region, facing preference, zoom request, baseline and light/inversion preferences. It excludes invitations, physical lens IDs, assigned MIDI lanes and all sensor data. Loading does not arm capture. Any saved zoom remains subject to the live track verification. The first quiet frame cancels an unsent camera activation rather than replaying a stale onset after another ACK.

Each selected camera helper now has an independent bounded gain (50%, 100%, 150%, 200%) and inversion. Gain clamps to 0–100 before inversion; the released state always has zero mask and zero levels. Sensor profile v2 adds gain, extra metric and extra inversion preferences without storing assignments. Version 1 profiles load with neutral gain and extra inversion defaults. No stored preference can enable capture or bypass live lane authorization.

The helper stops on display rotation even while neutral, rejects changes to reported frame geometry and initially reported track identity/facing/zoom, and rejects stale capture timestamps when the browser supplies them. Where captureTime is absent, only local callback/receipt freshness is established, not exposure age. A changed sensor/view requires an explicit fresh start and calibration; there is no live camera switch during an active helper.

## Find the device from Play Setup

**Phone or tablet** opens connection setup for the selected device or a multi-player Jam preset. In **Xbox controller**, use the preset map or custom mapping editor and choose **Check physical buttons and sticks…**. Move a stick or press a trigger to see its direction, level and current assignment. Inspection ends when the sheet closes.

**LiDAR · distance control** opens the native depth setup. Choose an instrument group and a mobile player, then **Choose what movement controls…**. The editor offers Instrument, Helper and Hybrid roles. In the native iOS depth controller, keep the device still, present your palm to the rear sensor and calibrate the playing range. The display shows measured X/Y, distance in metres and the direction back into range. A compatible scene-depth sensor is required for measured Z.
