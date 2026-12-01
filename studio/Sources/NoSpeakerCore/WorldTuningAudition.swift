import Foundation

extension WorldTuningPreset {
    /// One degree or its closing octave at MIDI 60, A4 = 440 Hz.
    public func auditionWAV(step: Int) -> Data? {
        auditionWAV(step: step, rootMIDI: 60)
    }

    public func auditionWAV(step: Int, rootMIDI: Int) -> Data? {
        guard (0...cents.count).contains(step),
              let pitch = tuning(rootMIDI: rootMIDI)?.pitch(step: step) else { return nil }
        return Self.auditionPCM(frequencies: [pitch.frequency], noteFrames: 24_000, gapFrames: 0)
    }

    /// Always keep the first interval and the closing octave. Dense collections
    /// sample the remaining original degrees to bound the phrase at nine tones.
    public var scaleAuditionSteps: [Int] {
        let last = cents.count
        guard octavePeriodic, (2...MicrotonalKeyboardTuning.maximumDegrees).contains(last) else { return [] }
        if last <= 8 { return Array(0...last) }
        return [0] + (0...7).map { 1 + ($0 * (last - 1) + 3) / 7 }
    }

    /// A short, ascending local reference. An out-of-range octave rejects
    /// the entire phrase so the selected tonic is never silently transposed.
    public func scaleAuditionWAV(rootMIDI: Int) -> Data? {
        guard let tuning = tuning(rootMIDI: rootMIDI) else { return nil }
        var frequencies: [Double] = []
        for step in scaleAuditionSteps {
            guard let pitch = tuning.pitch(step: step) else { return nil }
            frequencies.append(pitch.frequency)
        }
        return Self.auditionPCM(frequencies: frequencies, noteFrames: 7_680, gapFrames: 960)
    }

    fileprivate static func auditionPCM(frequencies: [Double], noteFrames: Int, gapFrames: Int) -> Data? {
        guard !frequencies.isEmpty, !Task.isCancelled else { return nil }
        let rate = 48_000
        let fade = rate / 100
        let frames = frequencies.count * noteFrames + (frequencies.count - 1) * gapFrames
        let silence = Data(repeating: 0, count: gapFrames * 2)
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
        for (index, frequency) in frequencies.enumerated() {
            if index > 0 { wav.append(silence) }
            for frame in 0..<noteFrames {
                if frame.isMultiple(of: 1_024), Task.isCancelled { return nil }
                let envelope = Double(min(fade, frame, noteFrames - 1 - frame)) / Double(fade)
                let phase = 2 * Double.pi * frequency * Double(frame) / Double(rate)
                append(Int16((5000 * envelope * sin(phase)).rounded()))
            }
        }
        return wav
    }
}


extension PhysicalKeyboardScaleLock.WorldKeyTuning {
    /// Audition the same anchor and saved offset used for the keyboard MIDI bend.
    public func auditionWAV() -> Data? {
        let frequency = 440 * pow(2, (Double(anchor - 69) + cents / 100) / 12)
        return WorldTuningPreset.auditionPCM(frequencies: [frequency], noteFrames: 24_000, gapFrames: 0)
    }
}
