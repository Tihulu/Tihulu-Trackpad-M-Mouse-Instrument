import Foundation

/// One C-to-C manual. The same geometry draws the keys and resolves pointer slides.
public enum ScalePianoKeys {
    public struct Key: Equatable, Sendable {
        public let offset: Int
        public let x: Double
        public let width: Double
        public let black: Bool

        public var height: Double { black ? 0.62 : 1 }
    }

    public struct Pitch: Equatable, Sendable {
        public let input: Int
        public let anchor: UInt8
        public let bend: Int
        public let cents: Double
        public let frequency: Double
    }

    /// An edit belongs to one physical key, scale and tonic. Cents are an
    /// absolute offset from its preset MIDI anchor, never rounded on save.
    public struct Edit: Codable, Equatable, Sendable {
        public let cents: Double
        public let enabled: Bool
        public init(cents: Double, enabled: Bool) { self.cents = cents; self.enabled = enabled }
    }

    public static let layout: [Key] = {
        let whites = [0, 2, 4, 5, 7, 9, 11, 12]
        let width = 1 / Double(whites.count)
        let whiteKeys = whites.enumerated().map {
            Key(offset: $0.element, x: Double($0.offset) * width, width: width, black: false)
        }
        let blackWidth = width * 0.63
        let blackKeys = whites.enumerated().compactMap { index, offset -> Key? in
            guard [0, 2, 5, 7, 9].contains(offset) else { return nil }
            return Key(offset: offset + 1, x: Double(index + 1) * width - blackWidth / 2,
                       width: blackWidth, black: true)
        }
        return whiteKeys + blackKeys
    }()

    public static func offset(atX x: Double, y: Double) -> Int? {
        guard x >= 0, x < 1, y >= 0, y < 1 else { return nil }
        return layout.last { x >= $0.x && x < $0.x + $0.width && y < $0.height }?.offset
    }

    /// A locked-out physical key stays silent. Unlocking permits its original
    /// MIDI pitch while preserving fractional pitches on the mapped keys.
    public static func pitch(_ key: Int, map: PhysicalKeyboardScaleMap?, locked: Bool, edit: Edit? = nil) -> Pitch? {
        if let edit {
            guard edit.enabled, edit.cents.isFinite, (-1200...1200).contains(edit.cents),
                  let preset = basePitch(key, map: map, locked: false) else { return nil }
            let nominal = Double(preset.anchor) + edit.cents / 100
            guard (0...127).contains(nominal) else { return nil }
            let anchor = nominal.rounded()
            let residual = (nominal - anchor) * 100
            return Pitch(input: key, anchor: UInt8(anchor), bend: MIDIPitchBend.value(for: residual / 200),
                         cents: residual, frequency: 440 * pow(2, (nominal - 69) / 12))
        }
        return basePitch(key, map: map, locked: locked)
    }

    private static func basePitch(_ key: Int, map: PhysicalKeyboardScaleMap?, locked: Bool) -> Pitch? {
        guard let map, (0...127).contains(key) else { return nil }
        switch map.memberOutput(key) {
        case .tuned(let member):
            guard let frequency = map.key(key)?.pitch?.frequency else { return nil }
            return Pitch(input: key, anchor: UInt8(member.anchor), bend: member.bend,
                         cents: member.cents, frequency: frequency)
        case .unavailable: return nil
        case .original, .muted:
            guard !locked else { return nil }
            return Pitch(input: key, anchor: UInt8(key), bend: 8192, cents: 0,
                         frequency: 440 * pow(2, Double(key - 69) / 12))
        }
    }
}
