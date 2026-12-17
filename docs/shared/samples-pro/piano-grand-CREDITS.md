# TIHULU Grand

These stereo recordings are adapted from [Salamander Grand Piano v3](https://archive.org/details/SalamanderGrandPianoV3) by **Alexander Holm**, a sampled Yamaha C5. The recordings and these edits are available under the [Creative Commons Attribution 3.0 Unported license](https://creativecommons.org/licenses/by/3.0/).

The source FLACs come from [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404), the SFZ edition by kinwie. TIHULU uses its own playback map. The recordings retain their Creative Commons license separately from the application code.

## Adaptation

TIHULU selected 29 recorded pitches in minor thirds from A0 through A7, each played at three intensities. The last three keys use the A7 recording. The changes include trimming silence before each hammer attack, filtering low-frequency rumble, level matching, fading the natural tails and converting the original 48 kHz / 24-bit stereo recordings to 44.1 kHz / 16-bit stereo FLAC with dither.

In `grand-N-L.flac`, N is the original MIDI key number and L is the layer. The recordings come from `Samples/<note>v<velocity>.flac` in the source repository. Middle C is `C4`, MIDI 60, and sharps use the `#` character.

| File suffix | Original layer | Example |
|---|---|---|
| 1 | v4 | grand-60-1.flac ← C4v4.flac |
| 2 | v9 | grand-60-2.flac ← C4v9.flac |
| 3 | v14 | grand-60-3.flac ← C4v14.flac |

The playback map uses each recording’s measured pitch so microtonal pitch offsets are applied relative to A4 = 440 Hz.
