import Foundation

/// A Mac-side visual drum kit, not a sensor calibration or a MIDI source.
/// Slot numbers are the existing RemoteDrumPads logical indexes.
public struct AirDrumKitLayout: Codable, Equatable, Sendable {
    public struct Part: Codable, Equatable, Identifiable, Sendable {
        public let slot: Int
        public fileprivate(set) var x: Double
        public fileprivate(set) var y: Double
        public fileprivate(set) var radius: Double
        public fileprivate(set) var visible: Bool
        public var id: Int { slot }

        fileprivate var isValid: Bool {
            (0..<8).contains(slot) && x.isFinite && y.isFinite && radius.isFinite &&
            (8...18).contains(radius) && (radius...(100-radius)).contains(x) &&
            (radius...(100-radius)).contains(y)
        }
    }

    public private(set) var parts: [Part]

    public static var full: Self {
        .init(parts: [
            .init(slot:0,x:50,y:79,radius:14,visible:true),
            .init(slot:1,x:26,y:64,radius:11,visible:true),
            .init(slot:2,x:13,y:40,radius:9,visible:true),
            .init(slot:3,x:80,y:40,radius:9,visible:true),
            .init(slot:4,x:78,y:66,radius:12,visible:true),
            .init(slot:5,x:44,y:40,radius:10,visible:true),
            .init(slot:6,x:22,y:16,radius:10,visible:true),
            .init(slot:7,x:76,y:15,radius:12,visible:true)
        ])
    }

    public static var mini: Self {
        var result = full
        result.parts[3].visible = false
        result.parts[7].visible = false
        return result
    }

    public var isValid: Bool {
        parts.count == 8 && parts.enumerated().allSatisfy { $0.offset == $0.element.slot && $0.element.isValid } &&
            parts.contains(where: \.visible)
    }

    public var visibleSlots: [Int] { parts.filter(\.visible).map(\.slot) }

    private struct Transfer: Encodable {
        let version = 1
        let parts: [Part]
    }

    /// Explicit local geometry transfer; contains no assignment, device or invitation.
    public func transferCode() -> String? {
        guard isValid else { return nil }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        guard let data = try? encoder.encode(Transfer(parts: parts)), data.count <= 2048 else { return nil }
        return String(data: data, encoding: .utf8)
    }

    /// The caller retains the drag's original center and applies translation.
    @discardableResult
    public mutating func move(slot: Int, x: Double, y: Double) -> Bool {
        guard isValid, parts.indices.contains(slot), x.isFinite, y.isFinite else { return false }
        let r = parts[slot].radius
        parts[slot].x = max(r, min(100-r, x))
        parts[slot].y = max(r, min(100-r, y))
        return true
    }

    @discardableResult
    public mutating func resize(slot: Int, radius: Double) -> Bool {
        guard isValid, parts.indices.contains(slot), radius.isFinite else { return false }
        let r = max(8, min(18, radius))
        let p = parts[slot]
        parts[slot].radius = r
        parts[slot].x = max(r, min(100-r, p.x))
        parts[slot].y = max(r, min(100-r, p.y))
        return true
    }

    @discardableResult
    public mutating func setVisible(slot: Int, _ visible: Bool) -> Bool {
        guard isValid, parts.indices.contains(slot),
              visible || !parts[slot].visible || visibleSlots.count > 1 else { return false }
        parts[slot].visible = visible
        return true
    }

    /// Layout overlap is a visible editing warning, not a new hit-test rule.
    public var overlappingSlots: Set<Int> {
        guard isValid else { return [] }
        let visible = parts.filter(\.visible)
        var result = Set<Int>()
        for i in visible.indices {
            for j in visible.indices where j > i {
                let a = visible[i], b = visible[j]
                let dx = a.x-b.x, dy = a.y-b.y, r = a.radius+b.radius
                if dx*dx+dy*dy < r*r {
                    result.insert(a.slot)
                    result.insert(b.slot)
                }
            }
        }
        return result
    }
}
