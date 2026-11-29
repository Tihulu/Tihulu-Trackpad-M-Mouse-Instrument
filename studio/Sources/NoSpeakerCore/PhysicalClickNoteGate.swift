/// Offline policy for pairing an unscoped primary-button edge with one
/// observed touch contact. This association cannot identify the click device.
/// The caller must supply complete evidence across monitored surfaces, use
/// one monotonic clock, and invalidate on monitor or registration loss.
public struct PhysicalClickNoteGate<Contact: Hashable & Sendable>: Sendable {
    public enum Evidence: Equatable, Sendable {
        case idle
        case single(Contact)
        case ambiguous
        case unavailable
    }

    // Match the existing physical input mailbox and surface attribution windows.
    private static var maximumEdgeAge: Double { 0.1 }
    private static var maximumObservationAge: Double { 0.35 }

    public private(set) var ownedContact: Contact?
    private var sessionStart: Double?
    private var observation: (evidence: Evidence, receipt: Double)?
    private var lastEdge: Double?
    private var buttonDown = false

    public init() {}

    public mutating func begin(now: Double) {
        end()
        sessionStart = now.isFinite && now >= 0 ? now : nil
    }

    public mutating func end() {
        sessionStart = nil
        observation = nil
        lastEdge = nil
        buttonDown = false
        ownedContact = nil
    }

    /// Missing, mixed or replaced contacts release ownership. Returning to
    /// a single contact while the button is held cannot start another note.
    public mutating func observe(_ evidence: Evidence, receipt: Double, now: Double) {
        guard let sessionStart else { return }
        guard receipt.isFinite, now.isFinite, receipt <= now else { end(); return }
        guard receipt >= sessionStart else { return }
        guard observation.map({ receipt > $0.receipt }) ?? true else { return }
        expire(now: now)
        observation = (evidence, receipt)
        if let ownedContact, evidence != .single(ownedContact) {
            self.ownedContact = nil
        }
    }

    /// Onsets require pre-edge evidence. A delayed but ordered up can still
    /// release; even a rejected down consumes the press until its matching up.
    public mutating func button(_ down: Bool, receipt: Double, now: Double) {
        guard let sessionStart else { return }
        guard receipt.isFinite, now.isFinite, receipt <= now else { end(); return }
        guard receipt >= sessionStart, lastEdge.map({ receipt > $0 }) ?? true else { return }
        lastEdge = receipt
        if !down {
            buttonDown = false
            ownedContact = nil
            return
        }
        expire(now: now)
        guard !buttonDown else { return }
        buttonDown = true
        guard now - receipt < Self.maximumEdgeAge,
              let observation, observation.receipt <= receipt,
              now - observation.receipt < Self.maximumObservationAge,
              case let .single(contact) = observation.evidence else { return }
        ownedContact = contact
    }

    /// Without fresh touch evidence, retire the held assignment even when
    /// a release callback has been lost. A later sample cannot reacquire it.
    public mutating func expire(now: Double) {
        guard let observation else { return }
        guard now.isFinite, now >= observation.receipt else { end(); return }
        if now - observation.receipt >= Self.maximumObservationAge {
            ownedContact = nil
        }
    }
}
