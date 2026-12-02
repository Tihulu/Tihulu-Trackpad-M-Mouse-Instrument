import Foundation

/// Transport-neutral MIDI 1.0 UMP ingress for the frozen 12-TET scale lock.
/// A native host must bind the actual selected endpoint, serialize callbacks,
/// explicitly confirm keys/pedal are released, and own an isolated output.
/// No native port is opened here.
public struct PhysicalKeyboardIngress: Sendable {
    enum Message {
        case ignored, invalid
        case note(pitch: Int, velocity: Int)
        case sustain(Int)
        case control(SensorDestinationKind, number: Int, value: Int)

        var needsDelivery: Bool {
            switch self {
            case .ignored, .invalid: false
            case .note, .sustain, .control: true
            }
        }
    }

    public struct Binding: Equatable, Sendable {
        public let generation: UUID
        public let sourceID: Int32
        public let group: Int
        public let channel: Int
        public init?(generation: UUID, sourceID: Int32, group: Int, channel: Int) {
            guard sourceID != 0, (0...15).contains(group), (0...15).contains(channel) else { return nil }
            self.generation = generation; self.sourceID = sourceID
            self.group = group; self.channel = channel
        }

        func decode(_ word: UInt32, performanceControls: Bool) -> Message {
            guard word >> 28 == 2, Int((word >> 24) & 15) == group,
                  Int((word >> 16) & 15) == channel else { return .ignored }
            let first = Int((word >> 8) & 255), second = Int(word & 255)
            guard first < 128, second < 128 else { return .invalid }
            switch (word >> 20) & 15 {
            case 8: return .note(pitch: first, velocity: 0)
            case 9: return .note(pitch: first, velocity: second)
            case 11 where first == 64: return .sustain(second)
            case 11 where performanceControls && WorldLogicControlPolicy.permitsCC(first):
                return .control(.controlChange, number: first, value: second)
            case 14 where performanceControls:
                return .control(.pitchBend, number: 0, value: first | (second << 7))
            default: return .ignored
            }
        }
    }
    public let binding: Binding
    public private(set) var filter: PhysicalKeyboardScaleLock
    public init?(binding: Binding, filter: PhysicalKeyboardScaleLock, confirmedReleased: Bool) {
        guard confirmedReleased, !filter.retired, filter.isIdle else { return nil }
        self.binding = binding; self.filter = filter
    }

    @discardableResult
    public mutating func updateWorldMap(_ next: PhysicalKeyboardScaleLock, binding expected: Binding) -> Bool {
        guard expected == binding else { return false }
        return filter.updateWorldMap(next)
    }

    /// Only already-decoded complete MIDI 1.0 UMP words may reach this seam.
    /// Other source IDs, retired generations, groups, channels and message
    /// kinds never reach the output ledger. Note-off velocity is ignored.
    public mutating func receive(word: UInt32, from source: Binding,
                                 send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        guard !filter.retired else { return .retired }
        guard source == binding else { return .ignored }
        switch binding.decode(word, performanceControls: filter.performanceTarget != nil) {
        case .ignored: return .ignored
        case .invalid: return .invalid
        case let .note(pitch, velocity): return filter.note(pitch, velocity: velocity, send: send)
        case let .sustain(value): return filter.sustain(value, send: send)
        case let .control(kind, number, value):
            return filter.keyboardPerformanceControl(kind, number: number, value: value, send: send)
        }
    }

    public mutating func replaceWorldLogicControls(_ owner: WorldLogicPerformanceOwner,
        values: [SensorDestination: LegacyContinuousOwners.Value], permits: () -> Bool = { true },
        send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        filter.replaceWorldLogicControls(owner, values: values, permits: permits, send: send)
    }

    public mutating func setWorldLogicPedal(_ owner: WorldLogicPerformanceOwner, value: Int,
        send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        filter.setWorldLogicPedal(owner, value: value, send: send)
    }

    public mutating func replaceAttachedControls(_ owner: WorldLogicPerformanceOwner,
        values: [SensorDestination: LegacyContinuousOwners.Value], permits: () -> Bool = { true },
        send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        filter.replaceAttachedControls(owner, values: values, permits: permits, send: send)
    }

    public mutating func setAttachedPedal(_ owner: WorldLogicPerformanceOwner, value: Int,
        send: (SensorCommand) -> Bool) -> PhysicalKeyboardScaleLock.Result {
        filter.setAttachedPedal(owner, value: value, send: send)
    }

    /// Source loss, panic, mapping change and manual stop use the same
    /// scoped cleanup. Failed delivery stays in the retired filter for retry.
    @discardableResult public mutating func stop(send: (SensorCommand) -> Bool) -> Bool {
        filter.stop(send: send)
    }
}
