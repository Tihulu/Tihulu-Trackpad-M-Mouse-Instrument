# Offline Mac rehearsal kit for H5

The musician can open one bilingual rehearsal page, listen to a dry vocal, and use the same WAV in the matching Studio preview. The kit includes all four WAVs and the preview disk image. The page retains its clip-level physical observations and session export/resume. The guide instructs the musician to pause browser playback, select the profile in Studio before opening the WAV, then test Stop during playback.

## Reproduce

Use the [builder and instructions at the tested revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/1eabe20db7bd2758243641d0ec8f71c13b15ec06/tihulu_logic_tools/instruments/voice/rehearsal). The [H5 vocal archive](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919) and the [preview DMG archive](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/artifacts/15592149595) both use source revision `1ccc9f47274b57384eed5a0ebd63add310fd2445`. The latter is from attempt 2. The builder checks both pinned archive digests before writing its output. It reuses the established listening page and the native Audio File playback path.

```sh
python3 -m unittest discover -s tihulu_logic_tools/instruments/voice/rehearsal
python3 tihulu_logic_tools/instruments/voice/rehearsal/build_kit.py vocals.zip preview.zip CHIMERA-Haptic-Voice-Mac.zip
```

Extract the ZIP and open `START-HERE.html`. Use the included preview on a Force Touch Mac. In **Audio File → Conversion Profile**, choose **Voice** for `tr-speech.wav` or `en-speech.wav`, or **Singing Voice** for `tr-song.wav` or `en-song.wav`. Opening the file requests playback. Press **Stop** while playing and record any sound, vibration and release actually observed on that card. The bilingual page can export a session after a single tested take. Live Logic routing is a separate trial.

## Verification

- Local rehearsal suite 18/18. The previous suite passed 15/15. New coverage checks reproducibility, embedded/external WAV equivalence, manifest coverage, rejection of either altered input, preservation of a prior output on rejection, and refusal to replace an input.
- Two independent command-line builds were byte-identical. ZIP SHA-256 `68310596e76423d5f0b0cf78688d4e538ba93c146725c4c71f08e79a1684b21d`. All seven payloads passed the manifest check. Each external WAV matched its browser data, original CI member and H5 report digest. The DMG matched the original CI checksum `031ea85a1bcf97c772bcb5fb904a1014a91fe26b4639f50aca2f78d2a9e93f3d`. The original standalone page also rebuilt byte-for-byte unchanged.
- Qt WebEngine opened the extracted kit entry point and decoded TR/EN speech (2.831104 s and 1.561042 s) and both 3.700 s songs. Starting the second sample paused the first. Language switching, export, and the two-column desktop and single-column mobile layouts passed at 940, 375 and 320 px viewport settings. All 12 existing resume checks also passed against the packaged page. Exported test observations were synthetic. No human listening or motor output was measured.
- Seven remote product blobs match the locally tested files. The packaging commit had no Actions runs listed at verification. The existing H5 native CI and provenance apply to the bundled input DMG. The packaged app was not launched on a Mac in this run.

The formal product ledger remains 17/44 accepted (38.6%), leaving 27/44 (61.4%). The physical rehearsal still awaits a musician's observations. The live Logic and physical-device owners remain as coordinated in #172.


## Preparing a personal vocal for Studio

The [December 2 kit revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/56c83f562d5de05b6bc1bc71329f261df3f5d2e8) adds a local browser tool through START-HERE. A musician can choose the start and duration of an isolated PCM Logic bounce, audition the selection and download it for Studio's Voice or Singing Voice profile. The tool copies the original PCM sample frames, caps the selection at 30 seconds, and handles a selection that ends at EOF. The four reference receipts still identify only their exact H5 WAVs.

From the rehearsal directory, run `python3 -m unittest discover` and `node --test test_excerpt.cjs`. The previous 18 Python tests and all six new Node tests passed (24/24). Cases cover mono/stereo at 16, 24 and 32 bits, padding, a 30-second cut from a 31-second input, out-of-range start, truncated input and float WAV rejection. Qt WebEngine navigated from the actual extracted START-HERE link and submitted all four TR/EN source files through the file input. For each, the returned 125 ms WAV matched the exact PCM frames starting at 500 ms. All eight kit payload checksums and five remote product blobs matched. ZIP SHA-256 `c09d8975f76a95d831c6c4fe6cb19d3a92ee8d9f11eaaf1689c30a7ca8b82486`. GitHub listed no Actions run for this packaging revision at verification.

Next physical action: open a prepared vocal excerpt in Studio, choose the speech or singing profile before opening the file, and observe audible output, vibration and Stop on a Force Touch Mac. Use a matching original H5 vocal for a reference receipt. No new physical or Logic-host observation arrived. Acceptance remains 17/44, with 27/44 open.


