import Foundation

/// A bounded local voice. Construction and sample decoding happen before it is
/// handed to an audio callback; advancing a voice does not allocate or do I/O.
/// Frequency is already tuned, so a timbre never changes the scale mapping.
public struct ScaleSoundVoice: Sendable {
    public enum Failure: Error, Equatable { case invalidPitch, missingRecording }
    public private(set) var isActive = true
    public let soundID: String
    private let patch: ScaleSoundPatch
    private let sampleRate: Double
    private let frequency: Double
    private let peak: Double
    private let strength: Double
    private var oscillators: [Oscillator] = []
    private let recording: ScaleSoundSampleBuffer?
    private var samplePosition = 0.0, sampleStep = 1.0
    private var age = 0.0
    private var releasedAt: Double?
    private var releaseLevel = 0.0, releaseTime = 0.0
    private var bend = 0.0
    private var noiseState: UInt32 = 0x5ca1e123
    private var filter = Biquad(), noiseFilter = Biquad()
    private var untilFilterUpdate = 0
    private static let twoPi = 2 * Double.pi

    private struct Oscillator: Sendable {
        var sine = 0.0, cosine = 1.0
        var sineStep = 0.0, cosineStep = 1.0
        let ratio: Double
        let detune: Double
        let amplitude: Double
        var admitted = true
        mutating func next() -> Double {
            let value = admitted ? sine * amplitude : 0
            let nextSine = sine * cosineStep + cosine * sineStep
            cosine = cosine * cosineStep - sine * sineStep
            sine = nextSine
            return value
        }
    }

    private struct Biquad: Sendable {
        var b0 = 1.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0
        var z1 = 0.0, z2 = 0.0
        mutating func configure(hz: Double, rate: Double, bandpass: Bool = false) {
            let w = 2 * Double.pi * min(rate * 0.46, max(10, hz)) / rate
            let cosine = cos(w), alpha = sin(w) / (2 * (bandpass ? 0.8 : 0.6))
            let divisor = 1 + alpha
            if bandpass { b0 = alpha / divisor; b1 = 0; b2 = -b0 }
            else { b0 = (1 - cosine) / (2 * divisor); b1 = 2 * b0; b2 = b0 }
            a1 = -2 * cosine / divisor
            a2 = (1 - alpha) / divisor
        }
        mutating func next(_ x: Double) -> Double {
            let y = b0 * x + z1
            z1 = b1 * x - a1 * y + z2
            z2 = b2 * x - a2 * y
            return y
        }
    }

    public init(patch: ScaleSoundPatch, frequency: Double, sampleRate: Double,
                velocity: Double = 100.0 / 127, recording: ScaleSoundSampleBuffer? = nil) throws {
        guard frequency.isFinite, frequency > 0, frequency <= 40_000,
              sampleRate.isFinite, (1_000...384_000).contains(sampleRate), velocity.isFinite else {
            throw Failure.invalidPitch
        }
        if patch.kind == .sample && recording == nil { throw Failure.missingRecording }
        self.patch = patch
        self.soundID = patch.id
        self.frequency = frequency
        self.sampleRate = sampleRate
        self.recording = patch.kind == .sample ? recording : nil
        strength = min(1, max(0, velocity))
        peak = (patch.kind == .sample ? 0.82 : 0.29) * patch.gain * pow(strength, 0.72)
        noiseState ^= UInt32(min(Double(UInt32.max), frequency * 100))
        if patch.kind != .sample {
            let sum = max(0.00001, patch.partials.reduce(0) { $0 + abs($1) })
            for index in patch.partials.indices {
                let amount = patch.partials[index] / sum
                oscillators.append(Oscillator(ratio: patch.ratios[index], detune: patch.pair > 0 ? -patch.pair * 0.32 : 0,
                                              amplitude: amount * (patch.pair > 0 ? 0.68 : 1)))
                if patch.pair > 0 {
                    oscillators.append(Oscillator(ratio: patch.ratios[index], detune: patch.pair * 0.68,
                                                  amplitude: amount * 0.32))
                }
            }
        }
        setBend(semitones: 0)
        updateFilter()
    }

