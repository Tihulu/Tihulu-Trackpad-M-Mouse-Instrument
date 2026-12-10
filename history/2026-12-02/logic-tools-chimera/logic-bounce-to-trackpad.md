# From a Logic vocal bounce to a Force Touch trial

[Draft #503 revision c3626ff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/c3626ff398536f76b42cb4fb2d7436d290b9cf03) follows 739d32d. Open START-HERE, choose the interface language and expand the Logic-to-trackpad instructions. Solo the CHIMERA track and bounce the phrase through its release tail to a PCM WAV. Follow the excerpt link, select the file and range, and download the cut. In Studio select Singing Voice for song or Voice for speech, then open the downloaded WAV.

At a 390 px viewport, both languages opened the matching excerpt tool in a separate tab and paused the looping reference track. Both browser tests used a packaged recording as a stand-in for a rendered Logic file. The cut matched the source PCM. Returning to the original tab preserved its in-progress Logic note and left the physical evidence count unchanged.

The cut tool also accepts WAVE_FORMAT_EXTENSIBLE integer PCM with 24 significant bits left-aligned in 32-bit words. Both language paths exported the test file as packed PCM24 with signed values -8388608, -1 and 8388607 intact. Tests check channel order, the final RIFF pad, and rejection of nonzero padding within the selected frames. The form checks the final PCM payload for digital silence. Tests for both languages exported a silent half-second, advanced to the next half and confirmed that one nonzero least-significant bit suppressed the silence message. The silent take stayed downloadable.

Local suite 151/151 (48 Python, 25 excerpt and 78 Chromium), previously 145/145. Completion 100%, remaining 0%, delta 0 percentage points. All 14 payload checksums verified. ZIP SHA-256 b9bdbb219ca79da972bb8f46a4a5641c1eb7482e3d9f7b004c86ce5b0ee9088f. The kit retains the parent Studio preview and AU binaries.

Physical dependency: perform the actual Logic bounce on a Mac. Pause other playback, open the cut with the matching Studio profile on a Force Touch trackpad, press Stop during playback and record what was heard and felt. Keep personal takes separate from the four H5 reference receipts. No new host, listening or physical observation arrived. Product ledger 17/44.
