import Foundation

extension WorldTuningPreset {
    /// One reference degree (or its closing octave) at MIDI 60, A4 = 440 Hz.
    /// Render a short mono PCM WAV for local playback without opening MIDI.
    public func auditionWAV(step: Int) -> Data? {
        auditionWAV(step: step, rootMIDI: 60)
    }

    /// Render at the World keyboard tonic, including the upper MIDI register.
    public func auditionWAV(step: Int, rootMIDI: Int) -> Data? {
        guard (0...cents.count).contains(step),
              let pitch = tuning(rootMIDI: rootMIDI)?.pitch(step: step) else { return nil }
        let rate = 48_000
        let frames = rate / 2
        let fade = rate / 100
        var wav = Data()
        wav.reserveCapacity(44 + frames * 2)
        func append<T: FixedWidthInteger>(_ number: T) {
            var value = number.littleEndian
            withUnsafeBytes(of: &value) { wav.append(contentsOf: $0) }
        }
        wav.append(contentsOf: "RIFF".utf8)
        append(UInt32(36 + frames * 2))
        wav.append(contentsOf: "WAVEfmt ".utf8)
        append(UInt32(16))
        append(UInt16(1)) // Linear PCM
        append(UInt16(1)) // Mono
        append(UInt32(rate))
        append(UInt32(rate * 2))
        append(UInt16(2))
        append(UInt16(16))
        wav.append(contentsOf: "data".utf8)
        append(UInt32(frames * 2))
        for frame in 0..<frames {
            let envelope = Double(min(fade, frame, frames - 1 - frame)) / Double(fade)
            let phase = 2 * Double.pi * pitch.frequency * Double(frame) / Double(rate)
            append(Int16((5000 * envelope * sin(phase)).rounded()))
        }
        return wav
    }
}
