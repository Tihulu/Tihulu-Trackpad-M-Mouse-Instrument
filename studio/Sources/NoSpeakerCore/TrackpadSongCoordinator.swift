import Foundation

/// Portable serial owner combining contact edges and transport receipts.
/// Native host must call it in acquisition order and enforce real deadlines.
public struct TrackpadSongCoordinator: Sendable {
    private var session: TrackpadSongStepSession
    private var gate: TrackpadSongReceiptGate

    public var nextStep: Int { session.nextStep }
    public var state: TrackpadSongReceiptGate.State { gate.state }
    public var pending: TrackpadSongReceiptGate.Command? { gate.pending }
    public var possibleSoundingStep: Int? { gate.possibleSoundingStep }

    public init?(stepCount: Int, loop: Bool = false) {
        guard let session = TrackpadSongStepSession(stepCount: stepCount, loop: loop) else { return nil }
        self.session = session
        self.gate = TrackpadSongReceiptGate()
    }

    public mutating func observe(sequence: UInt64, contacts: [Int], valid: Bool = true) -> TrackpadSongReceiptGate.Command? {
        guard gate.state != .retired, gate.state != .cleanupRequired else { return nil }
        let actions = session.observe(sequence: sequence, contacts: contacts, valid: valid, allowStart: gate.state == .idle)
        guard let action = actions.first else { return nil }
        return gate.submit(action)
    }

    public mutating func acknowledge(_ command: TrackpadSongReceiptGate.Command, succeeded: Bool) -> TrackpadSongReceiptGate.Command? {
        let next = gate.acknowledge(command, succeeded: succeeded)
        if gate.state == .cleanupRequired { _ = session.close() }
        return next
    }

    public mutating func retire() -> TrackpadSongReceiptGate.Command? {
        _ = session.close()
        return gate.retire()
    }

    public mutating func abandon() {
        _ = session.close()
        gate.abandon()
    }
}