## 32-bit floating-point vocal input

[Product draft revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/c0bfc39e1a83c025715df2e8767e2fe81be31609). From START-HERE, follow the personal vocal excerpt link and select a mono or stereo RIFF/WAVE with IEEE format tag 3 and 32-bit samples. Set a start and duration of up to 30 seconds. The browser reads the selected samples in bounded blocks, preserves gain, channel order and sample rate, and quantizes to PCM24. A non-finite value or a sample outside ±1 in the selection stops export. Only the chosen segment is converted. Changing the selection invalidates an in-progress result. Original integer PCM takes retain their existing copy path.

Run `python3 -m unittest discover` and `node --test test_excerpt.cjs` in the rehearsal directory. All 18 Python and 10 Node cases passed. Four new tests cover endpoint quantization and stereo ordering, odd-length mono cuts, validation and cross-block cancellation. In Qt WebEngine, the extracted kit entry opened the excerpt form. All four original H5 recordings were losslessly represented as float32 test inputs; each 125 ms download starting at 500 ms matched the expected PCM24 bytes. All eight kit manifest checks and three remote source blob checks passed. Package SHA-256 `7f4aff4aac610b95de9f45983ea4dea2f9439aebfd5925cef4e86e0a1978711d`. GitHub listed no Actions run for this revision at verification.

Physical Force Touch playback, Stop and live Logic remain open. No listener or hardware result was submitted. Ledger 17/44 accepted, 27/44 open.


## Cue a phrase by ear

[Product revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/6f16846c92ba2ffb4f50941b104ae3e4ed147014). From START-HERE open the personal vocal excerpt page and choose a WAV. Play or seek in the source player. Mark the beginning and end of the phrase, then prepare the selection using the existing excerpt renderer. The marks use millisecond precision. An invalid end leaves the current selection intact. Manual entry remains available if a browser cannot preview the original file. The two players pause each other and preparing an excerpt pauses the source.

All 18 Python and 13 Node tests passed with the documented commands. Qt WebEngine navigated from the actual kit entry point, loaded each of the four original TR/EN files, marked 0.500–0.625 s, and checked each exported WAV against the exact source samples. Switching between source and output paused the other player in both directions. All eight kit manifest checks and three remote source blob checks passed. Package SHA-256 `ab8164b47c8388249f24ac5ff81a136bfde161fe1d29daae8ee18d79010e38ae`. GitHub listed no Actions run for this revision at verification.

Physical Force Touch playback, Stop and live Logic remain open. No new listener or hardware result was submitted. Product ledger 17/44 accepted, 27/44 open.


## Refine a marked phrase and resume a full session

[Product draft](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d4e7b11d3b7e4d2039febd861667b3424d772cf3). Two independent reviews reproduced an endpoint moving when a musician refined the phrase start and valid session exports exceeding the previous import limit. The current kit keeps an explicitly marked end when re-cueing the start. Editing the duration manually restores duration-based selection. An invalid re-cue keeps the previous playable result. Preparing a personal excerpt opens a separate tab and pauses the reference audio so the original notes remain available.

The session validator and page builder now share the 160 KiB import limit. All four observation cards can round-trip even with long JSON-escaped notes. A new edit during file reading cancels the pending restore. An older file finishing after a newer import cannot alter the latest status or observations.

Run the rehearsal directory's Python discovery suite and Node excerpt suite. All 21 Python and 16 Node tests passed (37/37, previously 31/31). To reproduce the cue regression, mark 0.500–1.500 s of tr-song.wav, refine just the start to 0.750 s, then prepare. Qt WebEngine produced the exact 36,000 expected frames at 48 kHz; the prior behavior produced 48,000. The receipt controls re-imported and re-exported a 156,759-byte synthetic four-card session byte-for-byte, accepted 163,840 bytes and rejected 163,841 bytes with notes intact. Delayed file reads verified newer user edits and newer restores survive. The parent page kept its notes and paused reference playback when the excerpt link was activated. The embedded test browser cannot create a new window, so the linked tool was loaded and exercised separately. No desktop browser tab-opening or physical Mac result is claimed.

All eight kit manifest checks and nine committed product files matched. Package SHA-256 `6cd3c821a4b91819c61dd6af6c66c4e27d2e032b37c343816d09e35d8e4040b4`. GitHub listed no Actions run for this revision at verification. Physical Force Touch speech, song and Stop plus live Logic remain open. No listener or hardware results were submitted. Overall 17/44 accepted and 27/44 open.

