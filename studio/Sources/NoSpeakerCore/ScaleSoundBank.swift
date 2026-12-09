import Foundation

/// Local sound recipes are independent of scale/makam tuning and MIDI programs.
/// The generated catalogue preserves stable IDs when names or groups change.
public struct ScaleSoundPatch: Equatable, Sendable, Identifiable {
    public enum Kind: String, Sendable { case harmonic, inharmonic, sample }
    public let id: String
    public let group: String
    public let englishName: String
    public let turkishName: String
    public let kind: Kind
    public let partials: [Double]
    public let ratios: [Double]
    public let adsr: [Double]
    public let cutoff: Double
    public let pair: Double
    public let noise: Double
    public let air: Double
    public let naturalDecay: Double
    public let brightnessDecay: Double
    public let gain: Double
    public let sampleBank: String?

    public func name(language: String) -> String { language == "tr" ? turkishName : englishName }
}

public struct ScaleSoundGroup: Equatable, Sendable, Identifiable {
    public let id: String
    public let englishName: String
    public let turkishName: String
    public func name(language: String) -> String { language == "tr" ? turkishName : englishName }
}

public struct ScaleSoundSampleReference: Equatable, Sendable {
    public let file: String
    /// Measured pitch of the recording, including its fractional semitone offset.
    public let midi: Double
}

public enum ScaleSoundBank {
    public static let defaultID = "grand-piano"
    public static func patch(id: String) -> ScaleSoundPatch? { patches.first { $0.id == id } }
    public static func references(for bank: String) -> [ScaleSoundSampleReference] { samples[bank] ?? [] }
}

/// Decoded away from the render callback. The renderer never opens a file or
/// substitutes a synthesized voice for a named recording.
public struct ScaleSoundSampleBuffer: Sendable {
    public let frames: [Float]
    public let sampleRate: Double
    public let midi: Double

    public init?(frames: [Float], sampleRate: Double, midi: Double) {
        guard !frames.isEmpty, frames.allSatisfy(\.isFinite), frames.contains(where: { $0 != 0 }),
              sampleRate.isFinite, (1_000...384_000).contains(sampleRate),
              midi.isFinite, (0...127).contains(midi) else { return nil }
        self.frames = frames
        self.sampleRate = sampleRate
        self.midi = midi
    }
}
