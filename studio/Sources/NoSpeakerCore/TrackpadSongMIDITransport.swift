import Foundation

/// Synchronous transport adapter for a single, serialized Ready Songs host.
/// The host MUST own a dedicated endpoint (or externally proven exclusive
/// destination); its send closure must not enqueue deferred work. Local
/// delivery success is not a remote receiver acknowledgement.
public struct TrackpadSongMIDITransport: Sendable {
    public let phrase: TrackpadSongMIDIPhrase
    public let endpointToken: UUID
    private var owner: TrackpadSongTimedOwner
    private var ledger = MIDIClipNoteLedger()

    public var state: TrackpadSongReceiptGate.State { owner.state }
    public var nextStep: Int { owner.nextStep }
    public var outstanding: Set<SensorDestination> { ledger.outstanding }

    public init?(phrase: TrackpadSongMIDIPhrase, endpointToken: UUID, loop: Bool = false,
                 receiptTimeoutNS: UInt64) {
        guard let owner = TrackpadSongTimedOwner(stepCount: phrase.notes.count,
                    loop: loop, receiptTimeoutNS: receiptTimeoutNS) else { return nil }
        self.phrase = phrase
        self.endpointToken = endpointToken
        self.owner = owner
    }

    /// Token is a host-provided identity fence, not proof of CoreMIDI identity.
    /// The clock must be one monotonic source, sampled again after every send.
    public mutating func observe(endpoint: UUID, sequence: UInt64, contacts: [Int],
                                 valid: Bool = true, now: () -> UInt64,
                                 send: (SensorCommand) -> Bool) {
        guard endpoint == endpointToken else { owner.abandon(); return }
        let issued = owner.observe(now: now(), sequence: sequence, contacts: contacts, valid: valid)
        deliver(issued, now: now, send: send)
    }

    public mutating func retire(endpoint: UUID, now: () -> UInt64,
                                send: (SensorCommand) -> Bool) {
        guard endpoint == endpointToken else { owner.abandon(); return }
        let issued = owner.retire(now: now())
        deliver(issued, now: now, send: send)
    }

    public mutating func abandon() { owner.abandon() }

    /// Retry only attempted notes on the original identity. Even after a
    /// successful local cleanup the old owner remains terminal; a host must
    /// separately confirm endpoint disposal/receiver recovery before restart.
    @discardableResult
    public mutating func retryCleanup(endpoint: UUID, send: (SensorCommand) -> Bool) -> Bool {
        guard endpoint == endpointToken, state == .cleanupRequired || state == .retired else { return false }
        return ledger.releaseAll(send: send)
    }

    private mutating func deliver(_ initial: TrackpadSongReceiptGate.Command?,
                                  now: () -> UInt64, send: (SensorCommand) -> Bool) {
        var pending = initial
        while let command = pending {
            // Check time again before actual submission; a delayed onset
            // must not escape the receipt fence.
            owner.poll(now: now())
            guard owner.pending == command, let message = phrase.command(for: command.action) else {
                owner.abandon()
                return
            }
            let succeeded = ledger.deliver(message, send: send)
            pending = owner.acknowledge(now: now(), command: command, succeeded: succeeded)
        }
    }
}