## Switch between takes and export adjacent vocal cues

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d61b9dac498687e79faa54685765d54f98f7e954), based on 89893035. A quick switch between two native play buttons could leave both takes paused. The player now pauses the previously selected take when the next one starts. In headless Chromium the same three interaction tests improved from 1/3 to 3/3: rapid pointer switching and manual pause, two queued starts, and keyboard language selection, seeking and play/pause. The first combined run exposed a timeout in the test's Home-key check. The committed test checks forward seek while paused, then play and pause. The complete revised suite passed.

Two neighboring vocal excerpts could overlap or skip a frame because the old tool rounded start and duration independently. The cutter now rounds absolute cue boundaries, preserving millisecond inputs at half-frame ties and sub-millisecond inputs from direct callers. In the packaged START-HERE, the own-vocal link opened the cutter in both languages. Twelve downloaded stereo WAV cuts at 44.1 and 22.05 kHz were checked byte-for-byte against their source ranges. The parent matched 8/12 and the revision matched 12/12. Separate marker-driven checks with a 44.1 kHz Turkish song and English speech cut each source at 5, 10 and 15 ms. The two exports contained exactly 220 and 221 source frames. These are digital transport and sample observations.

29 Python tests, 17 excerpt tests and 13 Chromium tests passed (59/59; previous 55/55). The full H5 + Studio + AU kit passed all 13 manifest checks. Rebuilt ZIP SHA-256 `e376ec36f720d5ec90ff267f2c6ace411e7d57218c0019a6fb09c33a474a0fed`.

Physical rehearsal: switch between the Turkish and English speech or song cards in START-HERE, then pause the browser. In Studio select Voice for speech or Singing Voice for song before opening that card’s WAV. Press Stop during playback and log only what was heard, felt or continued after Stop. The optional Logic Preview AU load and sound check remains open. No human listening or hardware receipt was received; formal product ledger 17/44.

## Cut an extensible vocal WAV

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/2cdf7b2bf358a17a5d0432adb105ddce0a05de9b) accepts full-precision mono and stereo extensible WAV with the PCM or IEEE float subtype and an unspecified or standard mono/stereo speaker mask. The existing cutter retains the source integer samples or converts float32 to PCM24. A personal excerpt stays outside the four H5 reference receipts.

In the extracted Mac kit, open START-HERE, choose Turkish or English, then open the personal vocal excerpt link. Select a 44.1 kHz stereo extensible PCM16 file, prepare 0.300 s starting at 0.200 s, play the result and download it. In Chromium 149 both language paths played the source and prepared excerpt and exported exactly the 13,230 selected frames (52,920 source-identical bytes). The parent rejected preparation in both languages on the same input. Independent encoder fixtures covered FFmpeg mono and stereo PCM24 and libsndfile stereo float32.

29 Python, 20 excerpt and 13 Chromium tests passed (62/62, previous 59/59). To reproduce, run Python unittest discovery in the rehearsal directory, then run node --test *.cjs with CHIMERA_CHROMIUM pointing to Chromium. All 13 manifest entries of the H5 + Studio + AU kit matched. Kit SHA-256: 9c6dafb474ee345cc4d5afd546e21a39b134d15998229d0159c92a10ce824201.

For physical rehearsal open the four H5 WAVs in Studio, choosing Voice for speech and Singing Voice for song before opening the file. Compare hearing, felt vibration and Stop per take and export the completed cards from START-HERE. No human listening, trackpad or live Logic observations arrived. Product ledger remains 17/44.

## Prepare consecutive phrases in the selected rehearsal language

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/4a609245d20b9382ee231c4b2ea58f752d51d497). In START-HERE select Turkish or English, open the personal vocal excerpt link, and choose a WAV. Prepare and download the first phrase. Start next excerpt advances to the first unexported sample and clears the old end marker. The previous length remains available, or you can mark a new end. The final WAV stays downloadable at EOF. The guide language carries through the tab title, form labels, actions and validation messages. Opening the tool directly retains the bilingual view.

In the prior build, marking a start at the previous fixed end retained the first selection. On the new build the explicit next action produced two adjacent cuts without retyping the boundary. Chromium opened the real kit in each language and processed all four H5 speech/song WAVs. Mark 0.200–0.500 s, export, advance, mark 0.800 s, then export again. All eight PCM16 downloads matched the selected 14,400 frames each at 48 kHz. A separate 44.1 kHz regression covered half-frame boundaries. Standalone and unknown-language entry kept bilingual text. The guide now opens the matching title, controls and validation feedback in each language.

The package suite passed 67/67 (29 Python, 20 excerpt and 18 Chromium), previously 62/62. From the rehearsal directory run Python unittest discovery, then node --test *.cjs with CHIMERA_CHROMIUM set to the browser binary and CHIMERA_REHEARSAL_PAGE to the extracted START-HERE.html. All 13 kit manifest entries passed. Combined H5/Studio/Logic AU ZIP SHA-256: 1e1b4d69133889cf124a7c88314f6432fb10247cccdab8ef2937782fa7cb3dcf.

