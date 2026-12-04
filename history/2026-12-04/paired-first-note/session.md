# From paired controls to a DAW track

4 December 2026, Europe/Berlin. Public engineering digest for [draft #571](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/571), continuing the [#570 receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7412049758). [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7412885924).

Preparing Webcam Music Duo directs the player to the pairing panel with MIDI off. The output toggle was elsewhere in Builder and the running monitor did not tell the player how to change to a sounding session. The first commit `ac5de9defca478cd9e6ed821d59a4c5e7dfb41cb` on `887103fad0a40c259384f8a416e42ee32e4b4f57` binds the pairing control to the existing session setting. It shows the configured output when a listener is running. Five focused source assertions went from 0/5 to 5/5. [Checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7412909012).

A second source inspection found that the DAW assistant and its clipboard text could recommend the shared Builder port while the receiver used two independent Jam inputs. Commit `039f60d9b80c27603822dfc60d84033b8bf29a4b` on `ac5de9defca478cd9e6ed821d59a4c5e7dfb41cb` projects each channel through the existing RemotePlayerMIDIPlan. The group editor retains its existing group port override. The paired listener reads the same pre-start setting and the active session reads its frozen plan. No MIDI sends or capture activation are introduced.

| Review | Finding and change |
|---|---|
| First-time player | Monitor-only can show healthy input while producing no DAW notes. The stopped pairing panel now provides the output switch and the running panel explains when to stop, enable, restart and pair. |
| Working musician | The Phone and Tablet tracks need their own real port/channel pairs. Both the assistant and copied track setup show the mapped input for each channel. |
| UI designer | Pairing and session options share the same binding. Output stays explicit and a live session displays its frozen configuration. |

[Editable UI reconstruction](routing.html). The regression `dawSetupShowsEachRemotePlayersActualPortAndChannel` checks split, shared and unavailable output on the real Duo template. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026607) · [Retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47344026674) · [Second checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7412926844).

```mermaid
flowchart TD
    A[Prepared Duo] --> B{Enable MIDI before Start?}
    B -->|No| C[Monitor only]
    B -->|Yes| D{Separate inputs?}
    D -->|No| E[Builder port by channel]
    D -->|Yes| F[Jam Phone and Jam Tablet]
    C --> G[Stop and reconfigure]
```

#570 was independently downloaded again and passed its pinned installer selectors, manifests and tree checks. Its DMG SHA-256 is `54ab0cae54cd134ade7674bdce27834ea5ed4d305b06a75406b8e2a68969d72f`. The existing physical owner retains listening, camera and two-player hardware acceptance. Browser zones, native pose and measured depth remain distinct. No physical or audible receipts, local embedding matrix NOT_RUN. Overall 17/44, physical/DAW/first sound 0/12, independent UX 0/53, all 0 pp.