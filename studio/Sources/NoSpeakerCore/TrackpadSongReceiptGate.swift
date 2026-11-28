import Foundation

/// Serial receipt fence for a single Ready Songs owner. Intent generation
/// and MIDI transport are separate. A failed or uncertain send permanently
/// retires this gate; the host must reconcile its scoped cleanup debt before
/// constructing another owner. No global panic or automatic retry.
public struct TrackpadSongReceiptGate: Sendable {
    public struct Command: Equatable, Sendable {
        public let owner: UUID
        public let serial: UInt64
        public let action: TrackpadSongStepSession.Action
    }

    public enum State: Equatable, Sendable {
        case idle, awaitingStart, sounding, awaitingRelease, retired, cleanupRequired
    }

    public let owner: UUID
    public private(set) var state: State = .idle
    public private(set) var pending: Command?
    public private(set) var possibleSoundingStep: Int?
    private var serial: UInt64 = 0
    private var releaseRequested = false
    private var retiring = false

    public init(owner: UUID = UUID()) { self.owner = owner }

    /// Submit only one start at a time. Release arriving while start is
    /// outstanding is latched and emitted only after its successful receipt.
    public mutating func submit(_ action: TrackpadSongStepSession.Action) -> Command? {
        switch action {
        case .start(let step):
            guard state == .idle, !retiring, (0..<4096).contains(step) else { return nil }
            possibleSoundingStep = step
            state = .awaitingStart
            return issue(action)
        case .release(let step):
            guard possibleSoundingStep == step else { return nil }
            if state == .awaitingStart { releaseRequested = true; return nil }
            guard state == .sounding else { return nil }
            state = .awaitingRelease
            return issue(action)
        }
    }

    /// Match the exact issued command; late/duplicate/foreign receipts are
    /// inert. False means the receiver state is uncertain, not necessarily off.
    public mutating func acknowledge(_ command: Command, succeeded: Bool) -> Command? {
        guard pending == command else { return nil }
        pending = nil
        guard succeeded else { state = .cleanupRequired; return nil }
        switch command.action {
        case .start(let step):
            state = .sounding
            if releaseRequested || retiring {
                releaseRequested = false
                return submit(.release(step: step))
            }
        case .release:
            possibleSoundingStep = nil
            releaseRequested = false
            state = retiring ? .retired : .idle
        }
        return nil
    }

    /// Graceful retirement waits for an outstanding receipt. A watchdog must
    /// call abandon() if that receipt cannot be obtained within its deadline.
    public mutating func retire() -> Command? {
        retiring = true
        if state == .idle { state = .retired; return nil }
        if let step = possibleSoundingStep { return submit(.release(step: step)) }
        return nil
    }

    /// Permission loss, receiver loss or expired receipt: no further ordinary
    /// commands. possibleSoundingStep is retained for host-owned cleanup.
    public mutating func abandon() {
        retiring = true
        pending = nil
        releaseRequested = false
        state = possibleSoundingStep == nil ? .retired : .cleanupRequired
    }

    private mutating func issue(_ action: TrackpadSongStepSession.Action) -> Command? {
        guard serial < UInt64.max else { abandon(); return nil }
        serial += 1
        let command = Command(owner: owner, serial: serial, action: action)
        pending = command
        return command
    }
}
