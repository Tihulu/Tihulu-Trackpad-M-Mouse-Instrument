import Foundation

/// Position of one measured landmark in the upright view. X increases to the
/// right, Y upwards and Z away from the camera, in meters. Sensor adapters
/// supply all three coordinates for the same point and acquisition.
public struct DepthXYZPoint: Equatable, Sendable {
    public let x: Double
    public let y: Double
    public let meters: Double
    public let confidence: Double

    public init(x: Double, y: Double, meters: Double, confidence: Double) {
        self.x = x
        self.y = y
        self.meters = meters
        self.confidence = confidence
    }

    public var isValid: Bool {
        (0...1).contains(x) && (0...1).contains(y) &&
        meters.isFinite && meters > 0 && (0.65...1).contains(confidence)
    }
}

/// Local camera calibration in display coordinates. Leaving any side of the
/// volume releases the complete input, including when the mapped axis is off.
public struct DepthXYZVolume: Codable, Equatable, Sendable {
    public var left: Double
    public var right: Double
    public var bottom: Double
    public var top: Double
    public var nearMeters: Double
    public var farMeters: Double

    public init(left: Double = 0, right: Double = 1, bottom: Double = 0, top: Double = 1,
                nearMeters: Double = 0.25, farMeters: Double = 0.85) {
        self.left = left
        self.right = right
        self.bottom = bottom
        self.top = top
        self.nearMeters = nearMeters
        self.farMeters = farMeters
    }

    public var isValid: Bool {
        // Decimal UI steps can land one or two floating-point ULPs below
        // the minimum spacing. Permit round-off only; retain strict bounds.
        let epsilon = 1e-12
        return (0...1).contains(left) && (0...1).contains(right) && right - left >= 0.05 - epsilon &&
        (0...1).contains(bottom) && (0...1).contains(top) && top - bottom >= 0.05 - epsilon &&
        (0.1...3).contains(nearMeters) && (0.1...3).contains(farMeters) &&
        farMeters - nearMeters >= 0.1 - epsilon
    }

    /// A setup hint for the last fresh measurement. The tracking gate still decides when a pose plays.
    public func positioningHint(for point: DepthXYZPoint?) -> String {
        guard isValid else { return "Adjust the playing volume before starting." }
        guard let point, point.isValid else { return "Show one open palm to the rear camera." }
        if point.meters < nearMeters { return "Too close. Move your hand away from the rear camera." }
        if point.meters > farMeters { return "Too far. Move your hand toward the rear camera." }
        if point.x < left { return "Move your hand right into the playing area." }
        if point.x > right { return "Move your hand left into the playing area." }
        if point.y < bottom { return "Raise your hand into the playing area." }
        if point.y > top { return "Lower your hand into the playing area." }
        return "Hold your palm here while depth tracking locks."
    }

    public func normalize(_ point: DepthXYZPoint) -> DepthXYZLevels? {
        guard isValid, point.isValid,
              (left...right).contains(point.x), (bottom...top).contains(point.y),
              (nearMeters...farMeters).contains(point.meters) else { return nil }
        return DepthXYZLevels(x: (point.x - left) / (right - left),
                              y: (point.y - bottom) / (top - bottom),
                              z: (point.meters - nearMeters) / (farMeters - nearMeters))
    }
}

public struct DepthXYZLevels: Equatable, Sendable {
    public let x: Double
    public let y: Double
    public let z: Double
}

/// Both mobile air instruments and measured XYZ need consecutive camera
/// acquisitions after loss. A delayed main-thread drain cannot renew a gesture.
struct MobileAirAcquisition: Sendable {
    enum State { case lost, acquiring, tracking }
    private var observed: Int64?
    private var clock: Int64?
    private var candidate: Int64?

    /// Keep time fences across loss or reorientation in this capture session.
    mutating func reset() {
        candidate = nil
        if let clock { observed = max(observed ?? clock, clock) }
    }

    private mutating func receipt(_ now: Double) -> Int64? {
        guard let receipt = MobileAirCaptureFrame.nanoseconds(now),
              clock.map({ receipt >= $0 }) ?? true else { return nil }
        clock = receipt
        return receipt
    }