Physical rehearsal remains open. Use the original reference WAVs with Voice or Singing Voice in Studio, press Stop during each take, record the audible and tactile outcomes on the matching card, and export the completed physical session. No listening, actuator or live Logic observations arrived. Product ledger 17/44.

## Track physical observation coverage and pause the reference

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/ec62940b810795e588f8fcd0cd79b4316c0bae6c). Downloading a card’s WAV or opening its physical note now pauses all browser references. The prepared audio stays at its current position. Closing the note after restarting playback leaves it playing. The prior build continued playing during both tested handoffs.

START-HERE shows how many cards can be exported and how many of those include sound, vibration or after-Stop notes. The CLI validator adds recordedByField to its report. Receipt format is unchanged. An entered negative observation counts as a documented result. Empty fields remain open. With four synthetic heard-only records the UI showed 4/4 exportable, 4/4 sound, 0/4 vibration and 0/4 after Stop. Dropping required profile data removed that card from the counters; restoring the saved session restored its counts. In separate complete browser export → CLI validation → browser import checks using the original H5 artifact, both guide languages agreed on four exportable records with 4 sound, 1 vibration and 2 after-Stop fields. All observation text in these tests was synthetic.

Combined package suite passed 71/71 (30 Python, 20 excerpt and 21 Chromium), previously 67/67. New handoff tests went from 0/2 on parent to 2/2 on the revision. To reproduce, run python3 -m unittest discover and node --test *.cjs in the rehearsal directory with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html respectively. The 13 kit manifest entries matched. ZIP SHA-256: 59d40f52378d43208467af66c3cfd90aa1d39581c988512adca47929af84b479.

For physical rehearsal open START-HERE, select a reference WAV, set the Studio Audio File profile to Voice for speech or Singing Voice for song, then load the WAV. Press Stop during playback. Enter the actual output, profile and observed sound, vibration and after-Stop behavior on that clip’s card. Export the physical session when ready. No human listening, actuator or live Logic observations arrived. Product ledger remains 17/44.

## Undo a physical import during rehearsal

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/54f028c9644071bcbb1cd05d5b5f5395fc8e601b). A combined session can clear unfinished physical fields on cards outside its receipt. To recover, use Undo physical import in the same page. This restores the affected cards’ exact draft text and prior disclosure state. Listening fields stay independent. A new edit to a physical field retires Undo. A changed import replaces the undo step, while a rejected file or repeated identical import keeps it. Undo also cancels a later pending file read. This one-step in-memory history lasts for the open page.

In the extracted START-HERE choose TR or EN, fill one card with a synthetic physical observation and export the session. Enter a draft on a different card without completing that card. Open the saved session and undo the import. The parent cleared the draft without a recovery action in both languages (0/2). The revised package recovered it in both (2/2). Tests also checked counts, trailing spaces, unrelated listening edits, repeated imports and a late import racing with undo.

The CLI validator now uses the same boundary whitespace as the browser's trim operation. Both language paths exported a synthetic observation with U+0085 preserved. The parent CLI rejected both against the pinned H5 ZIP, the revision validated both. A noncanonical U+FEFF boundary is rejected consistently. Receipt format is unchanged.

Combined local suite passed 76/76 (31 Python, 20 excerpt and 25 Chromium), previously 71/71. From the rehearsal directory run python3 -m unittest discover and node --test *.cjs with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 2d75551df14037cfe47b4eb7887c32c34e30567834876d8ca7a2702ff813f07f.

Physical rehearsal remains open. Use the reference WAV in Studio’s Audio File panel, selecting Voice for speech or Singing Voice for song before opening it. Press Stop during a take and record actual sound, felt vibration and after-Stop behavior on its card. No new human listening, actuator or live Logic observations arrived. Product ledger remains 17/44.

## Identify successive vocal excerpts by their source times

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/396e3daa03f30584c97660dfc56e7ae032460e50). In START-HERE select Turkish or English, open the personal vocal excerpt tool and choose a WAV. Prepare 0.200–0.500 s, use Download WAV, advance with Start next excerpt and download the next 0.300 s. The first download uses the established short basename. A different interval of this source gets a suggested name such as tr-song-excerpt-0.500s-0.800s.wav. The visible name matches the link's suggested filename. The filename uses actual first and exclusive end frame times, including cuts shortened at EOF. Preparing a cut without activating its download does not reserve the short name; selecting a new input starts a new naming session.

Chromium performed the same two downloads for all four H5 speech/song WAVs with their corresponding Turkish/English guide entry. The parent suggested the same name twice for all four sources. The revision suggested distinct range names for all four. All eight PCM downloads matched the selected source samples. At 44.1 kHz a 220-frame final cut received the actual 0.995011s–1.000s interval; extending the requested duration beyond EOF retained its suggested name and bytes. A repeated interval, an unexported preparation and a source replacement were also exercised. The browser controls the final disk name if the destination already contains the suggested name.

