# Webcam Music in Play Setup · 4 December 2026, Europe/Berlin

The [#569 handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7411200223) provides computer, phone and tablet Webcam Music, separate Phone/Tablet MIDI inputs and local synth. [Chooser claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7411464443) and [loss rehearsal claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7411508814).

**Chooser.** On #569 the instrument button only launched the local browser. Duo setup was in the closed template disclosure and its guidance described only shared-channel routing. [#570](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/570) first commit `facbfa08f68922b464b2e3bb3b70a44f049e262a`, parent `f1a89a95d6399963404dd89bf9baa0aca4883e5e`, retains the primary action, adds a secondary “Set up two Jam players…” action, selects the existing Webcam Music Duo template, expands templates and scrolls there. Selecting the menu action neither replaces a patch nor starts a listener. The existing Prepare instrument path handles dirty-draft confirmation, native input preparation and pairing navigation. The menu disables duo setup in active Builder/group sessions. Named-input and shared-channel instructions now appear in the template. Four exact-source integration checks passed. [Checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7411501937).

**Recovery.** With the local synth active, the browser treated an ended or muted camera as a disconnected Jam client, cleared local status to “Camera off.” and placed reconnect instructions outside the visible local player. The joined client closed without explaining that final MIDI release was unconfirmed. Both injected cases failed on the parent. Commit `887103fad0a40c259384f8a416e42ee32e4b4f57` reuses stopCamera locally and closeForRecovery on an admitted session. The capture epoch rejects events from retired tracks. [Exact product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818211) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47334818213).

| Rehearsal | Observed on exact browser source |
|---|---|
| One/two RGB zones × Notes/Helper/Synth | All six role cases passed. MIDI channel selection, original port cleanup, native MIDI input-only mode and per-channel wheel/CC1 tests passed. |
| Track ended or muted while local synth voices and keyboard sustain were active | Both new tests passed after failing before the change. Local voices stopped, context closed and Start became available. |
| Joined notes player loses capture while a separate browser client holds a note | The affected client reported unconfirmed MIDI release and a new invitation. The other client's track stayed live and its note mask stayed held. This is a client isolation test; the #569 receiver fixture separately covers named Mac ports. |
| Phone, tablet and desktop geometry | Four real Chromium fixture tests passed, including the 320×568, 768×1024 and 1180×800 standalone player. No capture began at page load. |

**Verification.** 292/292 Node event/lifecycle tests plus 4/4 Chromium layout tests, 296/296 locally. The two regression cases inject MediaStreamTrack events; they do not revoke real OS permission. The three shipped modes use browser RGB foreground zones. Native hand-pose MIDI input and measured device depth are separate capabilities. The #569 fallback was downloaded and independently verified with its exact installer selectors, manifests, ZIP/DMG hashes and source/built tree.

**Review.** First-time player: the main action opens local play without pairing. Working musician: inspect the two-player template before changing a patch, then select shared channels or named inputs. UI designer: the local player keeps restart guidance beside the camera; a joined player sees the existing recovery path. [Editable reconstructed chooser](chooser.html).

```mermaid
flowchart TD
    A[Webcam Music] -->|Primary action| B[Local browser player]
    A -->|Menu| C[Duo template]
    C --> D[Prepare and pair]
    B -->|Capture lost| E[Local stop and explicit restart]
    D -->|Joined capture lost| F[Check Mac and request invitation]
```

Cloud results add no physical acceptance. The existing Mac owner retains real hand tracking, USB keyboard/Logic sustain, wheel and CC1 with a second participant, audible cents, latency, depth and device rehearsals. Current inventories: 17/44 overall, 0/12 physical/DAW/first-sound, 0/53 independent UX, all 0 pp change. Local embedding matrix NOT_RUN.
