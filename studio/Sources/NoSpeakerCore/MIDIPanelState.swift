import Foundation

/// Musical note limits are compared before MIDI anchor rounding.
public struct MIDIPanelNoteRange: Codable, Equatable, Sendable {
    public let low: Int
    public let high: Int
    public init?(low: Int, high: Int) {
        guard (0...127).contains(low), (0...127).contains(high), low <= high else { return nil }
        self.low = low; self.high = high
    }
    public func contains(_ pitch: Double) -> Bool {
        pitch.isFinite && Double(low) <= pitch && pitch <= Double(high)
    }
    private enum CodingKeys: String, CodingKey { case low, high }
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let low = try container.decode(Int.self, forKey: .low)
        let high = try container.decode(Int.self, forKey: .high)
        guard let value = Self(low: low, high: high) else {
            throw DecodingError.dataCorruptedError(forKey: .high, in: container, debugDescription: "Invalid MIDI note limits.")
        }
        self = value
    }
}

/// A compact panel can send controls only, on a host-selected channel.
public enum MIDIPanelWire {
    public static func command(_ bytes: [Int], channels: Set<Int>) -> SensorCommand? {
        guard bytes.count == 3, (0...255).contains(bytes[0]),
              (0...127).contains(bytes[1]), (0...127).contains(bytes[2]),
              channels.contains(bytes[0] & 15) else { return nil }
        let channel = bytes[0] & 15
        let command: SensorCommand
        switch bytes[0] & 0xf0 {
        case 0xb0:
            let target = bytes[1] == 64 ? SensorDestination(.sustain, channel: channel)
                : SensorDestination(.controlChange, channel: channel, number: bytes[1])
            command = .init(target, value: bytes[2])
        case 0xe0:
            command = .init(.init(.pitchBend, channel: channel), value: bytes[1] | (bytes[2] << 7))
        default: return nil
        }
        return MIDIPanelControlState.admits(command) ? command : nil
    }
}

/// A panel temporarily owns controls above the active physical instrument.
/// Releasing it restores the latest physical value, including wheel movement
/// received while the panel was active. Sustain combines all owners.
public struct MIDIPanelControlState: Sendable {
    private struct Entry: Sendable {
        var physical: Int?
        var panels: [(owner: UUID, value: Int)] = []
    }
    private var entries: [SensorDestination: Entry] = [:]
    public init() {}
    public var hasPanelClaims: Bool { entries.values.contains { !$0.panels.isEmpty } }

    public static func rest(_ target: SensorDestination) -> Int {
        switch target.kind {
        case .pitchBend: return 8192
        case .sustain, .note: return 0
        case .controlChange:
            switch target.number {
            case 2, 7, 11: return 127
            case 10, 72, 73, 75, 76: return 64
            case 74: return 104
            case 91: return 10
            default: return 0
            }
        }
    }
    public static func admits(_ command: SensorCommand) -> Bool {
        guard command.destination.isValid else { return false }
        switch command.destination.kind {
        case .controlChange: return HelperCCPolicy.permits(command.destination.number) && (0...127).contains(command.value)
        case .pitchBend: return (0...16383).contains(command.value)
        case .sustain: return command.value == 0 || command.value == 127
        case .note: return false
        }
    }
    private func effective(_ entry: Entry, _ target: SensorDestination) -> Int {
        let physical = entry.physical ?? Self.rest(target)
        if target.kind == .sustain { return max(physical, entry.panels.map(\.value).max() ?? 0) }
        return entry.panels.last?.value ?? physical
    }
    public func value(_ target: SensorDestination) -> Int {
        entries[target].map { effective($0, target) } ?? Self.rest(target)
    }
    public var current: [SensorCommand] {
        entries.keys.sorted(by: Self.order).map { SensorCommand($0, value: value($0)) }
    }
    public mutating func receive(_ command: SensorCommand, owner: UUID? = nil, release: Bool = false) -> SensorCommand? {
        let target = command.destination
        if owner == nil && target.kind == .note { return command }
        guard Self.admits(command) else { return owner == nil ? command : nil }
        var entry = entries[target] ?? Entry()
        let before = effective(entry, target)
        if let owner {
            entry.panels.removeAll { $0.owner == owner }
            let neutralGesture = (target.kind == .pitchBend || target.kind == .sustain) && command.value == Self.rest(target)
            if !release && !neutralGesture { entry.panels.append((owner, command.value)) }
        } else { entry.physical = command.value }
        let after = effective(entry, target)
        if entry.panels.isEmpty && entry.physical == nil { entries.removeValue(forKey: target) }
        else { entries[target] = entry }
        if owner == nil && entry.panels.isEmpty { return command }
        return before == after ? nil : SensorCommand(target, value: after)
    }
    public mutating func release(_ owner: UUID) -> [SensorCommand] {
        entries.keys.sorted(by: Self.order).compactMap { target in
            receive(SensorCommand(target, value: Self.rest(target)), owner: owner, release: true)
        }
    }
    public static func order(_ a: SensorDestination, _ b: SensorDestination) -> Bool {
        if a.kind == .sustain && b.kind != .sustain { return true }
        if b.kind == .sustain && a.kind != .sustain { return false }
        if a.channel != b.channel { return a.channel < b.channel }
        if a.kind != b.kind { return a.kind.rawValue < b.kind.rawValue }
        return a.number < b.number
    }
}

/// Keep actual attempted panel writes separate from a physical patch's frozen
/// release policy. Failed cleanup remains retryable after the panel is gone.
public struct MIDIPanelOutputLedger: Sendable {
    private var pending: [SensorDestination: Int] = [:]
    public init() {}
    public var isEmpty: Bool { pending.isEmpty }
    public mutating func deliver(_ command: SensorCommand, neutral: Int,
                                 send: (SensorCommand) -> Bool) -> Bool {
        guard MIDIPanelControlState.admits(command),
              MIDIPanelControlState.admits(.init(command.destination, value: neutral)) else { return false }
        pending[command.destination] = neutral
        guard send(command) else { return false }
        if command.value == neutral { pending.removeValue(forKey: command.destination) }
        return true
    }
    public mutating func releaseAll(send: (SensorCommand) -> Bool) -> Bool {
        for target in pending.keys.sorted(by: MIDIPanelControlState.order) {
            if let value = pending[target], send(.init(target, value: value)) { pending.removeValue(forKey: target) }
        }
        return pending.isEmpty
    }
}
