import Foundation

/// Pitch-focused, monophonic vocal conversion. A separate experimental path
/// from the legacy speech analyzer. No hardware, MIDI, or audio-thread work.
public enum SingingHapticAnalyzer {
    public static let windowSeconds = 0.040
    public static let hopSeconds = 0.010
    public static let maximumSeconds = 30.0

    public struct Estimate: Sendable, Equatable {
        public let fundamentalHz: Double?
        public let confidence: Double
        public let rms: Double
        public let tones: [HapticTone]
    }

    public struct Slice: Sendable, Equatable {
        public let time: Double
        public let estimate: Estimate
        public let frame: HapticFrame?
    }

    public enum Failure: Error, LocalizedError {
        case invalidPCM, tooLong
        public var errorDescription: String? {
            switch self {
            case .invalidPCM: return "Expected finite normalized PCM and at least 40 ms of audio at 8–192 kHz."
            case .tooLong: return "Singing analysis is limited to 30 seconds; choose a shorter excerpt."
            }
        }
    }

    /// Fixed-size difference function (YIN-style), first credible minimum,
    /// then parabolic interpolation. Avoid the maximum-correlation tendency
    /// to select an integer multiple of the fundamental period.
    public static func estimate(_ samples: ArraySlice<Float>, sampleRate: Double) -> Estimate? {
        guard sampleRate.isFinite, (8_000...192_000).contains(sampleRate),
              samples.count == Int((sampleRate * windowSeconds).rounded()),
              samples.allSatisfy({ $0.isFinite && (-1...1).contains($0) }) else { return nil }
        let count = min(640, samples.count)
        let rate = sampleRate * Double(count) / Double(samples.count)
        let source = Array(samples)
        var signal = (0..<count).map { i -> Double in
            let a = i * source.count / count
            let b = (i + 1) * source.count / count
            return source[a..<b].reduce(0.0) { $0 + Double($1) } / Double(b - a)
        }
        let mean = signal.reduce(0, +) / Double(count)
        for i in signal.indices { signal[i] -= mean }
        let rms = sqrt(signal.reduce(0.0) { $0 + $1 * $1 } / Double(count))
        // Noise-like high-frequency components can represent consonant
        // attacks without pretending they have a fundamental pitch.
        let crossings = (1..<count).reduce(0) { sum, i in
            sum + ((signal[i] >= 0) != (signal[i - 1] >= 0) ? 1 : 0)
        }
        let crossingHz = Double(crossings) * rate / (2 * Double(count - 1))
        let unvoicedTones: [HapticTone] = rms >= 0.003 && crossingHz >= 1200
            ? [.init(frequencyHz: min(3900, max(1700, crossingHz)), amplitude: 1)] : []
        let unvoiced = Estimate(fundamentalHz: nil, confidence: 0, rms: rms, tones: unvoicedTones)
        guard rms >= 0.00015 else { return unvoiced }
        let low = max(2, Int(floor(rate / 1200)))
        let high = min(count / 2 - 2, Int(ceil(rate / 70)))
        guard low <= high else { return unvoiced }
        let span = count - high - 1
        var normalized = [Double](repeating: 1, count: high + 2)
        var running = 0.0
        for lag in 1...high + 1 {
            var difference = 0.0
            for i in 0..<span {
                let delta = signal[i] - signal[i + lag]
                difference += delta * delta
            }
            running += difference
            if running > 1e-12 { normalized[lag] = difference * Double(lag) / running }
        }
        guard let lag = (low...high).first(where: {
            normalized[$0] < 0.18 && normalized[$0] <= normalized[$0 - 1] && normalized[$0] <= normalized[$0 + 1]
        }) else { return unvoiced }
        let left = normalized[lag - 1], center = normalized[lag], right = normalized[lag + 1]
        let curvature = left - 2 * center + right
        let offset = curvature > 1e-12 ? min(0.5, max(-0.5, 0.5 * (left - right) / curvature)) : 0
        var period = Double(lag) + offset
        // For short periods, refine against a fractional-delay waveform
        // rather than fitting three integer-lag differences alone.
        if period < 40 {
            let radius = 6
            func error(at delay: Double) -> Double {
                let integer = Int(floor(delay))
                let fraction = delay - Double(integer)
                let offsets = (-radius + 1)...radius
                func sinc(_ x: Double) -> Double {
                    abs(x) < 1e-10 ? 1 : sin(Double.pi * x) / (Double.pi * x)
                }
                let weights = offsets.map { tap -> Double in
                    let x = Double(tap) - fraction
                    return abs(x) < Double(radius) ? sinc(x) * sinc(x / Double(radius)) : 0
                }
                let norm = weights.reduce(0, +)
                var sum = 0.0
                for i in radius..<(span - radius) {
                    var shifted = 0.0
                    for (j, tap) in offsets.enumerated() {
                        shifted += signal[i + integer + tap] * weights[j]
                    }
                    let delta = signal[i] - shifted / norm
                    sum += delta * delta
                }
                return sum
            }
            var a = max(Double(low) - 0.5, Double(lag) - 0.75)
            var b = min(Double(high) + 0.5, Double(lag) + 0.75)
            for _ in 0..<12 {
                let m1 = a + (b - a) / 3
                let m2 = b - (b - a) / 3
                if error(at: m1) < error(at: m2) { b = m2 } else { a = m1 }
            }
            period = (a + b) * 0.5
        }
        let hz = rate / period
        // Reject out-of-range estimates instead of clamping to another note.
        guard hz.isFinite, (69.5...1205).contains(hz) else { return unvoiced }
        // Measure the vocal waveform at harmonics of the estimated F0. Keep
        // the fundamental and two strongest other partials for a bounded
        // approximation of timbre, not a reconstruction of phonemes.
        let harmonicCount = min(12, Int(min(3951, rate * 0.48) / hz))
        let partials: [HapticTone] = (1...harmonicCount).map { harmonic in
            let frequency = hz * Double(harmonic)
            let phase = 2 * Double.pi * frequency / rate
            let cosine = cos(phase), sine = sin(phase)
            var re = 0.0, im = 0.0, c = 1.0, s = 0.0
            for value in signal {
                re += value * c; im += value * s
                let nextC = c * cosine - s * sine
                s = s * cosine + c * sine; c = nextC
            }
            return .init(frequencyHz: frequency, amplitude: hypot(re, im) / Double(count))
        }
        let strongest = partials.map(\.amplitude).max() ?? 0
        var tones = partials.dropFirst().filter { $0.amplitude >= strongest * 0.05 }
            .sorted { $0.amplitude == $1.amplitude ? $0.frequencyHz < $1.frequencyHz : $0.amplitude > $1.amplitude }
        tones = Array(tones.prefix(2))
        tones.insert(.init(frequencyHz: hz, amplitude: max(partials[0].amplitude, strongest * 0.15)), at: 0)
        return Estimate(fundamentalHz: hz, confidence: min(1, max(0, 1 - center)), rms: rms, tones: tones)
    }

