/// Performance commands for the dedicated World Logic receiver. Member
/// channel pitch bends remain tuning metadata and never enter this ledger.
public enum WorldLogicPerformanceOwner: Hashable, Sendable {
    case keyboard, helper, touchBar, gamepad

    fileprivate var continuousOwner: LegacyContinuousOwners.Owner {
        switch self {
        case .keyboard: return .legacyTouch
        case .helper: return .helper
        case .touchBar: return .touchBar
        case .gamepad: return .gamepad
        }
    }
}

public enum WorldLogicControlPolicy {
    /// Explicit musical controls only; no bank, RPN, channel-mode or notes.
    public static let controlChanges = [1, 4, 7, 11, 74]
    public static func permitsCC(_ number: Int) -> Bool { controlChanges.contains(number) }
    public static func neutral(for target: SensorDestination) -> Int? {
        guard target.channel == 0, target.isValid else { return nil }
        switch target.kind {
        case .pitchBend: return 8192
        case .sustain: return 0
        case .controlChange where permitsCC(target.number):
            return [7, 11].contains(target.number) ? 127 : 0
        default: return nil
        }
    }
}

public enum KeyboardPerformanceTarget: String, Codable, Hashable, Sendable {
    case standard, world
}

/// Controls are expressed on the logical master lane. Standard output uses
/// the keyboard's frozen channel; World outputs keep the MPE master on CH 1.
struct KeyboardPerformanceLedger: Sendable {
    private let standardChannel: Int?
    private let usesLogicReceiver: Bool
    private var owners = LegacyContinuousOwners()
    private var pedalOwners: [LegacyContinuousOwners.Owner: Int] = [:]
    // A failed send is ambiguous. Retain the neutral for every attempted
    // target until a successful neutral submission, even for persistent gain.
    private var cleanup: [SensorDestination: Int] = [:]
    // A gain control may remain at a non-neutral value after Helper lift.
    private var lastDelivered: [SensorDestination: Int] = [:]
    var hasCleanup: Bool { !cleanup.isEmpty }
    var pedalActive: Bool { !pedalOwners.isEmpty }

    init(standardChannel: Int? = nil, usesLogicReceiver: Bool = false) {
        self.standardChannel = standardChannel
        self.usesLogicReceiver = usesLogicReceiver
    }

    private func wireTarget(_ target: SensorDestination) -> SensorDestination {
        SensorDestination(target.kind, channel: standardChannel ?? target.channel, number: target.number)
    }

    mutating func replace(_ owner: WorldLogicPerformanceOwner,
                          values: [SensorDestination: LegacyContinuousOwners.Value],
                          permits: () -> Bool = { true },
                          send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard values.allSatisfy({ target, value in
            target.kind != .sustain &&
            WorldLogicControlPolicy.neutral(for: target) == value.neutral &&
            value.bendRange == nil &&
            (target.kind == .pitchBend ? (0...16383).contains(value.value) : (0...127).contains(value.value)) &&
            (!value.preserveOnRelease || (target.kind == .controlChange && [7, 11].contains(target.number)))
        }) else { return .invalid }
        var staged = owners
        var attempted = false
        var wireFailed = false
        let admitted = staged.replaceAdmitted(owner.continuousOwner, values: values, permits: permits) { update in
            attempted = true
            let ok = deliver(update.target, value: update.value, neutral: update.neutral, send: send)
            if !ok { wireFailed = true }
            return ok
        }
        owners = staged
        if wireFailed { return .failed }
        guard admitted else { return .invalid }
        return attempted ? .delivered : .ignored
    }

    /// The keyboard's neutral wheel/modulation no longer owns that target,
    /// so an already active helper may resume without a neutral pulse.
    mutating func keyboardControl(_ target: SensorDestination, value: Int,
                                  send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard let neutral = WorldLogicControlPolicy.neutral(for: target), target.kind != .sustain,
              (target.kind == .pitchBend ? (0...16383).contains(value) : (0...127).contains(value))
        else { return .invalid }
        var values = owners.values(for: .legacyTouch)
        // A newly selected DAW track can still hold old controller values.
        // Only a physical input can initiate this recovery.
        let sendsInitialNeutral = standardChannel != nil || usesLogicReceiver ||
            (target.kind == .controlChange && [7, 11].contains(target.number))
        if value == neutral, sendsInitialNeutral,
           values[target] == nil,
           owners.values(for: .touch)[target] == nil,
           owners.values(for: .helper)[target] == nil,
           owners.values(for: .touchBar)[target] == nil,
           owners.values(for: .gamepad)[target] == nil,
           lastDelivered[target] != neutral {
            return deliver(target, value: value, neutral: neutral, send: send) ? .delivered : .failed
        }
        values[target] = value == neutral ? nil : .init(value, neutral: neutral)
        return replace(.keyboard, values: values, send: send)
    }

    mutating func pedal(_ owner: WorldLogicPerformanceOwner, value: Int,
                        send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard (0...127).contains(value) else { return .invalid }
        let key = owner.continuousOwner
        let target = SensorDestination(.sustain, channel: 0)
        if usesLogicReceiver, owner == .keyboard, value == 0,
           pedalOwners.isEmpty, lastDelivered[target] == nil {
            return deliver(target, value: 0, neutral: 0, send: send) ? .delivered : .failed
        }
        guard pedalOwners[key, default: 0] != value else { return .ignored }
        let before = pedalOwners.values.max() ?? 0
        pedalOwners[key] = value == 0 ? nil : value
        let after = pedalOwners.values.max() ?? 0
        guard before != after else { return .delivered }
        return deliver(target, value: after, neutral: 0, send: send) ? .delivered : .failed
    }

    private mutating func deliver(_ target: SensorDestination, value: Int, neutral: Int,
                                  send: (SensorCommand) -> Bool) -> Bool {
        cleanup[target] = neutral
        guard send(.init(wireTarget(target), value: value)) else { return false }
        lastDelivered[target] = value
        if value == neutral { cleanup.removeValue(forKey: target) }
        return true
    }

    mutating func stop(send: (SensorCommand) -> Bool) -> Bool {
        owners = .init()
        pedalOwners.removeAll()
        // Retire pedal first, then expression and wheel. Failed attempts stay
        // on this original isolated output until an explicit retry succeeds.
        let targets = cleanup.keys.sorted {
            if $0.kind == .sustain { return $1.kind != .sustain }
            if $1.kind == .sustain { return false }
            if $0.kind != $1.kind { return $0.kind.rawValue < $1.kind.rawValue }
            return $0.number < $1.number
        }
        for target in targets {
            if let neutral = cleanup[target], send(.init(wireTarget(target), value: neutral)) {
                cleanup.removeValue(forKey: target)
            }
        }
        return cleanup.isEmpty
    }
}