Combined local suite passed 78/78 (31 Python, 20 excerpt and 27 Chromium), previously 76/76. From the rehearsal directory run python3 -m unittest discover and node --test *.cjs with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 7cdc1891e9bc03b4de32ca579f9474708f2a9f4ef3ffbf4dea9ef4faf4f18850.

Physical acceptance uses the original H5 cards. In Studio select Voice for speech or Singing Voice for song before opening the matching original WAV. Press Stop during playback and record actual sound, vibration and after-Stop behavior on its card. No new listening, actuator or live Logic observations were received. Product ledger remains 17/44.

## Record a Logic region rehearsal

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/30d43a5c5c60aedcd41cd210c6a413a49131f31b). In the optional Logic kit, START-HERE offers independent forms in the four-bar held-pitch and master-expression guides. Open the desired region, try it on an Apple Silicon Mac with Logic, then open Record this Logic rehearsal. Enter the Logic Pro version, your actual observation and optionally the output. An AU load failure or silence can be recorded. Download the region’s JSON before closing the page. It identifies the intended kit AU archive and MIDI by filename and SHA-256. These identify packaged assets; the browser cannot attest what was loaded into Logic. Downloading any of the three Logic assets or opening the rehearsal note pauses the browser reference.

The master-expression region now sends one master-channel CC7=127 before the first note. Use the Logic track fader for monitoring level. FluidSynth event callback replay decoded 22 channel events, the previous 21 plus this initial controller event. With starting CC7 values 0, 32 and 127, all four note attacks saw 127 in 3/3 cases, previously 1/3. MIDI file SHA-256 changed from 0d11a2a35c79253b5b2e931e89454c007c821038d988eb3f4ac59e110d35b110 to 1b5f6b8faa3c88aa7aeaccc592db596a6d596f8893b83dd01a436ce8a26d13ce. This measures MIDI state only.

Chromium tested both guide languages and both regions, exporting synthetic observations with the packaged MIDI and AU digests in all four cases. The previous page had no Logic note forms. All three asset links paused an active reference and downloaded byte-identical payloads. One initial browser test left the inner note disclosure closed; the corrected test opens it and the full suite passes. Combined 82/82 (32 Python, 20 excerpt and 30 Chromium), previously 78/78. Run python3 -m unittest discover and node --test *.cjs in the rehearsal directory with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html. All 13 manifest entries verified. Kit ZIP SHA-256: 24241d9101c0e2615c3a25df580e392deb04f95c7469489ab1742eb2f2e77bc3.

Next live trial: load CHIMERA Preview on a Logic software instrument track, select the TIHULU World ±2 MPE setting, import the expression file with original channels and play from the beginning. Record the observed AU load and the third held note’s expression dip and return, or describe the failure. Physical Force Touch speech/song and Stop observations still use their original H5 cards. No new human listening, actuator or live Logic observations arrived. Product ledger 17/44.

## Resume and validate a Logic region note

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/443c31337144d0dce8a4554d2bc6a13668d3cd1b). In START-HERE use Open Logic rehearsal note to reopen the matching held-pitch or master-expression form. Amend the observation and export it. Undo Logic note import restores the previous fields for the changed region. A new edit to that region retires its undo step.

Chromium exported four synthetic multiline notes from the previous package (30d43a5), one per guide language and region. That page had no Logic note import. All four prior downloads reopened and re-exported byte-identically on the revised page. Separate tests amended both regions in each language while preserving the other region’s unfinished draft. Invalid digests, foreign evidence, unknown fields, repeat imports, undo and a later edit during a delayed file read were exercised.

From the repository root run python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_logic_note.py KIT.zip NOTE.json to verify the note against the actual AU archive and MIDI bytes inside a Mac kit. All four previous-package notes passed against the revised kit. A mismatched component or MIDI fails. The summary contains the matched identities and hashes. A live user supplies the host and listening observation.

Local suite 90/90 (35 Python, 20 excerpt and 35 Chromium), previously 82/82. Reproduce in the rehearsal directory using python3 -m unittest discover and node --test *.cjs with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 04ceee83c5e108bf73affa9d25ca1d1f35adb48e086f86e2fbda4ea9b8ed7905.

Next live trial: load CHIMERA Preview on a Logic software instrument track, select TIHULU World ±2 MPE, play the expression region from the beginning with original MIDI channels and record what happens to the third held note. A prior load-failure note can be reopened for the trial. No new live Logic, listening, Force Touch or Stop observations arrived. Product ledger 17/44.