    mutating func observe(valid: Bool, at time: Double, now: Double) -> State {
        guard let receipt = receipt(now), let stamp = MobileAirCaptureFrame.nanoseconds(time),
              stamp <= receipt else {
            reset()
            return .lost
        }
        // After a loss, the fence belongs to that loss. An earlier capture
        // cannot advance it to its later delivery time. Otherwise a camera
        // with ordinary processing latency can chase the fence indefinitely.
        if candidate == nil, let observed, stamp <= observed { return .lost }
        guard receipt - stamp < MobileAirSendGate.freshNS,
              observed.map({ stamp > $0 }) ?? true, valid else {
            reset()
            return .lost
        }
        let previous = candidate
        // A delayed watchdog must not allow a buffered measurement from
        // before the expired candidate's deadline to renew that candidate.
        if let previous, receipt - previous >= MobileAirSendGate.freshNS {
            let deadline = previous + MobileAirSendGate.freshNS
            guard stamp >= deadline else {
                reset()
                return .lost
            }
            observed = stamp
            candidate = stamp
            return .acquiring
        }
        observed = stamp
        candidate = stamp
        guard let previous, stamp - previous < MobileAirSendGate.freshNS else { return .acquiring }
        return .tracking
    }

    /// True once when a timed-out acquisition is cleared (warm or active).
    mutating func expire(now: Double) -> Bool {
        let stamp = receipt(now)
        guard let candidate else { return false }
        guard let stamp, stamp - candidate < MobileAirSendGate.freshNS else {
            reset()
            return true
        }
        return false
    }
}

public struct DepthXYZTracking: Sendable {
    public let volume: DepthXYZVolume
    private var acquisition = MobileAirAcquisition()

    /// Check the local setup before reserving a paired session or starting capture.
    /// A keys-only instrument needs no XYZ control lanes.
    public static func canPrepare(volume: DepthXYZVolume, hasRearDepth: Bool, controlAxes: Int?) -> Bool {
        hasRearDepth && volume.isValid && (controlAxes.map { (1...7).contains($0) } ?? true)
    }

    public init?(volume: DepthXYZVolume = .init()) {
        guard volume.isValid else { return nil }
        self.volume = volume
    }

    public mutating func reset() { acquisition.reset() }

    public mutating func observe(_ point: DepthXYZPoint?, at time: Double, now: Double) -> DepthXYZLevels? {
        let levels = point.flatMap(volume.normalize)
        return acquisition.observe(valid: levels != nil, at: time, now: now) == .tracking ? levels : nil
    }

    public mutating func expire(now: Double) -> Bool { acquisition.expire(now: now) }
}

public enum DepthXYZPitchAxis: String, Codable, CaseIterable, Identifiable, Sendable {
    case x, y, z
    public var id: Self { self }
}

/// One exclusive key family. Only keys in the Mac grant are playable; local
/// previews must explicitly provide their preview mask. Hysteresis limits
/// repeated attacks near the boundary of two adjacent authorized keys.
public struct DepthXYZKeys: Sendable {
    private let keys: [Int]
    private let axis: DepthXYZPitchAxis
    private var zone: Int?

    public init?(authorized: Int, axis: DepthXYZPitchAxis) {
        guard (1..<(1 << 25)).contains(authorized) else { return nil }
        keys = (0..<25).filter { authorized & (1 << $0) != 0 }
        self.axis = axis
    }

    public mutating func output(_ levels: DepthXYZLevels?) -> MobileAirOutput {
        guard let levels else { zone = nil; return .init() }
        let value: Double
        switch axis { case .x: value = levels.x; case .y: value = levels.y; case .z: value = levels.z }
        guard (0...1).contains(value) else { zone = nil; return .init() }
        let position = value * Double(keys.count)
        let chosen: Int
        if let previous = zone, position >= Double(previous) - 0.12 && position < Double(previous + 1) + 0.12 {
            chosen = previous
        } else { chosen = min(keys.count - 1, Int(position)) }
        zone = chosen
        return .init(keys: 1 << keys[chosen])
    }
}
