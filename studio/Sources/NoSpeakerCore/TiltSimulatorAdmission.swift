/// Explicit consent for an already running output. Preview never arms
/// a bridge. Cleanup is required only after a sample was attempted.
public struct TiltSimulatorAdmission: Equatable, Sendable {
    public private(set) var armed = false
    private var attempted = false
    public init() {}
    @discardableResult public mutating func arm(ready: Bool) -> Bool {
        guard ready else { return false }
        if !armed { armed = true; attempted = false }
        return true
    }
    public mutating func sample(ready: Bool) -> Bool {
        guard armed, ready else { _ = stop(); return false }
        attempted = true
        return true
    }
    /// Return whether the caller owns an attempted value to neutralize.
    @discardableResult public mutating func stop() -> Bool {
        let cleanup = armed && attempted
        armed = false; attempted = false
        return cleanup
    }
}