## Compare Sing and Play rehearsal notes

[Product draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/1813192b6fb3949bacfe23484ebb393f87a726c5). In START-HERE open the Logic rehearsal guide for the held-pitch or master-expression MIDI region. Record the CHIMERA mode actually tried. Choosing Sing or Play adds that value to the receipt and its suggested filename. Download the first trial before replaying the same region in the other mode. When the AU cannot load, leave the mode blank and describe what happened. Blank mode retains the previous receipt format and filename. Mode-qualified notes require the updated importer or validator.

On the previous guide there was no structured mode selection. Chromium exercised both interface languages, both MIDI regions and both modes in the rebuilt kit. All eight mode-qualified downloads had the expected names and values, and the CLI matched each to the actual packaged MIDI and AU. Four untagged receipts exported from the previous package were restored and exported byte-identically. Additional tests checked that an untagged import clears the prior mode, undo restores it and invalid mode values preserve existing drafts. These used synthetic reports.

Local suite 94/94 (37 Python, 20 excerpt and 37 Chromium), previously 90/90. Reproduce in the rehearsal directory using python3 -m unittest discover and node --test *.cjs with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 7b928072137e1551877daa62e32e43516b1d810155ca0f71c24f5976950dc746.

Next live trial: load CHIMERA Preview with TIHULU World ±2 MPE, play the same master-expression region from the beginning in Sing and Play, and record the third held note’s expression dip and return in each mode. No new live Logic, human listening or physical Force Touch observations arrived. Product ledger 17/44.

## Keep each mode’s observation with its trial

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/b6d667206fa378e56dc1faa1ed49092219f36dd1). In START-HERE open either Logic rehearsal form, select Sing or Play, and enter a host version and an observation. Switching to the other named mode now opens its own draft in that region. A new trial starts with an empty observation and keeps the setup fields. Returning to a mode restores the exact text entered there. The first explicit mode selection can label an initial untagged observation. Download each note to keep it after closing the page.

On the previous kit a musician could export one mode's observation under the other mode simply by changing the selector. Chromium reproduced the misattribution in both interface languages, both MIDI regions and both switching directions (8/8). On the revised kit all eight new-mode forms withheld export until a separate observation was entered, and each previously entered draft returned on switching back. The downloaded synthetic notes passed the kit validator. Additional regression cases cover a detour through unspecified mode and undoing a cross-mode import with an inactive sibling draft. Receipt fields and suggested filenames remain compatible with the previous kit.

Local suite 97/97 (37 Python, 20 excerpt and 40 Chromium), previously 94/94. Reproduce in the rehearsal directory using python3 -m unittest discover and node --test *.cjs with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser and the extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 11526cbd552baa1a2386e411ddba9222b8fdc10840b47f3860f29ad1f8583885.

Next live trial: load CHIMERA Preview with TIHULU World ±2 MPE, play the same master-expression region from the beginning in each mode, and record what happens to the third held note in its respective draft. No live Logic, listening, Force Touch or Stop observations arrived. Product ledger 17/44.

### Dry listening notes — restoring a rehearsal draft

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/b9e463ad5c3ea5c2a64f427a81f2f1163806be05). Open START-HERE.html in Turkish or English. Enter a draft on any speech or song card, then open a previous listening-notes file for the same recording. The new undo button restores the changed cards’ previous wording and pitch answers. It preserves edits on other cards and remembers that a source text has been seen. A new edit to a changed card retires that undo step. An invalid or identical import preserves the existing recovery step. Imported carriage returns are rejected before the browser can alter the note.

Chromium exercised both languages and all four recordings through the offline entry. The parent kit provided no recovery on any of the eight paths. In the revised kit all eight recovered the draft and preserved source disclosure. Downloaded synthetic notes, including pitch-only song responses, passed the offline check against the original H5 ZIP. From the rehearsal directory run `python3 validate_listening_notes.py /path/to/H5.zip chimera-listening-notes.json`. Its summary reports clip identities and field counts without printing the listener's words.

