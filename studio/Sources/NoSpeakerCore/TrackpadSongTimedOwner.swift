/// Ready Songs-only receipt deadline adapter. Times are host monotonic
/// nanoseconds from one clock. No timers, threads, MIDI or global locks here.
public struct TrackpadSongTimedOwner: Sendable {
    private var coordinator: TrackpadSongCoordinator
    private let timeoutNS: UInt64
    private var lastNow: UInt64?
    public private(set) var receiptDeadline: UInt64?

    public var state: TrackpadSongReceiptGate.State { coordinator.state }
    public var nextStep: Int { coordinator.nextStep }
    public var pending: TrackpadSongReceiptGate.Command? { coordinator.pending }
    public var possibleSoundingStep: Int? { coordinator.possibleSoundingStep }

    public init?(stepCount: Int, loop: Bool = false, receiptTimeoutNS: UInt64) {
        guard receiptTimeoutNS > 0,
              let coordinator = TrackpadSongCoordinator(stepCount: stepCount, loop: loop) else { return nil }
        self.coordinator = coordinator
        self.timeoutNS = receiptTimeoutNS
    }

    /// Host must call even without input; an expired receipt is uncertain,
    /// never interpreted as successful release.
    public mutating func poll(now: UInt64) {
        _ = admit(now: now)
    }

    public mutating func observe(now: UInt64, sequence: UInt64, contacts: [Int], valid: Bool = true) -> TrackpadSongReceiptGate.Command? {
        guard admit(now: now) else { return nil }
        let command = coordinator.observe(sequence: sequence, contacts: contacts, valid: valid)
        return arm(command, now: now)
    }

    public mutating func acknowledge(now: UInt64, command: TrackpadSongReceiptGate.Command, succeeded: Bool) -> TrackpadSongReceiptGate.Command? {
        guard admit(now: now), coordinator.pending == command else { return nil }
        receiptDeadline = nil
        let next = coordinator.acknowledge(command, succeeded: succeeded)
        return arm(next, now: now)
    }

    public mutating func retire(now: UInt64) -> TrackpadSongReceiptGate.Command? {
        guard admit(now: now) else { return nil }
        let command = coordinator.retire()
        return arm(command, now: now)
    }

    public mutating func abandon() {
        receiptDeadline = nil
        coordinator.abandon()
    }

    private mutating func admit(now: UInt64) -> Bool {
        guard state != .retired, state != .cleanupRequired else { return false }
        guard lastNow.map({ now >= $0 }) ?? true,
              receiptDeadline.map({ now < $0 }) ?? true else {
            abandon()
            return false
        }
        lastNow = now
        return true
    }

    private mutating func arm(_ command: TrackpadSongReceiptGate.Command?, now: UInt64) -> TrackpadSongReceiptGate.Command? {
        guard let command else { return nil }
        let (deadline, overflow) = now.addingReportingOverflow(timeoutNS)
        guard !overflow else { abandon(); return nil }
        receiptDeadline = deadline
        return command
    }
}
