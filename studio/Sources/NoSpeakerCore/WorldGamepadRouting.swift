/// One native gamepad can share the keyboard's performance controls. World
/// uses the master channel. Standard uses the armed keyboard channel.
/// Optional notes remain on the Builder drum channel (10).
public struct WorldGamepadRouting: Sendable {
    public enum Action: Equatable, Sendable {
        case drum
        case pedal(Int)
        case controls([SensorDestination: LegacyContinuousOwners.Value])
    }

    private let controlTargets: Set<SensorDestination>
    private let drumTargets: Set<SensorDestination>
    public private(set) var values: [SensorDestination: LegacyContinuousOwners.Value] = [:]
    public var hasDrums: Bool { !drumTargets.isEmpty }

    public init?(patch: InstrumentPatch, target: KeyboardPerformanceTarget = .world) {
        let sources = Set(patch.routes.map(\.source))
        guard patch.isValid, PhysicalPatchRuntime.supports(patch),
              sources.count == 1, sources.isSubset(of: GamepadFrame.sources) else { return nil }
        let notes = patch.routes.filter { $0.destination.kind == .note }
        let controls = patch.routes.filter { $0.destination.kind != .note }
        // Keep this first live route narrow: no custom release policy or
        // toggle/relative control whose state could outlive a session.
        guard let controlChannel = controls.first?.destination.channel,
              target == .standard || controlChannel == 0,
              notes.allSatisfy({ $0.destination.channel == 9 }),
              controls.allSatisfy({ route in
                  route.destination.channel == controlChannel && route.response == nil && route.pedalMode == nil &&
                  WorldLogicControlPolicy.neutral(for: Self.masterTarget(route.destination)) != nil
              }) else { return nil }
        drumTargets = Set(notes.map(\.destination))
        controlTargets = Set(controls.map(\.destination))
    }

    private static func masterTarget(_ target: SensorDestination) -> SensorDestination {
        SensorDestination(target.kind, channel: 0, number: target.number)
    }

    /// The caller stages this projection, submits the returned action to its
    /// frozen session, and commits the staged state only on success.
    public mutating func project(_ command: SensorCommand) -> Action? {
        let target = command.destination
        let value = command.value
        if drumTargets.contains(target) {
            return (0...127).contains(value) ? .drum : nil
        }
        let master = Self.masterTarget(target)
        guard controlTargets.contains(target),
              let neutral = WorldLogicControlPolicy.neutral(for: master),
              (target.kind == .pitchBend ? (0...16383).contains(value) : (0...127).contains(value))
        else { return nil }
        if target.kind == .sustain { return .pedal(value) }
        values[master] = value == neutral ? nil : .init(value, neutral: neutral)
        return .controls(values)
    }
}
