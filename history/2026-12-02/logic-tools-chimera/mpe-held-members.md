# CHIMERA held-member rehearsal · 2 December 2026

The owner asked for autonomous continuation. The isolated AU work continued from the native master-control draft at `7258f20ec1649a7287e3820d03310ee1ac39f3fe`. The open case concerned two differently tuned notes that share one MIDI key number. The adapter forwarded the note number on release and discarded its channel. The singer could end the phrase while another member was still held. [Earlier AU draft](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/482) · [Repair #502](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/502)

World ±2 Sing and Play now retain the press order of host channels and editor keys. Lifting the active key lets the last surviving press control the voice, including its bend and pressure. An editor key sharing the attack yields to every held host member on that pitch. The fallback keeps the current sung syllable. Stop and reset clear ownership. Each instance still produces one melodic voice.

## Rehearsal

The four-bar file supplies the same input for Turkish and English lyrics. Import it on one CHIMERA Preview instrument track, preserve the individual event channels, and start with vibrato down. The musician guide gives the expected changes by beat in both languages. [MIDI and bilingual setup](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/b6d6031fb36f69de4e268ab05a90c1b973830a6e/tihulu_logic_tools/instruments/voice/examples/held-members)

| Bar | Gesture | Expected result |
| --- | --- | --- |
| 1 | Members 2 and 3 play MIDI 60, then member 2 lifts first | The sustained pitch stays at −25 cents |
| 2 | Repeat the attacks, then lift member 3 first | The pitch returns to +25 cents |
| 3–4 | Insert MIDI 64 on member 4 between the two attacks of MIDI 60 | Releasing the last two attacks returns to 64 and then 60 at +25 cents, with no additional syllable |

## Verification

The 242-byte MIDI file is format 0 at 480 ticks per quarter note. An independent FluidSynth file player decoded all 20 channel events in order. All seven note-ons had a matching note-off. The last bends were neutral on all four channels. File SHA-256 `e42f67eeac409f81f8d312210c80a368b2f287a54ad30e8d612f043d0a56dc11`.

Six regression functions cover native host event decoding, two release orders in both modes, interleaved anchors, state cleanup, editor sharing, range changes and same-anchor pressure. The existing allocation regression also exercises the overlap. Pinned backend inputs match nine upstream blobs. [Exact revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/b6d6031fb36f69de4e268ab05a90c1b973830a6e) · [macOS CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904312667)

The final macOS job passed all six new cases. Its plugin and allocation step recorded 74 passing test executions. The full engine step recorded 325 passes and one previously ignored lower-lip geometry test. The editor reported 128 passes. The arm64 plug-in passed code signature checks and `auval -v aumu ThVo Tihu`. [Native job and logs](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904312667/job/143542172760)

The downloaded Actions archive matched its published SHA-256 `dc5021f8296971499410a48119762ad63c3d936a09ca41bb91c1735e61ef2d49` (3,586,797 bytes). All three internal checksums matched. The embedded checkout `63fe96c9796987a1931f1aed7da9abd8607d94df` has the same tree as the draft head. The component ZIP digest is `dee82472858e63d45406146597576df83c76e476e682117a1bbd84993950a72e`. Its identifier is `com.tihulu.chimera.preview.component`. [Apple Silicon AU artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904312667/artifacts/15617988267)

## Acceptance

Actual USB/trackpad control, Logic import and audible tuning with the new AU still require observation. The AU and the rehearsal file are available for this check with either language. No new product criterion was signed off. The last reconciled Instrument ledger accepted 17 of 44 (38.6%), leaving 27 (61.4%). [Instrument ledger](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7347647011)
