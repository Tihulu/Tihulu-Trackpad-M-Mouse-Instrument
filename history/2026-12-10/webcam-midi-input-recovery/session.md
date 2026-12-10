# Webcam Music MIDI input recovery

10 December 2026, Europe/Berlin. Public technical record for [draft #631](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/631). [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7579920970). The WORK-5H camera startup assignment and the existing physical rehearsal stay with their owners.

The six green [#573 product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660646) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660484) checks and [published receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7420158342) were rechecked. This run independently downloaded [artifact 15872713213](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660646/artifacts/15872713213): ZIP SHA-256 `9f69cfb2a828b20e4c17ac01e4e2878d4405b8343beb9506709fe528b2ac381f`, DMG `84c4994f0d31f2674a466b9712724b5d7264a24da7fd7bdf844821e0f5735926`, 10,337,066 bytes. The ZIP passed CRC; inner manifest, source checkout, run metadata, Git tree and image trailer matched. #573 is the verified fallback. #629 is a descendant; its two affected files matched the verified #598 packaging branch byte for byte. #631 stacks on #629 to retain its current instrument work.

| Revision | Observation |
|---|---|
| #629 `33741e00779f7290767c12852936c378bb28a33d` | The state-change handler stopped an input-only synth and released its voices, yet the message asked for another Stop. With camera and keyboard together the same message obscured the surviving camera voice. Both added assertions failed. |
| `22de8798605fe19d4a2374af60226280183e85c0` | Both assertions passed. Selecting another keyboard produced a new attack without acquiring the camera. Local browser suite 346/346. [First checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7579946788). |
| `f412acc1249aa5be70fda8536cbfe869976c6980` | A rejected port open also asked a player to use a locked picker during camera play. Both rejection cases failed on the parent. Shared recovery now offers the correct action in both modes. The guard on the current session and port ignores a retired rejection. Three rejection cases passed and local lifecycle suite passed 349/349. [Second checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7579972601). |

The source change concerns the embedded Web MIDI synth. It reuses stopMusic and detachMusicInput and retains the player's explicit choice of port. The published Hand Studio voice engine, native pose detection, depth and the browser camera mapper are unaffected. The fixture injects port loss and rejected promises. The first local full-suite run lacked gesture fixture modules; restoring the four exact-parent dependencies cleared the harness failure.

First-time player: the input-only status names the available replacement control. Working musician: losing a keyboard can leave the camera part playing. UI designer: the camera path explains when the input picker unlocks. [Editable status examples](states.html).

```mermaid
flowchart TD
    Loss[MIDI input lost] --> Mode{Current session}
    Mode -->|Keyboard only| Closed[Synth stopped]
    Closed --> Pick[Select input and play]
    Mode -->|Camera and keyboard| Playing[Camera stays active]
    Playing --> Stop[Stop before changing input]
    Mode -->|Retired callback| Ignore[Keep replacement session]
```

[Exact product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769339) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769269) · [plug-ins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48504769778). Physical camera/keyboard, phone HTTPS, real Logic audio, depth and latency remain with the standing Mac rehearsal assignment. Overall 17/44, physical/DAW/first sound 0/12, independent UX 0/53. Each delta 0 pp. Trusted embedding matrix NOT_RUN.
