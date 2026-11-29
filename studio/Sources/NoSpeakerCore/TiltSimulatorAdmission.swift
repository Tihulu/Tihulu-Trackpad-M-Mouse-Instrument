/// Explicit consent for an already running output. Preview never arms
/// a bridge. Cleanup is required only after a sample was attempted.
public struct TiltSimulatorAdmission: Equatable, Sendable {
    public enum ManualControlAction: Equatable, Sendable {
        case forward, suppressRelease, takeOver
    }

    public private(set) var armed = false
    private var attempted = false
    public var hasAttemptedOutput: Bool { armed && attempted }
    public init() {}
    @discardableResult public mutating func arm(ready: Bool) -> Bool {
        guard ready, !armed else { return false }
        armed = true; attempted = false
        return true
    }
    public mutating func sample(ready: Bool) -> Bool {
        guard armed, ready else { _ = stop(); return false }
        attempted = true
        return true
    }

    /// Fretless and Pitch Bend share a destination. A release from the old
    /// gesture can finish while the simulator is armed and awaiting input.
    public func manualControlAction(zone: TouchBarZone, simulatedZone: TouchBarZone?,
                                    releaseOnly: Bool) -> ManualControlAction {
        guard armed, let simulatedZone,
              zone == simulatedZone || (zone == .fretless && simulatedZone == .pitchBend) else {
            return .forward
        }
        if releaseOnly { return hasAttemptedOutput ? .suppressRelease : .forward }
        return .takeOver
    }

    /// Return whether the caller owns an attempted value to neutralize.
    @discardableResult public mutating func stop() -> Bool {
        let cleanup = hasAttemptedOutput
        armed = false; attempted = false
        return cleanup
    }
}
