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