    /// Common pitch expression is layered over the voice's immutable tuned pitch.
    public mutating func setBend(semitones: Double) {
        guard semitones.isFinite else { return }
        bend = min(96, max(-96, semitones))
        for index in oscillators.indices {
            let hz = frequency * oscillators[index].ratio * pow(2, (bend + oscillators[index].detune / 100) / 12)
            oscillators[index].admitted = hz < sampleRate * 0.46
            let step = Self.twoPi * min(0.49, hz / sampleRate)
            oscillators[index].sineStep = sin(step)
            oscillators[index].cosineStep = cos(step)
        }
        if let recording {
            let recordedHz = 440 * pow(2, (recording.midi - 69) / 12)
            sampleStep = recording.sampleRate / sampleRate * frequency / recordedHz * pow(2, bend / 12)
        }
        untilFilterUpdate = 0
    }

    /// Releasing an already releasing voice cannot raise its envelope again.
    public mutating func release(immediate: Bool = false) {
        guard isActive, releasedAt == nil || immediate else { return }
        releaseLevel = envelope()
        releasedAt = age
        releaseTime = immediate ? 0.006 : patch.kind == .sample ? 0.19 : max(0.006, patch.adsr[3])
    }

    public mutating func silence() { isActive = false }

    public mutating func nextSample() -> Float {
        guard isActive else { return 0 }
        let level = envelope()
        if let releasedAt, age - releasedAt >= releaseTime {
            isActive = false
            return 0
        }
        if releasedAt == nil, patch.kind != .sample, patch.naturalDecay > 0,
           age > patch.adsr[0] + patch.adsr[1], level * peak < 0.000001 {
            isActive = false
            return 0
        }
        var signal = 0.0
        if let recording {
            let index = Int(samplePosition)
            guard index < recording.frames.count else { isActive = false; return 0 }
            let next = min(index + 1, recording.frames.count - 1), fraction = samplePosition - Double(index)
            signal = Double(recording.frames[index]) * (1 - fraction) + Double(recording.frames[next]) * fraction
            samplePosition += sampleStep
        } else {
            for index in oscillators.indices { signal += oscillators[index].next() }
            if patch.noise > 0 || patch.air > 0 {
                noiseState ^= noiseState << 13
                noiseState ^= noiseState >> 17
                noiseState ^= noiseState << 5
                let noise = Double(noiseState) / Double(UInt32.max) * 2 - 1
                signal += noiseFilter.next(noise) * (patch.air + patch.noise * exp(-age / 0.009))
            }
            if untilFilterUpdate <= 0 { updateFilter(); untilFilterUpdate = 64 }
            untilFilterUpdate -= 1
            signal = filter.next(signal)
        }
        age += 1 / sampleRate
        let output = signal * peak * level
        return output.isFinite ? Float(output) : 0
    }

    private func envelope() -> Double {
        if let releasedAt {
            return releaseLevel * pow(0.00001, min(1, max(0, (age - releasedAt) / max(0.0001, releaseTime))))
        }
        if patch.kind == .sample { return min(1, age / 0.004) }
        let attack = max(0.0001, patch.adsr[0]), decay = max(0.0001, patch.adsr[1])
        if age < attack { return age / attack }
        let elapsed = age - attack
        let sustained = pow(max(0.00001, patch.adsr[2]), min(1, elapsed / decay))
        return sustained * (patch.naturalDecay > 0 ? exp(-elapsed / patch.naturalDecay) : 1)
    }

    private mutating func updateFilter() {
        let hz = frequency * pow(2, bend / 12)
        let transient = patch.brightnessDecay > 0 ? 1 + 1.5 * exp(-age / patch.brightnessDecay) : 1
        // The shared recipes use their steady body cutoff; the initial pick,
        // hammer or mallet brightness falls independently from the pitch.
        filter.configure(hz: max(2 * hz, patch.cutoff * (0.55 + 0.45 * strength)) * transient, rate: sampleRate)
        noiseFilter.configure(hz: max(1000, hz * 4), rate: sampleRate, bandpass: true)
    }
}
