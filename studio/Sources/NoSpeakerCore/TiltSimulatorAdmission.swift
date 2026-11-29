/// Explicit UI simulator admission. No auto-rearm after an output stop.
/// Tracks attempted writes, not receiver-confirmed delivery.
public struct TiltSimulatorAdmission: Equatable, Sendable {
    public private(set) var armed = false
    public private(set) var attempted = false
    public init() {}
    @discardableResult public mutating func arm(outputReady: Bool) -> Bool {
        guard outputReady, !armed else { return false }
        armed = true
        attempted = false
        return true
    }
    @discardableResult public mutating func admitMovement(outputReady: Bool) -> Bool {
        guard armed else { return false }
        guard outputReady else { _ = retire(); return false }
        attempted = true
        return true
    }
    /// True means this producer attempted a value and may need a scoped
    /// neutral. A competing producer or output cleanup can discard the flag.
    @discardableResult public mutating func retire() -> Bool {
        let needsNeutral = armed && attempted
        armed = false
        attempted = false
        return needsNeutral
    }
}
