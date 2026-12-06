/// Native, portable snapshot of the browser-standard controller layout.
/// The host owns controller identity and lifecycle; this type does not open hardware.
public struct StudioGamepadSnapshot: Equatable, Sendable {
    public let index: Int
    public let name: String
    public let connected: Bool
    public let buttons: [Float]
    public let axes: [Float]

    public init(index: Int, name: String, connected: Bool, buttons: [Float], axes: [Float]) {
        self.index = index
        self.name = name
        self.connected = connected
        self.buttons = connected ? buttons.map { $0.isFinite ? min(1, max(0, $0)) : 0 } : []
        self.axes = connected ? axes.map { $0.isFinite ? min(1, max(-1, $0)) : 0 } : []
    }
}

/// Shared native delivery policy: unchanged idle frames need no bridge traffic,
/// while connected controllers retain a heartbeat for held-note freshness.
public struct StudioGamepadDeliveryGate: Sendable {
    private var last: [StudioGamepadSnapshot]? = nil
    private var lastTime: Double = 0
    public init() {}
    public mutating func reset() { last = nil; lastTime = 0 }
    public mutating func admit(_ snapshots: [StudioGamepadSnapshot], at time: Double) -> Bool {
        guard time.isFinite, time >= 0 else { return false }
        if last != nil && time < lastTime { reset() }
        guard last != snapshots || (snapshots.contains(where: { $0.connected }) && time - lastTime >= 0.15) else { return false }
        last = snapshots; lastTime = time
        return true
    }
}
