# CHIMERA listening rehearsal

A musician can now compare the Turkish and English speech and singing recordings, write down the words they heard, and reveal the source text afterwards. Both songs include the same small upward pitch step. One self-contained HTML page plays all four original WAVs through the normal speaker or headphone output and keeps the listener's notes on their device. The native trackpad and live Logic paths have their own acceptance checks. [Product instructions in Turkish and English](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/f86889d0a162116cd62b3df13323fdc74db41014/tihulu_logic_tools/instruments/voice/rehearsal/README.md) · [Draft #491](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/491)

## Reproduction and observations

The builder in `tihulu_logic_tools/instruments/voice/rehearsal/` reads the [H5 artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919) and its report. The generated page is 1,519,440 bytes. Its SHA-256 is `133858aa40de2f71a13b7268fb07453d66489a24794bcdf52e0154039d5af469`. The embedded four 48 kHz mono WAVs match their individual report checksums and the original artifact bytes. Six Python unit tests passed, including altered recordings, malformed input inventory and an unsupported audio format.

A headless Qt WebEngine browser parsed all four embedded WAVs and exercised playback, stopping a previously playing sample, language switching, transcript reveal, and downloading two test observations with their WAV identifiers and distinct source-text reveal states. The observed media durations were 2.831104 and 1.561042 seconds for the Turkish and English spoken phrases, and 3.700 seconds for both songs. With viewport widths set to 940, 375 and 320 CSS pixels, the cards used two columns on desktop and a single column on the two narrower screens, with no horizontal scrolling. These are browser and decoding results. Human hearing, pronunciation and physical vibration remain open.

All five changed paths in #491 were read back from `f86889d0a162116cd62b3df13323fdc74db41014` and matched the tested sources. Its base branch's product workflow triggers on Studio or installer paths, so the five Logic Tools changes scheduled no GitHub Actions run. The separate H5 engine revision passed its product, bilingual, and repository workflows. [Path filters](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/f86889d0a162116cd62b3df13323fdc74db41014/.github/workflows/nospeaker-studio.yml) · [H5 CI results](h5-bilingual-verification.md)

## Local and overall progress

| Scope | Completed | Complete | Remaining | Change from preceding comparable checkpoint |
|---|---:|---:|---:|---:|
| Conversation archive, bilingual synthesis, independent pitch measurement, final macOS record | 4/4 | 100% | 0/4 (0%) | +25 percentage points from 3/4 |
| Listening page, four verified source WAVs, listener-note and browser tests, draft and evidence delivery | 4/4 | 100% | 0/4 (0%) | +25 percentage points from 3/4 |
| Last audited overall product acceptance | 17/44 | 38.6% | 27/44 (61.4%) | 0 percentage points |

The next open observations are a listener's independent Turkish and English transcriptions and the sound and feel of the same fixtures through a physical Force Touch trackpad. Track-specific Logic routing and choir operation also remain open. The owner's ongoing Logic Tools implementation belongs under `tihulu_logic_tools/`; the conversation, decisions and evidence continue in this history directory. [Product acceptance ledger](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7337215671)

## Pitch direction rehearsal, 2 December 2026

