# Keeping a physical trial note with a personal vocal excerpt

[Draft #503 revision cad7e0f](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/cad7e0fc298cc83a039d70afc9c25d21680eb921) follows c3626ff. Open START-HERE, select a language and prepare a personal vocal excerpt. Download its WAV. After using it in Studio, expand the trial note below the prepared excerpt, enter the actual output and profile, and describe at least one of sound, vibration or Stop response. Download the JSON before closing the page or changing source files. Returning to the same range in the open file restores its draft. An entirely new source starts with empty fields.

The note binds the entire exported WAV by SHA-256. The CLI accepts the excerpt WAV and personal JSON as its two arguments. It checks the PCM, digest, schema and populated observation fields. It accepts a renamed copy. A changed WAV sample or a truncated final frame failed verification. The personal format has its own evidence type and does not add entries to the four reference recordings.

Real-browser tests in both interface languages compared note hashes to downloaded WAV bytes, downloaded the notes twice and validated the actual download paths with the CLI. Setup and at least one observation were required. A new range did not inherit observations; revisiting the original range recovered them. A replacement file with the same name did not inherit any draft. Editing a note or changing the cut while a hash was pending prevented the obsolete download. Browser inputs were synthetic.

Local batch 157/157 (50 Python, 25 excerpt and 82 Chromium), previously 151/151. Both completed 100%, 0% remaining, delta 0 percentage points. All 14 payload checksums verified. ZIP SHA-256 e3a808359c2a67bcd89766891d2036257d3ab742fce46f535ed634fd15f974fe. Studio and AU payloads are from the preceding verified kit.

Next physical dependency: bounce a personal CHIMERA phrase in Logic, prepare its excerpt, pause other playback and open the downloaded WAV with Singing Voice on a Force Touch Mac. Record the observed output and Stop behavior and save the personal note alongside its WAV. Human listening, real Logic output and trackpad behavior await observations. Product ledger 17/44.

## Resume a previous personal trial

[Draft #503 revision 47fdffd](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/47fdffdf2c8ac14adef4e73255dd153ac9557b0e) adds bilingual reopening. From START-HERE open the excerpt tool, choose the saved excerpt WAV, keep start at zero and the maximum duration at 30 seconds, and prepare the cut. In the physical trial section open its saved JSON. Restoring previous fields undoes an import. A new edit or a range switch takes precedence over a delayed read.

In separate Chromium contexts, both language versions of the preceding cad7e0f package exported a half-second WAV and a personal note with synthetic Stop text. After closing each prior session, the current kit reopened its renamed WAV and JSON, recovered the Stop text, added a synthetic vibration observation and re-exported the note. Both new downloads passed the CLI against the original WAV. Further regression checks exercised identical filenames with different audio bytes, invalid schemas, oversized input and recovery of unfinished drafts.

Combined software suite 162/162 (50 Python, 25 excerpt and 87 Chromium). Previous 157/157. Both batches completed 100%, 0% remaining, delta zero percentage points. All 14 payload checksums verified. ZIP SHA-256 a4a0eec5f0182c2e3116d4f7c3b5ca97fbdb04ed0cf35be7ae33315b78bca807.

The next hardware trial is still a real CHIMERA phrase bounced in Logic, loaded into Studio with Singing Voice on a Force Touch Mac and stopped during playback. Save the WAV and the observed sound, vibration or Stop response together. Formal acceptance remains 17/44. The compatibility check added no human listening, live Logic or trackpad observation.

## Repeat a personal phrase and pause browser audio for the physical trial

On December 4, 2026, [draft #503 revision 547acc7](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/547acc74c900a56b82b9b2749133b9cd7cb563fd) added **Kesiti tekrarla / Repeat excerpt** to the personal WAV editor. Open START-HERE, choose Turkish or English, open the personal excerpt tool, choose a WAV, prepare the phrase and select repeat. Press Play on the prepared excerpt. The original source has its own transport. Each newly prepared cut starts paused with repeat off.

In the preceding 2330c05 kit, the source could continue playing during a WAV download and the preview could continue as the personal trial section opened. A reference card could also continue looping on return to a field in an already open physical or Logic trial form. The draft pauses the relevant browser players on these handoffs. Listening answers can still be entered during playback.

The six new Chromium regressions failed on the preceding kit and passed through START-HERE in the new kit. The 300 ms synthetic cut looped in both interface languages. Enabling repeat did not start playback. Downloaded PCM matched the source, both editor players paused on entry to the trial and the physical note stayed empty. Closing the note during an intentional replay allowed the audition to continue. Returning to the guide's physical and Logic fields paused the reference without changing the loop preference or the listener's draft.

Combined software suite 203/203 (66 Python, 137 JavaScript including Chromium), following 197/197. Completion 100%, remaining 0%, change zero percentage points. All 18 package payload hashes verified. Full kit SHA-256 `88da85581af519f94ef6c85ff2aa01f01e9ca1ad7c432450c4b0024bb86a4d40`. Compared with 2330c05, the two HTML pages and checksum manifest changed. No personal recording or conversation original is part of the kit.

For the next Mac rehearsal, use a real CHIMERA vocal WAV from Logic, prepare a short cut from START-HERE and audition it on repeat. Download the WAV. On a Force Touch Mac, select **Singing Voice** in Studio, open the downloaded file and press **Stop** while playing. Enter the actual output, profile and any observed sound, vibration or Stop response in the cut's physical trial note. Save the note alongside that WAV. Live Logic, human listening and physical behavior still await observations. The product ledger is 17/44 accepted (38.6%), 27/44 remaining (61.4%), and physical/DAW/first sound is 0/12.

## Compare a phrase with its source and mark an exact 30-second ending

[Draft #503 revision 7986502](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/7986502fee5da64808a0753be3441654f34b416d) follows 547acc7. Open START-HERE, select a language and prepare a personal vocal cut. Choose **Kaynağı kesitin başından çal / Play source from excerpt start** to hear how the phrase continues in the original recording. The editor pauses the preview and seeks the source to the prepared cut's first frame. In separate Turkish and English keyboard trials the source played past the selected end, keeping the repeat preference and the trial draft.

The preceding kit refused a 30-second end cue in a 44,100 Hz WAV when the 5 ms start rounded to frame 221 and EOF was frame 1,323,221. The editor now uses the WAV header and the export's frame rounding when marking EOF. In both language versions, the downloaded final 1,323,000 mono PCM16 samples matched the input slice byte for byte. Extending the input by one frame rejected the end cue and preserved the prior selection.

All four new packaged browser checks failed on 547acc7 and passed on this revision. Two additional sample-level checks covered rounded media duration and changing the start after marking EOF. Combined software suite 209/209 (66 Python, 143 JavaScript including Chromium), following 203/203. Both completed 100%, 0% remaining, change zero percentage points. All 18 package checksums passed. Kit SHA-256 `d95af28a3bdd18e49a58e5223e4e485079f6ea802b3be74b115a8135a00ea679`.

Next physical trial: use a real Logic CHIMERA vocal bounce, audition a cut and its source, download the cut, select Singing Voice in Studio on a Force Touch Mac, open the WAV and press Stop during playback. Save the actual output, profile and any observed sound, vibration or Stop response with the WAV. No new human listening, DAW or physical observation arrived. Ledger 17/44 accepted (38.6%), 27/44 remaining (61.4%), physical/DAW/first sound 0/12.