    /// A fundamental and bounded partials preserve the pitch target, not
    /// necessarily acoustic fidelity or intelligible lyrics. Unvoiced attacks
    /// have no F0; below-motor-range notes are not silently transposed.
    public static func frame(_ estimate: Estimate, level: Double,
                             safety: HapticSafetyPolicy = .init()) -> HapticFrame? {
        guard level.isFinite, level > 0 else { return nil }
        if let hz = estimate.fundamentalHz,
           !(hz >= safety.minFrequencyHz && hz <= safety.maxFrequencyHz) { return nil }
        let tones = estimate.tones.filter {
            $0.frequencyHz >= safety.minFrequencyHz && $0.frequencyHz <= safety.maxFrequencyHz
        }
        let proposed = HapticFrame(tones: tones, durationMS: hopSeconds * 1000, level: min(1, level))
        if case .frame(let admitted) = HapticActuationAdmission.prepare(proposed, masterLevel: 1, safety: safety) { return admitted }
        return nil
    }

    /// Offline analysis shares the same estimator and admission as live mode.
    /// Fixed absolute gain preserves relative dynamics; no automatic transpose.
    public static func analyze(_ samples: [Float], sampleRate: Double,
                               safety: HapticSafetyPolicy = .init(),
                               cancellation: VoiceRenderCancellation = .init()) throws -> [Slice] {
        try cancellation.check()
        guard sampleRate.isFinite, (8_000...192_000).contains(sampleRate) else { throw Failure.invalidPCM }
        let window = Int((sampleRate * windowSeconds).rounded())
        let stride = Int((sampleRate * hopSeconds).rounded())
        guard samples.count <= Int(sampleRate * maximumSeconds) else { throw Failure.tooLong }
        guard samples.count >= window, samples.allSatisfy({ $0.isFinite && (-1...1).contains($0) }) else {
            throw Failure.invalidPCM
        }
        var result: [Slice] = []
        result.reserveCapacity((samples.count - window) / stride + 1)
        for start in Swift.stride(from: 0, through: samples.count - window, by: stride) {
            try cancellation.check()
            guard let estimate = estimate(samples[start..<start + window], sampleRate: sampleRate) else {
                throw Failure.invalidPCM
            }
            let level = estimate.rms >= 0.003 ? min(1, pow(estimate.rms / 0.20, 0.65)) : 0
            result.append(.init(time: Double(start) / sampleRate, estimate: estimate, frame: frame(estimate, level: level, safety: safety)))
        }
        try cancellation.check()
        return result
    }

    public static func events(_ slices: [Slice]) -> [ScheduledHapticEvent] {
        slices.compactMap { slice in
            slice.frame.map { ScheduledHapticEvent(time: slice.time, frame: $0) }
        }
    }
}