[Draft #491 revision d410b750](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d410b7500721098c52c528817df8abd277a2d388) lets a listener compare the first two syllables of each verified song without the page stating the expected direction. The two speech clips retain their word-transcription flow.

Build the page using the existing instructions and H5 ZIP above. In either interface language, play a song, choose rose, stayed level, fell, or could not tell, then download the notes. Leave a choice empty to skip it. The optional JSON field `firstToSecondPitch` belongs to the individual WAV observation. Run this for both songs before comparing answers to the measured pitches. Only real listener responses belong in acceptance evidence.

The generated HTML SHA-256 was `5050e3329357e8d1edaf84dd0be473a3c43d8c16affe1421a04df41a55c2dd81`. Six builder tests passed. The five browser checks covered song-only controls and initial state, enabling export with a direction alone, preserving selection across language changes, separate hash-bound responses for both songs, and clearing all responses. The previous playback, text-note, transcript and three-width layout regression also passed with test autoplay enabled. All three source blobs on the draft matched the tested files.

Local pitch response checks 5/5, 100% complete, 0% remaining. The previous completed listening-page batch was 4/4 (100%), a difference of 0 percentage points in batch completion. No human observations arrived in this run. Overall acceptance stays 17/44, with 27/44 (61.4%) remaining. Next collect independent TR/EN transcriptions and pitch-direction observations for these WAVs. Physical Force Touch and track-specific Logic checks remain open.

## Following the haptic plan, 2 December 2026

[Product revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/a9a06fe64a0cae413e08a786b5a5ebb815e6c2a7) uses the four H5 event plans already generated by the shared engine. Build the page with the same H5 ZIP and command above. Play a recording or seek with its native audio controls. The cursor identifies the playback position on the plan. Each bar starts at the planned attack time, spans the planned pulse duration, and scales vertically with the planned level. The browser sends no haptic events. The generated page SHA-256 is `f1715840143529ec572045342a2244f63d7ddf8aaa5767cb19e7680d160a9e60`.

| Fixture | Pulses checked against source JSON |
|---|---:|
| Turkish speech | 191 |
| English speech | 117 |
| Turkish song | 282 |
| English song | 289 |

All 879 bars matched source time, duration and level to the displayed precision. Removing the Turkish singing plan or substituting the English one omitted only the affected timeline and retained all four audio controls. The browser reached 50% on seeking to 1.85 seconds of the Turkish song and advanced the cursor on playback. Existing playback, export and layout checks passed at desktop and mobile widths. Seven builder tests passed. Four changed product files read back with matching Git blob hashes.

Local timeline batch 6/6: four clip-to-plan comparisons, fallback behavior, and browser playback/seek. Complete 100%, remaining 0%, a change of 0 percentage points from the completed 5/5 pitch-response batch. The current formal product ledger remains 17/44, with 27/44 (61.4%) remaining. No new listener, trackpad or Logic observations arrived. For the next rehearsal, first capture the two language responses in the page, then use the corresponding H5 plan on a compatible physical output and record the WAV/plan identity, output device, and observed sound and feel separately. Track isolation still needs live Logic.

## Taking the same WAV into Studio, 2 December 2026

[Draft #491 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/905801ca761be38b0f451ac06ab3e3ecb60f404e) adds an original-WAV download on each listening card and bilingual instructions for a physical file rehearsal. The link reuses the embedded player source. Build with the verified H5 ZIP using the existing command above. The generated page SHA-256 is `cbaa31267120c9af732bbddafd328ce7bb29e0d7a3bba844ca95915023a2dd0b`.

Qt WebEngine opened the generated local HTML. Activating each card's download link with browser downloads enabled wrote tr-speech.wav (271830 bytes), en-speech.wav (149904 bytes), tr-song.wav and en-song.wav (355244 bytes each). All four files compared byte-for-byte equal to their original H5 ZIP members. Both language labels switched correctly. Existing media playback, seeking, notes export and responsive layout checks passed. Seven builder tests passed. The first display-server launch and a Playwright connection attempt failed in the runner. Offscreen WebEngine and direct page-level browser control completed the download test.

Local transfer checks 7/7 (four file comparisons, Turkish labels, English labels, playback/notes/layout regression). Complete 100%, remaining 0%, +0 percentage points versus the 6/6 timeline batch. Overall accepted 17/44 (38.6%), remaining 27/44 (61.4%), +0 percentage points. No listener or physical result was submitted. Listen before revealing the words, export observations, then compare that card's downloaded WAV in Studio Audio File on a compatible Mac. Record file, profile, output, heard sound, felt vibration and Stop behavior. Live Logic routing remains a separate rehearsal.

## Recording the same-file physical rehearsal, 2 December 2026

[Draft #491 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/28db162c8d01873beae373d62b70e8966d30b103) adds a bilingual physical rehearsal form to each of the four existing clip cards. Build with the original H5 ZIP using the command above. The resulting page SHA-256 is `1b0f51794adba8108287915270c6f981863d0cc404ce116491e6a3c23731153c`.

1. Play the dry clip, write what you hear before revealing its text and save the listening notes.
2. Download its WAV. On the test Mac open the same file in Studio Audio File, choose Voice for speech or Singing Voice for song, play the file on the selected trackpad and try Stop during playback.
3. On the same card open **Physical trackpad rehearsal note**. Enter the actual output device and Studio profile. Optionally enter the Studio build. Record what you heard, felt or observed after Stop. Leave untested fields empty. Download the per-clip JSON before closing the page. A report of silence or no felt response is a valid observation.

Offscreen Qt WebEngine exercised the generated local HTML with synthetic field values. Eight local checks passed: four clip-specific export checks (filename, WAV SHA-256 and source revisions), required-field and whitespace validation, bilingual controls, isolation from the dry listening export including transcript-reveal state, and the playback/export/responsive-layout regression. The test inspected the exported JSON Blob and filename. Seven builder tests passed. The two updated source blob hashes matched the tested files.

Local observation-form batch 8/8 (100% complete, 0% remaining), +0 percentage points versus the 7/7 WAV-transfer batch. The current product ledger remains 17/44 (38.6% complete, 27/44 or 61.4% remaining). No listener, physical trackpad or live Logic observations arrived. Next collect the two-language dry listening notes and the corresponding real-device reports. Live Logic routing remains independently open.
