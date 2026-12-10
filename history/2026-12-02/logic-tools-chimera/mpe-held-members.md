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


## Offline Logic kit and receiver comparison

The [December 2 Logic kit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/9a3b1f87701aecabb9c6f8a35b94209327b9d459) offers a bilingual four-bar rehearsal from START-HERE. The optional build argument `--chimera-au <artifact.zip>` takes the exact #502 Apple Silicon component archive. The Logic folder includes that component ZIP, its provenance, the original 242-byte MIDI fixture and a bilingual routing guide. The H5 Studio DMG remains the separate audio-file haptic preview. No component is automatically installed.

For the comparison, start an empty software instrument track with CHIMERA Preview in Sing or Play, MPE enabled and ±2 semitone range. Import the MIDI preserving the individual event channels, bypass World Live Scripter, then play. In bars one and two compare releasing the older and newer MIDI 60, respectively. For live keyboard use, stop the region and select only Tihulu World Keyboard MPE Out. In the native World route Tihulu owns delayed note-offs under sustain. The master wheel and CC1/CC11 require Native MPE + Helpers support on the Instrument side.

A deterministic host-event replay compared the fixture directly and after passing through the packaged #505 World Live Scripter (blob `d9b80fcf22ea10f46e73ed7518d8cb3fcd3377d2`). The direct stream carried seven attacks, seven releases and member bends of +1024 and −1024 on channels 2 and 3. The detune Scripter output had three attacks, three releases and zero nonneutral member bends. Separately, sending CC1, CC11 and CC64 on channel 1 generated 45 outgoing controller events and zero on channel 1. This explains why the detune receiver is bypassed for the native CHIMERA MPE rehearsal. No live Logic audio was measured.

Combined suite 39/39 (23 Python and 16 Node), previously 37/37. Qt WebEngine opened START-HERE, switched both languages, expanded the guide and resolved the two local download links. FluidSynth decoded all 20 channel events from the exact packaged MIDI: seven matched note lifetimes and all four channel bends centered at the end. All twelve kit payload hashes and six committed product blobs matched. Output ZIP SHA-256 `5a6e3ee71b376c29ffcef0afcb229400f6e7d2fc241c589d4953787ef2ffebf8`. GitHub listed no Actions run for the packaging commit at verification. A separate fresh check of the #501 standalone fallback verified its DMG digest and exact checkout tree; [pinned installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7355467191). This pack does not supersede standalone Preview selection for the 03:00 Berlin milestone.

Product acceptance remains 17/44, with 27/44 open. Physical Force Touch, audible Logic tuning, real keyboard pedal and helper responses, and device latency require separate trials.

## Master expression on a held tuning

The [optional AU rehearsal kit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/204a14b7898e12dd0e741eb4adc663390c921742) now includes a second four-bar region in the Turkish and English START-HERE page. On one isolated Logic software instrument track, enable CHIMERA MPE with TIHULU World ±2, bypass the track MIDI FX and preserve event channels. Set base Vibrato to zero and master CC7 to 127. Turn Hold breath off in Play mode.

1. Bar one holds MIDI 60 on channel 2 at +25 cents. The channel 1 wheel adds 50 cents on beat two and returns on beat three.
2. Bar two sends master CC1 from zero to 96 and back. Bar three sends master CC11 from 127 to 48 and back. The member tuning stays in place.
3. Bar four plays MIDI 60 on channel 3 at −25 cents. Listen through the release on beat three. The two member wheels recenter on beat four.

The local suite passed 26 Python and 16 JavaScript tests (42/42, previously 39/39). Qt WebEngine opened the extracted START-HERE, switched both languages, expanded the guide and resolved its local MIDI link. FluidSynth replayed the extracted track: all 21 channel events matched the expected order, ticks and values, including four paired attacks/releases, three centered wheels, CC1=0 and CC11=127 at exit. All 13 kit manifest entries verified. MIDI SHA-256 `0d11a2a35c79253b5b2e931e89454c007c821038d988eb3f4ac59e110d35b110`. Kit SHA-256 `1b8dbcbeee5a8de4b597ca279581a943aa0222270751dbaa28c6e53a40cd9d6b`.

Pending observation: play this region in Logic, then stop it and compare a physical keyboard wheel and helpers through the sole native MPE input. Check sustain release separately. Record the observed pitch, modulation, gain and final release per route. No new listening or hardware result arrived in this run. Acceptance remains 17/44 (27 open). The [03:00 standalone Preview staging record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7358861126) tracks the separate installer.

