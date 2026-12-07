import Foundation

/// One saved sixteen-step grid, edited by both the Pocket instrument and the full drum sequencer.
public struct DrumDraft: Codable, Sendable {
    public static let stepCount = 16
    public var active: Set<String> = ["kick:0", "kick:8", "snare:4", "snare:12",
                                      "closedHat:0", "closedHat:2", "closedHat:4", "closedHat:6",
                                      "closedHat:8", "closedHat:10", "closedHat:12", "closedHat:14"]
    public var loop = false
    public var groove: GrooveSettings?
    public var output: MusicalOutput?
    /// Older workspaces used the fixed drum velocity of 0.9.
    public var velocity: Double?
    public var hitVelocity: Double { velocity ?? 0.9 }

    public init() {}

    public var isValid: Bool {
        (0.01...1).contains(hitVelocity) && (groove?.isValid ?? true) &&
        active.isSubset(of: Self.validSteps)
    }

    private static let validSteps = Set(DrumVoice.allCases.flatMap { voice in
        (0..<stepCount).map { "\(voice.rawValue):\($0)" }
    })

    public var hits: [DrumStep] {
        DrumVoice.allCases.flatMap { voice in
            (0..<Self.stepCount).compactMap { step in
                active.contains("\(voice.rawValue):\(step)") ? DrumStep(index: step, voice: voice, velocity: hitVelocity) : nil
            }
        }
    }

    public func take(bpm: Double) throws -> FrozenSequencerPattern {
        guard isValid else { throw FrozenSequencerPattern.ValidationError.invalidGrid }
        return try FrozenSequencerPattern(drums: .init(bpm: bpm, length: Self.stepCount, hits: hits),
                                          loop: loop, groove: groove)
    }
}

/// Scopes a Pocket stop to the transport started there, even after switching editors.
public enum DrumPlaybackReceipt: Sendable {
    case rendered(UInt64)
    case midi(UUID)

    public func isCurrent(rendering: Bool, generation: UInt64, sequencing: Bool, token: UUID?) -> Bool {
        switch self {
        case .rendered(let expected): rendering && expected == generation
        case .midi(let expected): sequencing && expected == token
        }
    }
}
