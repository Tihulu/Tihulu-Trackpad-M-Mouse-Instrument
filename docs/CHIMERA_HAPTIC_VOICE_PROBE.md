# CHIMERA haptic voice — H1 offline probe

Design / developer experiment. This is not a plug-in, installer, live audio route, or motor command. The source branch is isolated from Logic Tools #474, GUI #475 and CHIMERA #473. Base is the passing #472 revision 0f37c853c1937afabf3f5900b7c62ccef1e01aa0. No core or hardware driver changes.

## Prepare a vocal sample

Bounce an isolated CHIMERA voice in Logic to a short local WAV (speech, singing, or a single melody). Keep original audio for A/B. The offline engine accepts only 400–80000 samples at 16 kHz, mono, signed PCM normalized to [-1,1]. For longer clips, choose a representative excerpt; no hidden truncation or peak normalization. Prepare a separate 16-bit mono 16 kHz WAV with a trusted audio editor or, if already installed, ffmpeg:

    ffmpeg -n -i "/path/to/vocal.wav" -t 5 -ac 1 -ar 16000 -c:a pcm_s16le "/path/to/vocal-probe.wav"

From the exact checked-out draft root:

    python3 tools/test_chimera_haptic_probe.py
    python3 tools/chimera_haptic_probe.py "/path/to/vocal-probe.wav" > pcm.json
    swift build --package-path studio --product tihulu-mac-instrument-engine
    BIN="$(swift build --package-path studio --show-bin-path)/tihulu-mac-instrument-engine"
    python3 tools/chimera_haptic_probe.py "/path/to/vocal-probe.wav" --engine "$BIN" > frames.json

Choose fresh output paths; redirection overwrites existing files. No device activation or playback occurs. Do not select or substitute a native executable. Use only a trusted binary built from the intended revision. No network, microphone, system audio capture, model download or installation. A normal Logic bounce does not require the experimental Turkish AU; compare available local voices without replacing existing installs.

## Evidence and limits

The adapter validates file size, sample count, uncompressed format, channel count, rate, sample width and truncated data; it preserves signed amplitude. It rejects unexpected analyzer response contracts. Unit tests cover boundaries, rejection paths, normalization and a mocked engine response. The existing CLI smoke tests additionally run the real offline analyzer on synthetic silence and a 160 Hz tone and check repeatability. Synthetic fixtures are not a vocal synthesis, perceptual, or physical test.

HapticVoiceAnalyzer uses 25 ms windows, 10 ms hops, LPC/formant analysis, autocorrelation and a final 70–250 Hz F0 clamp. Its speech-oriented renderer chooses formant tones with bounded duration; it does not demonstrate accurate singing pitch, full polyphonic audio, or microtonal cents. Global normalization of the offline analysis can alter dynamics. Do not change safety policy to improve audibility. Current Studio file mode can be used for separately authorized physical A/B on the same short WAV.

## H2 diagnostics and bilingual rehearsal

H1 product and RAG workflows passed on 7da1570eafe5f7b802e86d0c5295d0e16f7ae741 (runs 46805474138 and 46805474231). H2 adds an optional read-only diagnostic flag; no DSP or motor changes. The #473 multilingual AU build and auval passed (62387400d71f157c6b28c05919490638690867f1, run 46803619229). Neither proves Turkish pronunciation or haptic audio on a real Mac.

    python3 tools/chimera_haptic_probe.py "/path/to/vocal-probe.wav" --engine "$BIN" --include-analysis > analysis.json

The existing event payload is unchanged; analysisFrames adds 10 ms window-start timestamps, normalized level, voiced flag and estimated fundamentalHz (null for unvoiced frames). These are **speech estimator values, not acoustic motor measurements**. Current 70–250 Hz F0 clamp, integer-lag search and formant-driven renderer limit singing-pitch interpretation. Do not equate MIDI cents, input waveform F0, reported estimator F0, scheduled formant frequencies or physical sound. Keep the existing safety bounds. Synthetic tests measure these diagnostics at 160 Hz, 220 Hz, one 53-EDO step above 220 Hz, and 440 Hz, plus silence. A large known 440 Hz error is an explicitly exposed limitation, not a feature acceptance test. Do not treat this baseline check as evidence that the underlying estimator has been improved.

### Local Mac acceptance matrix (NOT_RUN until observed)

Use isolated monophonic CHIMERA preview instances, one per language. Set language before playing. Keep normal audio and haptic comparisons separate. The following original phrases are test data, not UI labels.

| Case | Source | Test |
| --- | --- | --- |
| TR speech | "İki ışık, küçük kuş göğe uçar." | Check dotted/dotless i and Turkish consonants/vowels; capture short dry WAV |
| EN speech | "A small bird sings in the morning." | Check vowels, consonants and timing; capture short dry WAV |
| TR sing | "Küçük kuş" | One melodic line, separately sustained vowel samples |
| EN sing | "Little bird" | Same MIDI pitches, timing, velocity and voice settings |
| Tuned notes, both languages | A3 and A4, then A3 plus/minus one 53-EDO step (~22.64 cents) | Set verified +/-2 member bend before playing; hold each vowel separately; preserve master wheel neutral; compare reference pitch to dry audio using independent tuner |
| Stop / silence | Both | Release, stop, disconnect and verify no lingering haptic event |

