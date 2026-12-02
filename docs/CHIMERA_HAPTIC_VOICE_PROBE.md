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

## Next steps

H2: compare actual Turkish/English vocal WAV and tuned melody (including notes above 250 Hz) with offline analyzer metrics and a physical listening rehearsal. Record exact CHIMERA, Instrument, macOS and hardware versions; test normal audio versus existing haptic Voice/Melody profiles, intelligibility, pitch, silence, cancellation. Separate data / audible / physical evidence.

H3: only after offline evidence, design a source-specific, opt-in Logic audio tap / Haptic Send through the single native owner, bounded buffering and safe scheduling. No audio-thread allocation, file/network work, or driver calls. Stop, disconnect, input change and idle must clear owned events; no interference with trackpad note playing or other jam users. Haptic Only / Audio Only / Hybrid choices and multiple vocal sources must share one actuator safely. No promise of loudspeaker fidelity. Do not merge or publish before relevant gates.

Coordination: #172, #473 and #474; continue existing regression fixes independently.
