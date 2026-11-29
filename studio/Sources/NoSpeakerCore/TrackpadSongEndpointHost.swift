import Foundation

/// Single Ready Songs source. Serialized, synchronous, non-reentrant host.
/// Never accepts a borrowed endpoint; a lost identity remains quarantined.
public final class TrackpadSongEndpointHost {
    public typealias Endpoint = CustomSurfaceEndpointHost.Endpoint
    public typealias Creation = CustomSurfaceEndpointHost.Creation
    public struct Backend {
        let create: (String) -> Creation?
        let owns: (Endpoint) -> Bool
        let send: (Endpoint, SensorCommand) -> Bool
        let dispose: (Endpoint) -> Bool
        public init(create: @escaping (String) -> Creation?, owns: @escaping (Endpoint) -> Bool,
                    send: @escaping (Endpoint, SensorCommand) -> Bool, dispose: @escaping (Endpoint) -> Bool) {
            self.create = create; self.owns = owns; self.send = send; self.dispose = dispose
        }
    }
    public enum Phase: Equatable, Sendable {
        case idle, live, cleanupPending, disposalPending, identityLost
    }
    public struct Status: Equatable, Sendable {
        public let phase: Phase
        public let token: UUID?
        public let sourceName: String?
        public let nextStep: Int
        public let outstanding: Set<SensorDestination>
    }

    private let backend: Backend
    private let clock: () -> UInt64
    private var endpoint: Endpoint?
    private var transport: TrackpadSongMIDITransport?
    private var phase: Phase = .idle
    private var lastFrame: UInt64?
    private var lastSequence: UInt64?
    private var freshnessNS: UInt64 = 0

    public init(backend: Backend, clock: @escaping () -> UInt64) {
        self.backend = backend; self.clock = clock
    }
    public var status: Status {
        .init(phase: phase, token: transport?.endpointToken, sourceName: endpoint?.name,
              nextStep: transport?.nextStep ?? 0, outstanding: transport?.outstanding ?? [])
    }

    @discardableResult
    public func open(phrase: TrackpadSongMIDIPhrase, loop: Bool, receiptTimeoutNS: UInt64,
                     freshnessNS: UInt64) -> Status {
        guard phase == .idle, endpoint == nil, freshnessNS > 0 else { return status }
        let token = UUID()
        guard let candidate = TrackpadSongMIDITransport(phrase: phrase, endpointToken: token,
                    loop: loop, receiptTimeoutNS: receiptTimeoutNS),
              let creation = backend.create("TIHULU Ready Songs " + token.uuidString),
              creation.endpoint.handle != 0 else { return status }
        endpoint = creation.endpoint
        transport = candidate
        self.freshnessNS = freshnessNS
        lastFrame = nil
        lastSequence = nil
        guard creation.succeeded, creation.endpoint.uniqueID != 0,
              creation.endpoint.name == "TIHULU Ready Songs " + token.uuidString,
              backend.owns(creation.endpoint) else {
            quarantine()
            return status
        }
        phase = .live
        return status
    }

    /// observedAt must come from the same monotonic domain as clock.
    /// Stale frames retire rather than starting or sustaining an old note.
    @discardableResult
    public func frame(token: UUID, sequence: UInt64, observedAt: UInt64,
                      contacts: [Int], valid: Bool = true) -> Status {
        guard phase == .live, var active = transport, active.endpointToken == token,
              let endpoint else { return status }
        guard lastSequence.map({ sequence > $0 }) ?? true else { return status }
        guard fresh(observedAt), lastFrame.map({ observedAt >= $0 }) ?? true else {
            return stop(token: token)
        }
        lastSequence = sequence
        lastFrame = observedAt
        var lost = false
        active.observe(endpoint: token, sequence: sequence, contacts: contacts, valid: valid,
                       now: clock, send: { command in
            guard self.backend.owns(endpoint) else { lost = true; return false }
            guard command.value == 0 || self.fresh(observedAt) else { return false }
            return self.backend.send(endpoint, command)
        })
        transport = active
        if lost { quarantine() }
        else if active.state == .cleanupRequired || active.state == .retired { phase = .cleanupPending }
        return status
    }

    /// Called periodically by native host even without contact frames.
    /// No need to retire a neutral source solely for idle time.
    @discardableResult
    public func poll(token: UUID) -> Status {
        guard phase == .live, transport?.endpointToken == token,
              transport?.outstanding.isEmpty == false, let lastFrame, !fresh(lastFrame) else { return status }
        return stop(token: token)
    }

    /// Stop or explicit recovery of the original source only. Never uses
    /// all-notes-off, and retains failed/uncertain disposal records.
    @discardableResult
    public func stop(token: UUID) -> Status {
        guard phase != .idle, phase != .identityLost, var active = transport,
              active.endpointToken == token, let endpoint else { return status }
        guard backend.owns(endpoint) else { quarantine(); return status }
        var lost = false
        let send: (SensorCommand) -> Bool = { command in
            guard self.backend.owns(endpoint) else { lost = true; return false }
            return self.backend.send(endpoint, command)
        }
        if phase == .live {
            active.retire(endpoint: token, now: clock, send: send)
        } else if phase == .cleanupPending {
            _ = active.retryCleanup(endpoint: token, send: send)
        }
        transport = active
        if lost { quarantine(); return status }
        guard active.outstanding.isEmpty else { phase = .cleanupPending; return status }
        guard backend.owns(endpoint) else { quarantine(); return status }
        guard backend.dispose(endpoint) else { phase = .disposalPending; return status }
        self.endpoint = nil
        transport = nil
        phase = .idle
        lastFrame = nil
        lastSequence = nil
        return status
    }

    private func fresh(_ observedAt: UInt64) -> Bool {
        let now = clock()
        return now >= observedAt && now - observedAt <= freshnessNS
    }

    private func quarantine() {
        transport?.abandon()
        phase = .identityLost
    }
}
