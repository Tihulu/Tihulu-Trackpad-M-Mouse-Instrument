# Mobile performance surfaces and first sound

4 December 2026, Europe/Berlin. Owner planning session following the verified #573 Preview. Public engineering summary and proposed designs.

The owner asked what performers would do on a phone and a tablet, how they would join over a private LAN and how to get past the certificate preparation screen. The new proposal keeps session setup on the Mac, prioritizes one large playable surface on a phone, and pairs an instrument with a deliberately limited second control surface on a tablet.

- [Turkish performance, connection and acceptance plan](mobil-calim-plani.md)
- [Offline interactive mockup](mobile-ui-plan.html)
- [Phone drum pads](mobile-ui-phone.png) and [tablet with a held note and modulation](mobile-ui-tablet.png)
- [Verified Mac Preview, installer and limits](../webcam-lan-logic/preview.md)

## Walkthrough

The interactive mockup starts with eight phone drum pads. Select Tablet for a note grid and independent expression controls. Hold a note with sustain and move CC1. Switch to Phone and select Release my controls. The tablet’s held note and CC1 should persist. Play and Connection can be explored without devices. The target names and monitor readings are simulated. The mockup creates no network connection, camera session, audio or MIDI port. These are screenshots of the proposed interface.

The first implementation step should be a guided connection from a single mobile player to its first sound. A first-time player needs to know that the new certificate identity password belongs to the local Mac file, and that the phone receives the public certificate and a separate one-use invitation. Show the selected address and next button beside each step. Offer the actual assigned test note when a paired player's note lane permits it. For Helper-only assignments, invite a keyboard note and show the assigned control responding. Keep device-local Synth distinct from the sound of a DAW software instrument.

A working musician needs Stop and scoped release within reach while the camera or keyboard is running. One player leaving must preserve other performers, and host acknowledgment must remain distinct from hearing the target. A layout designer should validate one-handed phone input, a tablet’s two-hand combinations, portrait/landscape geometry and seeing the setup controls again after stopping. Each supported physical layout needs its own rehearsal.

## Scope and verification

Baseline is #573 at 8a14cc21062b55b52ee96620bf3adccb9118d120. Its production and retrieval runs were [47393660646](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660646) and [47393660484](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660484). All six jobs passed. The dated Turkish plan distinguishes the existing responsive player, pairing, MIDI and mobile sensor implementations from proposed first-sound guidance, concurrent tablet combinations and spatial drums. The proof of the layouts in this entry is the offline mockup, not a newly packaged product. A Chromium rehearsal checked four widths across both device designs and four play modes for horizontal overflow (32 combinations), plus scoped release, sample pairing, note lifecycle, sustain and the simulated camera zone control.

The #573 readout remains 17/44 overall, 0/12 independent physical/DAW/first sound and 0/53 independent UX. The next physical evidence is an actual mobile connection, an audible armed Logic track and a separately observed MIDI release. Two-player isolation follows the single-player first sound.

## Source anchors

- [Private LAN setup and first device](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/8a14cc21062b55b52ee96620bf3adccb9118d120/docs/REMOTE_R9_USER_GUIDE.md)
- [Invitation ownership and expiry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/8a14cc21062b55b52ee96620bf3adccb9118d120/studio/Sources/NoSpeakerCore/RemoteTouchProtocol.swift#L92)
- [Webcam presets and player assignments](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/8a14cc21062b55b52ee96620bf3adccb9118d120/studio/Sources/NoSpeakerCore/MusicianQuickStart.swift)
- [Browser play modes and concurrent controls](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/8a14cc21062b55b52ee96620bf3adccb9118d120/studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift#L2062)
- [Native camera and depth capability map](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/8a14cc21062b55b52ee96620bf3adccb9118d120/docs/MOBILE_AIR_NATIVE_SENSOR.md)
