# H5 reference melody in Logic

On December 4, 2026, the Logic Tools continuation added two checkpoints to [draft #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/503). Both use the existing optional Apple Silicon AU rehearsal in START-HERE. The original source score and bilingual WAV evidence are recorded in [the H5 report](h5-bilingual-verification.md).

## Play the score

The [reference melody revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/a55be0146701072dafd236dbf86eee09cfa14400) packages a third region. The shared MIDI writer reproduces the previous master expression region byte for byte. The new two-bar file uses the lower MPE zone with member channel 2, neutral master pitch and a two-semitone member bend range. An independent event decoder read attacks at 0.30, 1.30 and 2.30 seconds at 120 BPM. The first and last use MIDI 57 and 69. The middle attack uses MIDI 57 with wheel value 9119, yielding +22.63184 cents against the score target of 1200/53 cents. The last note releases at 3.30 seconds. The second note's figure describes the MIDI request. Acoustic measurements from the earlier WAV renders are in the H5 report.

For a first-time user the bilingual guide places the AU setup before the three rehearsals. The score is in a closed disclosure so the listener can save an initial response first. On 390-pixel Chromium viewports, the Turkish and English guides downloaded the new MIDI, produced matching receipts and kept the target disclosure closed on import.

## Keep one note per sung language

A repeat trial in the first kit reproduced two identical suggested filenames for Turkish and English Sing takes. Switching the interface language retained the preceding observation. A musician comparing the two takes had to rename files and identify the language in free text.

The [language selection revision](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/99461d43d1b2c11d765010fede1dbaf4f8169683) adds an optional sung-language selector to the melody note. Mode and explicitly selected language identify each draft. A user can switch the page language at any time. A note downloaded from the first kit reopened with its language empty. Starting a new language trial preserved that original observation in its own draft. Synthetic Turkish and English trials on opposite-language interfaces exported distinct filenames. Both downloaded JSON files passed the CLI against the final Mac kit. Browser regressions covered restoring drafts and undoing imports.

| Local software batch | Python | JavaScript including Chromium | Total | Complete | Remaining | Change in pass percentage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous personal trial | 50 | 112 | 162/162 | 100% | 0% | — |
| Reference MIDI | 54 | 114 | 168/168 | 100% | 0% | 0 pp |
| Sung-language drafts | 56 | 116 | 172/172 | 100% | 0% | 0 pp |

Both production kits were built using the pinned [H5 vocals](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919), [Studio](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/artifacts/15592149595) and [AU](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904312667/artifacts/15617988267) archives. The browser suites ran through the extracted START-HERE. All 15 payload checksums matched in both kits. First kit SHA-256 `a0f0bbeb64cc44cdf29aae300f01655442d937924dd5d295be5aa262c290c357`. Final kit SHA-256 `0e1c54ecf3981a4a5cd7bfc2ad3d76b5ffab99faafecd45e5e2fb67e8c526417`. The two kits contain the same 131-byte reference MIDI, SHA-256 `de707dd96ee62150a455ac8133dcb6bbbc72436b9eb0e86677acc43ccdfca9f1`. GitHub listed no push or pull request workflow run for the second revision at verification.

## Next Mac rehearsal

1. Open START-HERE and listen to each song card. Save the words and first-to-second pitch direction you heard before opening its source text or the score.
2. Open **Play CHIMERA in Logic**. On a single CHIMERA Preview instrument track, set the project to 120 BPM, bypass MIDI FX, preserve event channels and import the H5 reference melody. With playback stopped select Sing, enable MPE, choose ±2 semitones and set vibrato to zero.
3. Enter the Turkish card's lyrics with Turkish selected in the AU, then play from the region start. Repeat with the English card and English lyrics setting. For each attempt select its sung language in the rehearsal note, enter the Logic version and describe what happened. Download both notes.
4. Bounce each solo vocal and its release tail to a separate WAV. Use the existing [personal excerpt workflow](personal-excerpt-trial.md). On a Force Touch Mac, pause other playback, choose Singing Voice in Studio, open the cut and press Stop during playback. Save the personal note with the exact excerpt used.

Product acceptance remains 17/44 (38.6% accepted, 61.4% remaining). Physical/DAW/first-sound acceptance remains 0/12. These two batches added software observations only. Live AU output, language intelligibility, felt vibration and physical Stop response await an actual trial.

## Preserve reference access when comparing the two songs

On December 4, 2026, the [listening-note revision on #503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/18633aff9dfbcabdc03fd3a1525de52a12e28ebb) addressed a reproducible ambiguity in the preceding package. In both languages, opening the score, closing it, requesting the reference MIDI and answering the pitch question produced the same receipt fields as answering without using either cue. The lyrics disclosure remained closed throughout.

The listening footer and downloaded JSON now distinguish opening the shared score from requesting its MIDI. These optional session-level fields cover both song cards and survive valid imports and undo. A request records no actual playback. A missing field in an earlier receipt gives no evidence that the listener was blind. Using either cue alone does not add an observation or enable the save button.

The focused browser regression went from 1/3 on the previous extracted kit to 3/3 on the updated kit. The combined local suite passed 177/177 (58 Python and 119 JavaScript including Chromium), following 172/172. Both batches completed 100%, with 0% remaining and a difference of 0 percentage points. START-HERE downloads for both languages passed the CLI against the full ZIP. Both also reopened and re-exported identically on the standalone page built with the H5 vocals alone. All test answers were synthetic. All 15 payload hashes matched. Full kit SHA-256: `8ae5c04c031b1af204c68810afb1a156ee5b93de448fd94651bacbffb2d2cf15`.

For the next Mac rehearsal, save the first listening answers before opening either reference cue. After the Logic and Force Touch trials described above, record the sound, felt vibration and Stop response actually observed. No new physical or human listening result arrived. Product ledger 17/44, with 27/44 remaining. Physical/DAW/first sound 0/12.

## Hear the first two syllables on their own

On December 4, 2026, [draft #503 revision bb9ddc8](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/bb9ddc8e8aab05a69bb88a919f3749ac30316217) added a shorter audition for the pitch question. The preceding kit repeated all three notes. On either song card choose **First two syllables only**, then **Play from start** and optionally **Loop recording**. The player pauses and returns to the beginning when switching lengths. The same player, loop preference and listening draft remain available. The score and lyrics stay closed until requested.

Both verified language recordings contain the same 2.30-second interval up to the scheduled third attack. The builder copies the first 110,400 mono PCM16 samples at 48 kHz from the matching H5 WAV without changing gain or pitch. Unrecognized recordings have no timed excerpt. One download keeps the complete song and the other saves the short clip. The haptic timeline still uses the full recording's time scale.

Chromium exercised both languages from the extracted Mac kit. The short player reached the end and looped within the two-syllable range. Switching back restored the complete duration. The full downloads matched the original H5 digests. Both short downloads passed a second trial through the personal excerpt tool, where preparing the entire cut yielded byte-identical WAVs. The personal note validator accepted synthetic Stop text against the matching cut in each language. Checksums of the WAV files were e7a1897daf57d270a149ce77a2b360ac15eefcaa2e4bfab1cad1e13347747e22 (Turkish) and d845d34f02686dbf0a3815a6e091b1fc10c5f9f4e048e7e8542193e6641e7c73 (English).

Combined software suite 181/181 (60 Python and 121 JavaScript including Chromium), following 177/177. Both reached 100%, 0% remaining, delta zero percentage points. All 15 package payload hashes matched. Mac kit SHA-256 bfb9c9ef85e29d1b477e3bd1b1a880475d1e7cf91c4268bd0f82eb4476537203.

Next physical action: listen before revealing the score, save the pitch response, then download the short WAV. With other playback paused, open the cut in Studio using Singing Voice on a Force Touch Mac. Try Stop during playback. Use the personal excerpt tool with that same WAV to record the actual sound, vibration or Stop response. The full reference card’s physical form remains bound to its original complete WAV. No new human listening, Logic host or physical result arrived. Product ledger 17/44 (38.6% accepted, 61.4% remaining), physical/DAW/first sound 0/12.

## Open a short trackpad trial from the song

On December 4, 2026, [draft #503 revision ba83009](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/ba8300980da57768d7857842d902607e1e6409a8) shortened the path from the opening interval to its own trial form. The preceding kit required downloading the short WAV, finding the personal excerpt tool, choosing the WAV again and preparing it. In the revised Mac kit, choose **First two syllables only** and **Open the trial note for this cut (new tab)** on either song. The new tab prepares that exact 2.30-second cut and opens an empty personal form. The originating card retains its listening draft and pauses playback. The full-song physical form continues to refer to the full WAV.

The package builder collects the verified prefixes while rendering the reference cards and embeds the same bytes in the offline personal excerpt tool. No file transfer or permission prompt between tabs is required. The source selection, range editing, WAV preparation and personal JSON validation use the existing excerpt workflow.

In Chromium, the English interface opened the Turkish cut and the Turkish interface opened the English cut. The downloaded filenames and WAV bytes matched the card downloads. Both players stayed paused. Each synthetic note passed CLI validation against its own cut, and a fresh tab restored its saved fields. The English cut rejected the Turkish receipt. Selecting another WAV cleared the previous observation. An unknown opening identifier retained the ordinary file picker.

Local software batch 185/185 (61 Python and 124 JavaScript including Chromium), following 181/181. Both completed 100%, 0% remaining, change zero percentage points. All 15 payload hashes verified in the final kit. ZIP SHA-256 `8399a40451848e877b5a2ee718dde766d9768914f1027da2216244250ebe405e`. No human listening or hardware result arrived. Product ledger 17/44, with 27/44 remaining. Physical/DAW/first sound 0/12.

On a Force Touch Mac, open the cut's trial from START-HERE and download its WAV. In Studio choose Singing Voice and open that WAV. Try Stop during playback and use the prepared form to save only the sound, felt vibration or Stop response observed. Repeat for the other song as needed.

## Compare the two-syllable WAV with the opening MIDI in Logic

On December 4, 2026, [draft #503 revision d449c61](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/d449c6150c0805a1d86e7ee6122927b516e7ecca) adds a short direct-MPE region for the two-syllable comparison. Both languages share the MIDI. The full melody remains byte-identical. At 120 BPM the short region sends the same attacks at ticks 288 and 1248, releases the second note at tick 2196 and centers member channel 2 at tick 2202. It ends at tick 2208 (2.300 s) before the third attack. Each dry cut contains 110,400 frames at 48 kHz. MIDI SHA-256 `beae43e76225f5cd7e66f6305f787911572fb895a7f9c52886272ddff0c4d044`.

From START-HERE save the initial pitch answer, then choose the short WAV on its song card and open **Compare the first two syllables in Logic**. Place the WAV on an audio track and the MIDI on a CHIMERA Preview instrument track, with both starts on the same bar line. Preserve the MIDI channels, bypass MIDI FX, enable Sing MPE with ±2 semitone range and set vibrato to zero. Enter the card's words with the correct sung language selected. From the same position, solo one track at a time. Save the actual Logic version and observation in the opening region's form. A synth release tail may extend beyond the final MIDI event.

Separate English and Turkish Chromium runs downloaded the exact opening MIDI and short WAVs, exported language-specific synthetic Sing observations, and validated the notes against the final kit. The previous kit rejected both opening notes because it has no such region. Requesting the MIDI marks the reference cue in listening notes; a download alone creates no listener or physical observation.

Combined software suite 190/190 (64 Python and 126 JavaScript including Chromium). Previous 185/185. Completion 100%, remaining 0%, change zero percentage points. All 16 payload hashes verified. ZIP SHA-256 `35508e58c6d482ce68574dad65d56981ec41d468fa7e341f6a94a1359057c5a3`. No new Logic playback, human listening or physical observation arrived. Product ledger 17/44, with 27/44 remaining, and physical/DAW/first sound 0/12. The next physical trial is the alternating Logic comparison followed by the prepared Singing Voice/Stop check on a Force Touch Mac.

## Take a matched WAV and MIDI pair into Logic

On December 4, 2026, [draft #503 revision 2330c05](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/2330c055bd39ab2551deaa694362c28086345857) replaced the two-download setup for this comparison with a ZIP per sung language. In the previous kit, the short WAV lived on the song card while the matching region was one of four MIDI downloads in the Logic guide. Both individual downloads remain available.

After the initial listen and pitch answer in START-HERE, choose **First two syllables only** and **Compare this cut in Logic**. The shortcut pauses playback, opens the setup instructions and focuses the package for the selected song. A second action downloads it. Navigating alone leaves the MIDI-request flag clear. Requesting the pair marks the same reference access as requesting the MIDI alone. Neither action populates a listening answer or physical result.

Both ZIPs contain exactly two files at their root. Turkish has tr-song-first-two.wav and English has en-song-first-two.wav; each includes the identical CHIMERA-Reference-Opening.mid. The builder reuses the pinned short audio and existing region. In Chromium, the English interface led to the Turkish ZIP from the Turkish card and vice versa. Keyboard navigation followed by Enter downloaded the expected package. The downloads preserved a synthetic setup draft and left the observed song language empty. Without a matching Logic pair the standalone page retained the short audio download and showed no Logic shortcut.

An independent unpacking check compared both WAVs to the first 110,400 mono PCM16 samples in their full H5 reference at 48 kHz. Both matched byte for byte. The MIDI matched the preceding kit's 124-byte short region. The previous kit was reproduced at its recorded SHA-256. Turkish ZIP SHA-256 `1da4db193105907cd965cd1ffbd2bb49777e52561d3e683ededf01fbd7a0a41c`. English ZIP SHA-256 `f2af1488fecbb19d277b8756e522d678e2b9214736b8b61170f2f711a32bee15`. Full kit SHA-256 `df85dbecdbcbcaf256c1eac2b64c5bb9b629c9bcae318027e0343004fc4410ca`; all 18 payloads verified.

Local suite 197/197 (66 Python, 131 JavaScript including Chromium), following 190/190. Both completed 100%, with 0% remaining and zero percentage-point change. Product acceptance 17/44 (38.6% accepted, 61.4% remaining). Physical/DAW/first sound 0/12. For the next Mac observation, extract the chosen pair, align its regions on audio and CHIMERA instrument tracks at 120 BPM with MPE set to ±2 semitones, and solo each track in turn. Use the same WAV in Studio with Singing Voice on Force Touch and try Stop. Record only the results observed.

## Compare the same range in Turkish and English

On December 10, 2026, [draft #503 revision 35f6489](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/35f6489252f311c3fb6efbac5d015684818c0584) added a direct comparison between the two H5 song cards. From START-HERE select the full song or the first two syllables, then choose **Hear this part in English** or **Hear this part in Turkish**. The previously playing card pauses, and the other song plays from the beginning of the same range. Keyboard focus follows the destination player. Each card retains its own loop preference and listening draft.

Packaged browser checks in both interface languages covered the two-syllable opening in one direction and the full recording in the other. In an independent four-switch keyboard rehearsal in each interface language, only the final 2.30-second Turkish reference played. The listening export remained disabled with no answers. The Source Text flag now remembers even two native summary activations in one synthetic browser task. The preceding kit omitted this short-lived disclosure on a partial listening export. A separate editor regression synchronized the personal excerpt checkbox with changes to the native media loop property. Neither check supplies a listener answer.

Local software suite 215/215 (66 Python, 149 JavaScript including Chromium), following 209/209. Both completed 100%, remaining 0%, change zero percentage points. The six added checks failed on the preceding implementation and passed on the candidate. All 18 package checksums passed. Full ZIP SHA-256 `0b99be6fee73d1b933c60a63a9de7578788121721554dabb0eedd6720f49819b`. Only the two rehearsal HTML pages and their checksum manifest differ inside the kit.

Next listening trial: listen to the opening in both languages before opening either source text, enter the words and perceived pitch direction on the respective cards, then export the listening notes. For the physical trial open the same downloaded WAV in Studio with Singing Voice on a Force Touch Mac and press Stop during playback. Record the actual output, profile and observed sound, vibration or Stop response. Product acceptance 17/44 (38.6%), remaining 27/44 (61.4%); physical/DAW/first sound 0/12. No new human listening, DAW or physical observation arrived.
