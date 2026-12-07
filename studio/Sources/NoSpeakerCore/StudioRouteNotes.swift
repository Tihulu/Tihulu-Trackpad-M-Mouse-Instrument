import Foundation

// Note ownership for one Live Routes input. Pocket's paired receiver keeps
// one pending release per channel and pitch, including repeated attacks.
public struct StudioRouteNotes: Sendable {
    private typealias Key = LegacyIncomingNotes.Key
    public static let maximumHoldSeconds: Double = 30
    private var deadlines: [Key: Double] = [:]
    private var sounding = Set<Key>()
    private var pressed = Set<Key>()
    private var pedalDeadlines: [Int: Double] = [:]

    public init() {}

    public mutating func receive(_ bytes: [UInt8], now: Double = ProcessInfo.processInfo.systemUptime) -> [SensorCommand] {
        guard now.isFinite, bytes.count == 3, bytes[1] < 128, bytes[2] < 128 else { return [] }
        let channel = Int(bytes[0] & 15), data = Int(bytes[1]), value = Int(bytes[2])
        let key = Key(channel: channel, note: data)
        switch bytes[0] & 0xf0 {
        case 0x90 where value > 0:
            deadlines[key] = now + Self.maximumHoldSeconds
            pressed.insert(key)
            let repeated = !sounding.insert(key).inserted
            let attack = Self.note(key, value)
            return repeated ? [Self.note(key, 0), attack] : [attack]
        case 0x80, 0x90:
            guard pressed.remove(key) != nil, pedalDeadlines[channel] == nil else { return [] }
            sounding.remove(key)
            deadlines.removeValue(forKey: key)
            return [Self.note(key, 0)]
        case 0xb0:
            switch data {
            case 64:
                if value >= 64 { pedalDeadlines[channel] = now + Self.maximumHoldSeconds; return [] }
                pedalDeadlines.removeValue(forKey: channel)
                return releaseKeys(in: channel, onlyLifted: true)
            case 120:
                return releaseKeys(in: channel, onlyLifted: false)
            case 121:
                pedalDeadlines.removeValue(forKey: channel)
                return releaseKeys(in: channel, onlyLifted: true) + [
                    SensorCommand(.init(.controlChange, channel: channel, number: 11), value: 127),
                    SensorCommand(.init(.pitchBend, channel: channel), value: 8192)
                ]
            case 123:
                pressed = pressed.filter { $0.channel != channel }
                return pedalDeadlines[channel] != nil ? [] : releaseKeys(in: channel, onlyLifted: false)
            case 7, 11:
                return [SensorCommand(.init(.controlChange, channel: channel, number: data), value: value)]
            default:
                return []
            }
        case 0xe0:
            return [SensorCommand(.init(.pitchBend, channel: channel), value: data | (value << 7))]
        default:
            return []
        }
    }

    /// If a wireless peer or its desktop browser disappears without Note Off,
    /// even a sustained note has a finite lifetime. Unrelated notes keep playing.
    public mutating func expire(now: Double) -> [SensorCommand] {
        guard now.isFinite else { return [] }
        var pedalOffs: [SensorCommand] = []
        for channel in pedalDeadlines.keys.filter({ (pedalDeadlines[$0] ?? .infinity) <= now }).sorted() {
            pedalDeadlines.removeValue(forKey: channel)
            pedalOffs += releaseKeys(in: channel, onlyLifted: true)
        }
        let expired = deadlines.keys.filter { (deadlines[$0] ?? .infinity) <= now }
        for key in expired {
            deadlines.removeValue(forKey: key)
            sounding.remove(key)
            pressed.remove(key)
        }
        return pedalOffs + expired.sorted { ($0.channel, $0.note) < ($1.channel, $1.note) }.map { Self.note($0, 0) }
    }

    public mutating func release() -> [SensorCommand] {
        let offs = sounding.sorted { ($0.channel, $0.note) < ($1.channel, $1.note) }.map { Self.note($0, 0) }
        self = Self()
        return offs
    }

    private mutating func releaseKeys(in channel: Int, onlyLifted: Bool) -> [SensorCommand] {
        let keys = sounding.filter { $0.channel == channel && (!onlyLifted || !pressed.contains($0)) }
        for key in keys { deadlines.removeValue(forKey: key) }
        sounding.subtract(keys)
        pressed.subtract(keys)
        return keys.sorted { $0.note < $1.note }.map { Self.note($0, 0) }
    }

    private static func note(_ key: Key, _ velocity: Int) -> SensorCommand {
        SensorCommand(.init(.note, channel: key.channel, number: key.note), value: velocity)
    }
}

// Reuse the native factory Lead button layout. The first snapshot remembers
// already-held buttons so arming never sounds a note until a new press.
public struct StudioGamepadNotes: Sendable {
    private var previous: Set<SensorSignal>?
    private var sounding = Set<Int>()
    private static let buttons = GamepadFrame.Role.lead.routes(source: .gamepad1, channel: 0)
        .filter { $0.destination.kind == .note }

    public init() {}

    public static func buttonName(for note: Int) -> String? {
        guard let signal = buttons.first(where: { $0.destination.number == note })?.signal else { return nil }
        switch signal {
        case .padA: return "A"
        case .padB: return "B"
        case .padX: return "X"
        case .padY: return "Y"
        default: return nil
        }
    }

    public mutating func receive(_ frame: GamepadFrame, ignoring watched: Set<SensorSignal> = []) -> [[UInt8]] {
        let pressed = Set(frame.active.keys)
        guard previous != nil else { previous = pressed; return [] }
        return Self.buttons.compactMap { button in
            guard !watched.contains(button.signal) else { return nil }
            return receive(button: button.signal, pressed: pressed.contains(button.signal))
        }
    }

    public mutating func receive(button: SensorSignal, pressed: Bool) -> [UInt8]? {
        guard let mapping = Self.buttons.first(where: { $0.signal == button }),
              let previous, previous.contains(button) != pressed else { return nil }
        let note = mapping.destination.number
        if pressed {
            self.previous?.insert(button)
            sounding.insert(note)
            return [0x90, UInt8(note), 100]
        }
        self.previous?.remove(button)
        guard sounding.remove(note) != nil else { return nil }
        return [0x80, UInt8(note), 0]
    }

    public mutating func release() -> [[UInt8]] {
        defer { self = Self() }
        return sounding.sorted().map { [0x80, UInt8($0), 0] }
    }
}
