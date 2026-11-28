import Foundation

/// Portable touch-to-step intent only. A native owner must translate actions
/// to scoped output, confirm cleanup, and fence all sends against retirement.
public struct TrackpadSongStepSession: Sendable {
    public enum Action: Equatable, Sendable {
        case start(step: Int)
        case release(step: Int)
    }

    public let stepCount: Int
    public let loop: Bool
    public private(set) var nextStep = 0
    public private(set) var isClosed = false
    public private(set) var requiresNeutral = true
    private var held: (contact: Int, step: Int)?
    private var lastSequence: UInt64?

    public init?(stepCount: Int, loop: Bool = false) {
        guard (1...4096).contains(stepCount) else { return nil }
        self.stepCount = stepCount
        self.loop = loop
    }

    /// Sequence numbers belong to one monotonic acquisition stream. Stale
    /// samples cannot advance or release a current contact. A replacement
    /// stream needs a new session after explicit close and confirmed cleanup.
    public mutating func observe(sequence: UInt64, contacts: [Int], valid: Bool = true) -> [Action] {
        observe(sequence: sequence, contacts: contacts, valid: valid, allowStart: true)
    }

    /// Internal Ready Songs admission policy. The original public entry point
    /// remains unconditional and keeps its exact signature.
    mutating func observe(sequence: UInt64, contacts: [Int], valid: Bool, allowStart: Bool) -> [Action] {
        guard !isClosed, lastSequence.map({ sequence > $0 }) ?? true else { return [] }
        lastSequence = sequence
        guard valid, contacts.count <= 1, contacts.allSatisfy({ $0 >= 0 }) else {
            return interrupt()
        }
        guard let contact = contacts.first else {
            let actions = releaseHeld()
            requiresNeutral = false
            return actions
        }
        if let held {
            if held.contact == contact { return [] }
            // Contact substitution without observed lift is not a new edge.
            return interrupt()
        }
        guard !requiresNeutral else { return [] }
        // Busy transport consumes the contact edge, not the next song step.
        guard allowStart else { requiresNeutral = true; return [] }
        if nextStep == stepCount {
            guard loop else { return [] }
            nextStep = 0
        }
        let step = nextStep
        held = (contact, step)
        nextStep += 1
        requiresNeutral = true
        return [.start(step: step)]
    }

    /// Contact loss, permission loss or source retirement: release intent
    /// exactly once and require a fresh neutral sample before another start.
    public mutating func interrupt() -> [Action] {
        requiresNeutral = true
        return releaseHeld()
    }

    public mutating func close() -> [Action] {
        isClosed = true
        return interrupt()
    }

    private mutating func releaseHeld() -> [Action] {
        guard let step = held?.step else { return [] }
        held = nil
        return [.release(step: step)]
    }
}
