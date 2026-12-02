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