Keep actual WAV recordings and local paths private; do not commit them. For each clip record exact AU and Instrument revisions, macOS, hardware, language, mode, sample rate, reference note/cents, dry-audio measurement (independent tuner), estimator median and voiced-frame count, physical listening result, independently recorded haptic pitch if measurable, and PASS/FAIL/HOLD/NOT_RUN with reason. For speech intelligibility use original word recognition by a listener (not algorithm-only). Compare existing Voice and Melody profiles in Studio only when explicitly armed by the user; no physical activation from this probe. A physical measurement needs its own mic/setup; do not capture system sound or change devices automatically. High-note or microtonal errors remain open even if the script exits successfully.

## Next steps

H2 physical and real-source acceptance stays HOLD until both languages and the tuned notes are actually rendered and heard. Use the resulting measurements to decide whether to add a separate singing-specific analyzer/renderer instead of changing the established speech path.

H3: only after offline evidence, design a source-specific, opt-in Logic audio tap / Haptic Send through the single native owner, bounded buffering and safe scheduling. No audio-thread allocation, file/network work, or driver calls. Stop, disconnect, input change and idle must clear owned events; no interference with trackpad note playing or other jam users. Haptic Only / Audio Only / Hybrid choices and multiple vocal sources must share one actuator safely. No promise of loudspeaker fidelity. Do not merge or publish before relevant gates.

Coordination: #172, #473 and #474; continue existing regression fixes independently.

## H3/H4 candidate: singing profile and opt-in Logic app capture

H2 exact head 40d2f5398f3253e202b2090f4b340f83eee23d3c passed product 46817045538 and RAG 46817045239. The shared-core log measured synthetic F0 at 160 -> 160, 220 -> 73.394, 222.896 -> 222.222, and 440 -> 146.789 Hz. The legacy speech algorithm is deliberately unchanged.

Singing Voice uses a separate 40 ms monophonic estimator with 10 ms hops, first credible normalized-difference minimum, fractional-period refinement and bounded measured harmonic partials. It retains explicit unvoiced consonant-like components and does not transpose voiced estimates below the hard actuator floor. Synthetic estimator error and scheduled target frequency are not physical acoustic accuracy. The native file mode has a 30-second limit; offline CLI keeps a five-second limit. Silence, cancellation, strict actuator admission and capture timeline remain bounded.

Developer comparison: prepare PCM using the H1 adapter without --engine, then run `tihulu-mac-instrument-engine voice sing pcm.json`. The existing speech command and output are unchanged. Studio Audio File offers Singing Voice; Speaker's file chooser now uses its displayed profile. In Trackpad Speaker choose Singing Voice and explicitly enable Logic Pro only; start capture after opening Logic and soloing one CHIMERA vocal. The new ScreenCaptureKit application filter fails closed if Logic is unavailable; it does not select an individual track or mute normal audio. Existing broad system capture is still a separate explicit choice. Normal USB MIDI directly to Logic or recorded MIDI can drive the AU; existing haptic-owner and MIDI-bridge exclusion rules remain unchanged. No new motor driver, permission bypass, microphone capture, device installation, automatic mute or automatic start. The user must verify app-only capture on their Mac (including window/display changes, non-Logic sound exclusion, stop and route changes). Apple's application filter API: https://developer.apple.com/documentation/screencapturekit/sccontentfilter/init(display:including:exceptingwindows:).

Acceptance remains HOLD for real TR/EN vocal articulation, pitch accuracy on real CHIMERA WAV, actual haptic audio, latency and motor load, simultaneous TIHULU MIDI input and haptic output, independent multi-voice/choir routing, per-track Haptic Send AU, and user-selectable Haptic Only routing. Do not equate this hybrid monitoring candidate with a finished native AU send. No safety-limit increase, stable merge, release or installation.

## H5: actual upstream bilingual synthesis fixture

The offline `voice analyze` and `voice sing` commands accept PCM JSON files up to 2 MiB. A five-second, 16 kHz clip contains 80,000 samples. Printing those samples as normalized JSON numbers can exceed the 256 KiB workspace-file limit. Both voice commands still check sample count, rate and PCM values. The rehearsal records the sample count and encoded byte size for each clip.

The separate CHIMERA bilingual offline haptic rehearsal workflow builds the exact upstream headless CLI at 9ce7771455630d616f29a4aa5cf1e152643ddb75. It renders two original Turkish/English speech phrases and two three-note songs, including A3, one 53-EDO step above A3, and A4. The songs use the language-specific frontends and identical timing; the CLI's engine is not an installed AU or a Logic-host test. Original 48 kHz dry WAVs, explicitly prepared 16 kHz WAVs, score JSON, offline haptic event plans and report are CI-only rehearsal artifacts. No user recordings, hardware activation or publication. Each of the four renders must produce bounded events. For each pinned song, the Singing Voice estimator must report at least 23 of 45 voiced hops per sustained note and a median within 15 cents of each score pitch. The first two notes must rise by one 53-EDO step (22.64 cents), within half a step. The legacy speech estimator remains in the report for comparison. These checks measure dry synthesized audio. Pronunciation, actual haptic audio and AU/Logic acceptance remain NOT_RUN. The existing speech estimator is preserved for comparison. No automatic artifact installation. See tools/chimera_haptic_vocal_rehearsal.py and .github/workflows/chimera-haptic-rehearsal.yml.