Local suite 104/104 (41 Python, 20 excerpt and 43 Chromium), previously 97/97. Reproduce in the rehearsal directory with `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to the browser executable and extracted START-HERE.html. All 13 kit manifest entries matched. ZIP SHA-256: 9ec0dbc6c16aeff20aed775cd24b00e09c7cdb4adf5c247401158e7ab93b08a5.

Next listening trial: listen to the Turkish and English songs before opening the source text. Record the words understood and the perceived pitch direction between the first two syllables, or choose “Could not tell”. Download the notes before closing the page. No new human listening, live Logic, physical Force Touch or Stop result arrived. Product ledger 17/44.

### Recognizing a previously revealed transcript

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/cfd91ad041ee9f7ee04926e3213fcfe24e42234b). In START-HERE both languages show a short reminder beside the answer when the recording’s source text has previously been opened. Closing the text, reopening a saved response, or undoing an imported answer preserves disclosure. In a 390-pixel Chromium viewport the reminder appeared on the correct card in all eight combinations of interface language and recording.

The previous kit silently substituted a replacement character for malformed UTF-8 in listening notes. Reproduced through all eight language and recording paths. The revised kit rejected the same damaged inputs and preserved both the imported answer and the undo step in all eight. Separate six-path synthetic rehearsal (TR/EN × listening, physical trackpad and Logic forms) checked export, reopening valid UTF-8 with a leading byte order mark, rejection of a damaged Turkish character and undo. The offline validators also accepted the valid files and rejected the damaged files.

Local suite 108/108 (42 Python, 20 excerpt and 46 Chromium), previously 104/104. In the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. All 13 package manifest entries matched. ZIP SHA-256: adc720ebed5d0782bb104257a0fda8713636c789502d51829d434fbbf631e4f4.

Next listening trial: play the Turkish and English songs before opening their words, record the words understood and the pitch change between the first two syllables (or select “Could not tell”), and download the responses. No new human listening, Force Touch, Stop or live Logic observations arrived. Product ledger 17/44.

### Replaying the opening syllables and cutting a complete mono PCM24 recording

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/f2137ebf45babc01e04346f2fe9885a9e284a941). Open START-HERE, choose either language, and use **Baştan çal / Play from start** to compare the opening syllables. Native play/pause still resumes at the previous position. The new action restarts the selected recording and pauses the other cards. Chromium at 390 px exercised four clips in both languages. In all eight trials playback was observed between 0.015 and 0.021 seconds, with the draft preserved and source words still closed. In the parent kit the native play control resumed both paused songs beyond 1.86 seconds in both languages.

The excerpt page now accepts a complete terminal data chunk without its RIFF alignment byte, as produced by Python wave for an odd number of mono PCM24 frames. Through each language’s START-HERE → own vocal WAV link, the parent could open the source in the native player but rejected preparation. Both revised paths exported all 44,101 frames byte-for-byte, with the correct zero pad and output lengths. Incomplete frames, truncated payloads and missing interior alignment are still rejected. Reproduce with a mono 24-bit 44.1 kHz file written by Python wave using 44,101 frames, leave start at zero and prepare the entire recording.

Local suite 113/113 (42 Python, 22 excerpt and 49 Chromium), previously 108/108. From the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. All 13 manifest entries verified. Kit SHA-256: 4b0a4542725b702fc8b3f77c0bc225dea78c2a071ebf752f9cf7b97e78b396d9.

Next listening trial: replay the Turkish and English songs from the beginning with the source text closed. Record understood words and the pitch change between the first two syllables, or choose “Could not tell”. Download the notes. No new human listening, Force Touch, Stop or live Logic observations arrived. Product ledger 17/44.

### Resuming a partially answered listening rehearsal

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/e6ea7314cbd7ec3dd224aa2a735a4a35178d1e54). In START-HERE the dry listening download lists the localized names and count of answered recordings before saving. An answer can be a transcription or a song pitch choice. The summary and download use the same observation list. Chromium checked all 16 subsets of four clips in both interface languages at 390 px. All 30 nonempty selections matched the clip IDs in their downloads. Both empty selections kept download disabled.

To reproduce the disclosure issue, reveal and close the words for one unanswered recording, answer another, download, reload, and open the saved notes. Then answer the first recording and export again. In the previous kit all eight combinations of interface language and originally unanswered recording lost the disclosure. The revised kit preserved it in all eight, kept the source words closed, and counted only the one answered card on the first export. Optional openedSources entries carry the clip identity and WAV digest. Structural validation rejects invalid/duplicate references before restoring any draft. Undo keeps previously seen words marked as seen. Prior receipts remain readable. Files with the new optional field require the revised reader.

Local suite 118/118 (43 Python, 22 excerpt and 53 Chromium), previously 113/113. From the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. Two builds from the pinned inputs yielded identical ZIP bytes. All 13 manifest entries verified. Kit SHA-256: 5e9d0aec993e3683464fcc56d76fbe02fd18605c1d40632ac83af3f267ace718.

Next listening trial: listen to the Turkish and English songs before opening the source words. Record what you understood and the pitch change between the opening syllables, or choose “Could not tell”. Check the two song titles appear in the listening download summary, then download the notes. All software observations above used synthetic answers. No new human listening, Force Touch, Stop or live Logic observations arrived. Product ledger 17/44.

### Completing a physical rehearsal note before session download

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/b372498b800a71f2449ea01d3051cd1ca1ae15f9). In START-HERE the footer identifies started physical notes still missing from the session download. Select the recording to open its physical form at the missing output, Studio profile, or observation. The same eligibility rule governs the prompts, record counts and export. A negative observation such as feeling no vibration is a completed observation. Blank cards produce no prompts.

The rebuilt kit was exercised at 390 px in both languages on all four recordings. Across 24 keyboard paths the repair control focused the expected field and paused the reference. Once the output, profile and an observation were filled the prompt disappeared and the correct recording was included in the exported session. Separate tests with a complete card and a partial card verified the selected records before and after repair.

Previously opening a downloaded clip or physical session left the browser WAV playing in all four combinations of interface language and note type. The revised kit paused it on all four accepted imports. A file with an embedded carriage return in its observation now fails validation before the form or playback changes. Multiline notes saved by the rehearsal page retain their original line feeds on import and export.

Local suite 124/124 (44 Python, 22 excerpt and 58 Chromium), previously 118/118. From the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. Two builds from the pinned inputs yielded identical ZIP bytes. All 13 manifest entries verified. Kit SHA-256: 8562596d76868eda01fd574a87af712cab8e311281da9f52128f027f4f7d07f7.

For the physical song trial, download the WAV from its song card, select Singing Voice in Studio’s Audio File panel and open the WAV. On the same card record the actual output, profile, and any sound, vibration or Stop response observed. Use the footer to locate incomplete fields and save the physical session. The earlier Turkish and English dry listening trial also remains open. All software observations above used synthetic inputs. No new human listening, Force Touch, Stop or live Logic observations arrived. Product ledger 17/44.

### Keeping a newer physical note while undoing an import

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/8c1cdba19f0962fc88623a5794c0956eaeffd550). In START-HERE, open a physical clip or session file, then revise one song’s physical observation. Undo restores the previous drafts of the other cards changed by that import. The card you just edited retains its current fields. The message shows how many cards can still be restored. An input during a pending file read still cancels that import.

In the parent kit, editing the second song removed the recovery step in every tested path. The revised kit restored the first song’s exact draft and preserved the newer sibling note in all eight combinations of interface language, song identity and clip/session import. The two-song sessions exported after undo passed the H5 validator and contained both expected answers. Additional browser regressions exercised restoring an omitted card cleared by a session, retiring the last remaining snapshot and cancelling a delayed read without losing unrelated recovery. All four regressions failed on the parent and passed on this revision.

Local suite 128/128 (44 Python, 22 excerpt and 62 Chromium), previously 124/124. From the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. Rebuilding the pinned inputs reproduced the same bytes. All 13 manifest entries verified. Kit SHA-256: af32def7683f7373349b0bdff864fa20fbde06d94e4a7061cf2f12851228b019.

The Force Touch trial remains open: download a song WAV from its card, select Singing Voice in Studio’s Audio File panel, open the WAV, then record the actual output, profile and any observed sound, vibration or Stop response on the same card. The bilingual dry listening trial also remains open. Browser tests used synthetic notes. No new human listening, physical trackpad or live Logic observations arrived. Product ledger 17/44.

### Keeping a revised transcription or pitch answer while restoring another song

[Draft #503 revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/8245a6258fa1e03e66fcd7a0ed58cf10ac2ac689). In START-HERE, open a listening file that changes both song cards, revise the transcription or pitch on one song and choose Undo listening note import. The other song recovers its pre-import text and pitch. The revised card keeps both current answers. The status shows how many cards can still be restored. Removing the last card from the recovery step hides the control. Previously opened source words remain marked as seen.

At 390 px, both interface languages, both target songs and both edit types gave eight trials. The parent kit lost recovery on all eight. The revised kit restored the other song's exact multiline draft and pitch in all eight. Separate four-card trials edited a speech answer and a song pitch in one language, restored the other language's answers and checked the downloaded notes with the H5 validator. The three new regressions failed on the parent and passed on the revised package, including the pitch-only case. These used synthetic answers.

Local suite 131/131 (44 Python, 22 excerpt and 65 Chromium), previously 128/128. From the rehearsal directory run `python3 -m unittest discover` and `node --test *.cjs` with CHIMERA_CHROMIUM and CHIMERA_REHEARSAL_PAGE pointing to Chromium and the extracted START-HERE.html. Two builds from the pinned inputs yielded identical ZIP bytes. All 13 manifest entries verified. Kit SHA-256: 9e70b482b527a83192dd33e4b3dd56a09c53181fc7a9530565ae4183b5b2fb7b.

Next listening trial: listen to the Turkish and English songs before opening the source words. Record what you understood and the pitch change between the opening syllables, or choose “Could not tell”. Download the notes. The separate physical song trial still requires Studio with a Force Touch trackpad. No new human listening, physical trackpad or live Logic observations arrived. Product ledger 17/44.
