# Webcam Music from a Mac or a phone to a Logic instrument

4 December 2026, Europe/Berlin. Trackpad cloud development session. This engineering digest records the owner’s report, inspection of the #572 source and [draft #573](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/573). The verified draft head is `216a23c85ba7e48d92d1b6ee771bba4ccd15832a` on branch `agents/mobile-webcam-lan-logic`. The tested tree is `db580fd0e951139ea667004e3e6f093658ae4eeb`. The local account path, private invitations and original conversation stay out of the public record.

A musician opened **Play Setup → Webcam Music** on the Mac and landed on a cached HTML file. The page said that the camera was off and described an HTTPS requirement. Scanning for MIDI inputs still left the musician without a way to play a Logic software instrument. The requested starting point on the phone was a page served by the Mac over the local network. [Previous Webcam Music guide](../webcam-music/calim.md) · [Previous paired first-note record](../paired-first-note/preview.md).

## What the source showed

The Mac launcher explicitly wrote a self-contained HTML page and opened a `file:` URL. The HTTPS sentence was permanent explanatory text, so it could appear before any permission request. The standalone synth accepted incoming keyboard events. Sending music to a DAW requires an output route, and a browser without Web MIDI cannot open such an output. The paired browser already had a separate route through the Mac. Published CoreMIDI fixture results in the earlier checkpoint cover the MIDI receiver. Audible Logic, real camera capture and physical USB keyboard results remained open when the owner reported this problem.

## Decisions in the candidate

| Playing intention | Entry point and destination | Decision |
| --- | --- | --- |
| Hear the Mac browser synth | **Play on this computer** opens an HTTP origin bound to `127.0.0.1` on a system-selected port. | Reuse the same origin during the app session and wait for the listener before opening the default browser. The static page loads a same-origin script. The browser asks for camera access only on Start. |
| Play camera notes in Logic on this Mac | **Mac camera → Logic notes** prepares the native camera patch and Builder MIDI output. | Pinch for note 60, open for release, move horizontally for bend and vertically for expression. This is the native Air instrument. The browser’s note zones provide a different playing gesture. |
| Shape an existing Logic instrument with a keyboard | **Mac camera → Logic keyboard Helper** prepares native right-hand CC1 and left-hand pitch bend on channel 1. | The keyboard supplies the notes. A track listening to both input ports on the same channel receives both performances. |
| Use direct browser MIDI on the Mac | **Notes only** or **Helper only → Find MIDI outputs**. Select a connected port and the track channel. | In Notes only, a test note lets the musician listen before starting the camera. Helper only leaves note generation to the keyboard. Where Web MIDI is unavailable, the player points back to the appropriate Mac preset. |
| Use a phone or tablet camera on the LAN | **Phone or tablet → Logic over LAN** prepares a single Phone mapping on channel 1. A tablet can pair with that invitation. | Reuse the existing private HTTPS page, TLS listener and scoped musical controls. The device processes its own video. Helper can use the preset’s modulation, pitch bend, filter or sustain assignment. For two players the Duo preset has separate invitations and optional independent MIDI inputs. |

### Editable route diagram

This diagram reconstructs the candidate’s signal paths from the code.

```mermaid
flowchart TD
    G{Playing surface} -->|Mac browser| B{Browser role}
    G -->|Mac native camera| N[Builder camera preset]
    G -->|Phone or tablet| P[Paired HTTPS controller]
    B -->|Synth| S[Device speakers]
    B -->|Notes or Helper| W[Selected Web MIDI output]
    P -->|Mapped controls over WSS| M[Mac Builder MIDI source]
    N --> M
    M --> L[Armed Logic instrument track]
    W --> L
    K[Physical keyboard] -->|Notes on Helper channel| L
```

## Camera trust and musical evidence

The Mac-only browser player needs no LAN certificate. A second device uses the Mac’s private IPv4 address and needs a trusted HTTPS identity. The candidate’s preparation sheet generates a public root certificate and a password-protected Mac server identity. The public certificate’s displayed fingerprint can be compared on the receiving device. The private identity belongs on the Mac. The page address can be shared with a QR code. Admission requires the separate invitation. [Turkish playing and pairing instructions](calim.md).

| Evidence | Observation |
| --- | --- |
| Previous candidate | #572 at `02b9f4f53717efc65fd7b1b0e4a6ad2820df6e10` fixes hand voices being crowded out by a sustained keyboard chord. Its tests and digital audio render are inherited evidence. |
| Browser origin and camera lifecycle | Chromium 156 loaded the candidate HTML and JavaScript from a loopback fixture with the production response policies. It reported a secure context and exposed camera and Web MIDI APIs. The camera remained off on load, Start acquired a live synthetic track, Stop ended that track and made restart available. Only the page and its script were requested. No page errors were observed. |
| Playing view and MIDI regression | On #572 all seven small-screen live-playing rehearsals missed their acceptance conditions. On the new candidate 7/7 passed, including camera, Stop and feedback together with the original setup restored afterward. Six MIDI regression cases went from 0/6 to 6/6. The combined browser and layout suite passed 311/311. |
| Native server | A macOS regression requests the actual bound URL and script, reopens the same origin, checks the camera and content policies, and exercises rejection of the old file path. |
| Owner hardware remaining | Mac camera gesture to audible Logic sound, phone trust and pairing on the owner’s Wi-Fi, USB keyboard plus camera Helper, timing and two-player isolation require physical rehearsal. No physical acceptance was added. |

## Review notes

- A first-time player needs the destination to be visible before granting camera access. The new browser labels distinguish a keyboard input for the local synth from the output connected to the DAW. The portable browser test note isolates routing from camera tracking.
- A working musician using a separate keyboard must let both its notes and the camera’s controls reach the same Logic track on the same channel. The native presets make that destination available even when the browser lacks a MIDI API.
- For the interface designer, “Camera off” should describe transport state and each separate blocker should identify the action that resolves it. The playing view now keeps video, feedback and Stop together. Real camera framing, reach during physical mobile play and the first-use certificate procedure still need independent observation.

Audited project acceptance at the previous comparable checkpoint was 17/44 (38.6%). Independent physical, DAW and first-sound evidence was 0/12 and independent UX closure was 0/53. Local browser pass counts use separate denominators.

At archive publication GitHub had created [product run 47387622302](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47387622302) and [retrieval run 47387622162](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47387622162) for the product head recorded above. Their final outcomes and the independently checked downloadable DMG belong in the subsequent package receipt.
