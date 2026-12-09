# Turkish kanun recordings

Barış Bozkurt recorded *kanun_moderate_Chromatic* on a Turkish kanun and released it under CC0 1.0. These 18 single-note samples use the per-note edits distributed in joetessy/qanun, revision 781775a018735ba9e7f83f9d84d8ef326bcbc5f2. For this instrument the edits were converted to mono 32 kHz FLAC, the leading silence was trimmed, and the sounding pitch of each pluck was measured to tune its playback.

[Original recording](https://freesound.org/people/barisbozkurt/sounds/211133/) · [Source of the single-note edits](https://github.com/joetessy/qanun/tree/781775a018735ba9e7f83f9d84d8ef326bcbc5f2/public/samples/qanun) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## Pitch references

`sound-bank.json` is the shared source of the 18 fractional MIDI roots, using A4 = 440 Hz. Each root is the fundamental measured from 0.12–0.32 seconds of the shipped 32 kHz recording, with a Hann window, a 524,288-point zero-padded FFT, and quadratic interpolation of log power around the fundamental peak. The same source-time window is used for every note; playback tests compensate for both transposition and pitch bend when locating it.

Early (0.09–0.18 s), middle (0.20–0.42 s), and later (0.30–0.65 s, clipped to the recording length) windows are checked separately. Real courses beat and change balance as the pluck decays, so their strongest fundamental can drift away from the calibrated body. The recordings have not been retuned, looped, or replaced by synthesized tails. These short single-pluck recordings do not provide velocity layers or alternate takes.
