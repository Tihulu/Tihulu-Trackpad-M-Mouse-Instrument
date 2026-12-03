import Foundation

/// Host-selected remote surface families per logical slot. The existing
/// wire schema remains authoritative; the peer never supplies MIDI targets.
public enum PerformanceGroupRemoteSurface: String, CaseIterable, Sendable {
    case xy, drums, piano, pedalboard

    public var signals: Set<SensorSignal> {
        switch self {
        case .xy: return [.x,.y,.contact]
        case .drums: return Set(RemoteDrumPads.signals)
        case .piano: return Set(RemotePiano.signals)
        case .pedalboard: return Set(RemotePedalboard.signals)
        }
    }

    /// All four existing wire surface families may be assigned. Assignment
    /// does not increase the simultaneous active family or shared rate budget.
    public static let maximumFamilies = 4
    public static let maximumActiveFamilies = 2

    public static func modes(for routes:[SensorMapping]) -> Set<Self>? {
        guard !routes.isEmpty, routes.allSatisfy({
            $0.source.isGroupRemote &&
            PerformanceGroupGamepadSession.permitsLiveControl($0) &&
            $0.pedalMode == nil
        }) else { return nil }
        var result:Set<Self> = []
        for route in routes {
            guard let family = allCases.first(where:{ $0.signals.contains(route.signal) }) else { return nil }
            switch family {
            case .xy: break
            case .drums: guard RemoteDrumPads.permits(route) else { return nil }
            case .piano: guard RemotePiano.permits(route) else { return nil }
            case .pedalboard: guard RemotePedalboard.permits(route) else { return nil }
            }
            result.insert(family)
        }
        return result.count <= maximumFamilies ? result : nil
    }

    public static func mode(for routes:[SensorMapping]) -> Self? {
        guard let families = modes(for:routes), families.count == 1 else { return nil }
        return families.first
    }

    static func family(for frame:RemoteTouchFrame) -> Self? {
        switch frame.kind {
        case .touch,.release: return .xy
        case .drumPads: return .drums
        case .pianoKeys: return .piano
        case .pedalboard: return .pedalboard
        default: return nil
        }
    }

    /// Full snapshots including explicit all-off. Reject other surface types
    /// and unmapped active buttons instead of silently interpreting them.
    func snapshot(_ frame:RemoteTouchFrame,mapped:Set<SensorSignal>) -> [SensorSignal:Double]? {
        switch (self,frame.kind) {
        case (.xy,.release): return [:]
        case (.xy,.touch):
            guard let x = frame.x, let y = frame.y else { return nil }
            let values:[SensorSignal:Double] = [.x:x,.y:y,.contact:1]
            return values.filter { mapped.contains($0.key) }
        case (.drums,.drumPads):
            return Self.maskSnapshot(frame,signals:RemoteDrumPads.signals,mapped:mapped)
        case (.piano,.pianoKeys):
            return Self.maskSnapshot(frame,signals:RemotePiano.signals,mapped:mapped)
        case (.pedalboard,.pedalboard):
            guard let mask = frame.mask, let levels = frame.levels else { return nil }
            var values:[SensorSignal:Double] = [:]
            for (index,signal) in RemotePedalboard.signals.enumerated() where mask & (1 << index) != 0 {
                guard mapped.contains(signal) else { return nil }
                values[signal] = levels[index]
            }
            return values
        default: return nil
        }
    }

    private static func maskSnapshot(_ frame:RemoteTouchFrame,signals:[SensorSignal],
                                     mapped:Set<SensorSignal>) -> [SensorSignal:Double]? {
        guard let mask = frame.mask else { return nil }
        var result:[SensorSignal:Double] = [:]
        var remaining = mask
        while remaining != 0 {
            let index = remaining.trailingZeroBitCount
            guard index < signals.count else { return nil }
            let signal = signals[index]
            guard mapped.contains(signal) else { return nil }
            result[signal] = 1
            remaining &= remaining - 1
        }
        return result
    }
}

/// A v9 frame only exists for an explicitly configured measured Hybrid slot.
/// Its initial neutral proves both families. Legacy slots never authorize it.
struct GroupRemoteSnapshot {
    let families: Set<PerformanceGroupRemoteSurface>
    let signals: Set<SensorSignal>
    let values: [SensorSignal:Double]

    init?(frame: RemoteTouchFrame, modes: Set<PerformanceGroupRemoteSurface>,
          mapped: Set<SensorSignal>, hybrid: Bool) {
        if hybrid {
            guard frame.kind == .xyzHybrid, modes == [.piano,.pedalboard],
                  let keys = frame.keys, let mask = frame.mask, let levels = frame.levels else { return nil }
            var active: [SensorSignal:Double] = [:]
            if keys != 0 {
                let key = RemotePiano.keySignals[keys.trailingZeroBitCount]
                guard mapped.contains(key) else { return nil }
                active[key] = 1
            }
            for i in 0..<3 where mask & (1 << i) != 0 {
                let axis = RemotePedalboard.signals[i]
                guard mapped.contains(axis) else { return nil }
                active[axis] = levels[i]
            }
            families = modes; signals = mapped; values = active
        } else {
            guard let family = PerformanceGroupRemoteSurface.family(for:frame), modes.contains(family) else { return nil }
            signals = mapped.intersection(family.signals)
            guard let active = family.snapshot(frame,mapped:signals) else { return nil }
            families = [family]; values = active
        }
    }
}

/// Module-internal proof that strict wire parsing has already succeeded.
/// No public initializer or arbitrary decoded-frame admission path.
struct ValidatedGroupRemoteFrame: Sendable {
    let frame:RemoteTouchFrame
    init(bytes:Data) throws { frame = try RemoteTouchFrame.read(bytes) }
}

/// Per-binding receipt and wire sequence fence. Not a pairing or network API.
/// Caller must first authenticate the connection and supply its host receipt.
struct PerformanceGroupRemoteFence: Sendable {
    private var sequence:UInt64 = 0
    private var lastReceipt:Double?
    private var windowStart:Double?
    private var count = 0

    mutating func accept(_ validated:ValidatedGroupRemoteFrame?,receipt:Double,now:Double) -> RemoteTouchFrame? {
        guard MonotonicReceiptAdmission.permits(receipt:receipt,now:now,maximumAge:0.1),
              lastReceipt.map({ receipt >= $0 }) ?? true,
              let frame = validated?.frame, frame.sequence > sequence else { return nil }
        if let start = windowStart, receipt-start >= 1 { windowStart = receipt; count = 0 }
        if windowStart == nil { windowStart = receipt }
        guard count < 90 else { return nil }
        count += 1
        sequence = frame.sequence
        lastReceipt = receipt
        return frame
    }
}