## First Logic AU setup and bilingual session text limits

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/edea8588ef64aa26d2baefb6be100ef1172453c0) adds first-use AU setup to the Turkish and English START-HERE guide and the extracted Logic README. The bundled component identifies its instrument as Tihulu CHIMERA Preview: Voice. The guide covers the user Components folder, retaining a previous Preview, selecting the instrument and checking its validation in Logic. A Mac installation was not observed.

The CLI now measures observation text in UTF-16 code units, as the browser form does. Before the fix a synthetic receipt containing 1,200 musical-note emoji passed CLI validation and failed page import. The normal kit builder ran with the pinned H5, Studio and #502 AU artifacts. In the packaged START-HERE DOM, both language guides were present and the existing import control accepted 2,000 units, rejected 2,001 and 2,400, and preserved the previously accepted form. The CLI agreed on all three. No synthetic data was entered into the acceptance ledger. The graphical Qt rerun could not start the X display. 27 Python and 16 JavaScript tests passed (43/43; preceding batch 42/42, both 100%). All 13 kit manifest entries matched. ZIP SHA-256 `b685d8557a713c54c17aaf594e5dab2daab295049fc80f6aff75b57ff5c70ceb`.

Next Mac rehearsal: open START-HERE, follow the first-use steps and verify that Voice loads on a software instrument track. For the physical bilingual trial, use the four H5 speech/song cards with Studio, record actual heard/felt/after-Stop observations per clip, export the session and resume it. No new physical or listening observations. Product acceptance remains 17/44 (27 open).

## Recover one physical clip without replacing another card

[Draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d26a00415097d18e397536264f8cf27f4243398d) now opens the note saved by each clip card in the same START-HERE file input used for combined sessions. An individual note replaces its card's physical fields, including clearing omitted optional fields. The other three cards keep their drafts. Loading a combined session restores its saved observations and clears the physical fields of omitted cards. Both formats use the existing bounded source, WAV and observation checks. Turkish and English labels explain what will be replaced before file selection.

The preceding page rejected a valid single-clip export. In headless Chromium 158, five of six focused interaction tests passed on the parent script and six of six passed on the extracted revised kit. The checks exercised actual download and file selection, another unfinished card, rejection of foreign revisions, wrong digests, nested values and unknown fields, and full-session replacement. An independent run exported one synthetic receipt per clip, reloaded all four in reverse order on a fresh page, and downloaded a combined session accepted by the CLI against the pinned H5 source. No synthetic observations were transferred to the ledger. Local suite 49/49 (27 Python, 16 excerpt tests, six Chromium tests); previous suite 43/43. All 13 kit payload hashes verified. Rebuilt optional kit SHA-256 `52bdd3e38e9d9a0297d7a4393d23f9bba5cd65c07b1b20ea2c83919f7a65763c`.

Mac trial: open START-HERE, load a packaged WAV into Studio, choose Voice for speech or Singing Voice for song, and record only the observed sound, vibration or Stop response on its card. Download that clip note and reopen it alongside another card's draft. Repeat for the other language and mode as observations become available. Verify the AU appears and sounds in Logic separately. Physical acceptance pending; product ledger 17/44.

## Resume dry listening notes and check individual physical exports

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/89893035d1f7971f833f9ba81d756fb060ce2fed). On the previous kit a saved English song answer could be downloaded but could not be restored. The previous CLI also rejected a genuine flat clip export even though it accepted a combined session containing the same synthetic observation. The Turkish and English page now restores dry listening answers for matching clips, preserves the other cards and physical drafts, and retains prior source-text exposure. The existing physical validator now accepts individual clip files and preserves their evidence type.

Built the full kit with the pinned vocal, Studio and AU inputs. From its extracted START-HERE, Chromium ran four listening-resume and six physical-form cases. The full local batch passed 55/55 (29 Python, 16 excerpt and 10 Chromium), following 49/49. All 13 manifest entries verified. The CLI accepted the four individual synthetic clip receipts and their combined receipt against the original H5 ZIP. ZIP SHA-256 `0187f97b8ed3e165fc7fe830b2c4efb2c461337a1e8050da98aa0a30bf42f152`. No human or physical observation added. Ledger 17/44.

Mac rehearsal: open START-HERE in the extracted kit. Listen to a Turkish or English take, write the words heard before opening the source text, download listening notes and reopen them on a fresh page. For physical comparison load that same WAV in Studio, choose Voice for speech or Singing Voice for song, play and stop, and record only the observed sound, vibration or Stop response. Repeat for the other language and mode. A separate Logic trial must establish whether the bundled AU loads and sounds on the host.
