import Foundation

/// Shared offline hit geometry. Coordinates use screen convention (Y down).
/// No hardware click inference or MIDI dispatch.
public struct NaturalSurfaceContact: Equatable, Sendable {
    public enum Trigger: String, CaseIterable, Identifiable, Sendable {
        case touch = "Play on Touch", click = "Play on Click"
        public var id: String { rawValue }
    }
    public enum StringTravel: String, CaseIterable, Identifiable, Sendable {
        case lock = "String Lock", glide = "String Glide"
        public var id: String { rawValue }
    }
    public struct Point: Equatable, Sendable {
        public let x: Double
        public let y: Double
        public init?(x: Double, y: Double) {
            guard x.isFinite, y.isFinite, (0...1).contains(x), (0...1).contains(y) else { return nil }
            self.x = x; self.y = y
        }
    }
    /// A small boundary margin avoids chatter and preserves local bending in Glide.
    public static let glideMargin = 0.035
    public private(set) var aimed: Int?
    public private(set) var held: Int?
    public private(set) var origin: Point?
    public private(set) var location: Point?
    public init() {}
    public static func stringCenter(_ row: Int, count: Int = 6) -> Double? {
        guard (3...8).contains(count), (0..<count).contains(row) else { return nil }
        return (Double(row) + 0.5) / Double(count)
    }
    public static func hit(_ point: Point, layout: SurfaceGesturePreview.Layout) -> Int {
        switch layout {
        case .strings: return min(5, Int(point.y * 6))
        case .piano:
            if point.y <= 0.61 {
                for (white, note) in [(0,1),(1,3),(3,6),(4,8),(5,10)] {
                    let start = (Double(white) + 0.72) / 7
                    if point.x >= start && point.x < start + 1.0/12 { return note }
                }
            }
            return [0,2,4,5,7,9,11][min(6, Int(point.x * 7))]
        case .strips: return min(6, Int(point.x * 7))
        case .drums, .chords, .custom:
            return min(1, Int(point.y * 2)) * 4 + min(3, Int(point.x * 4))
        }
    }
    /// An inactive contact may aim, but cannot acquire a held target.
    /// The caller supplies observed activation (not inferred pressure).
    public mutating func update(_ point: Point?, activated: Bool,
                                layout: SurfaceGesturePreview.Layout, travel: StringTravel) {
        guard let point else { self = .init(); return }
        let target = Self.hit(point, layout: layout)
        aimed = target; location = point
        guard activated else { held = nil; origin = nil; return }
        if held == nil {
            held = target; origin = point
        } else if layout == .strings, travel == .glide, let row = held, row != target {
            let lower = Double(row) / 6 - Self.glideMargin
            let upper = Double(row + 1) / 6 + Self.glideMargin
            if point.y < lower || point.y > upper {
                held = target; origin = point
            }
        }
    }
    public var dx: Double { (location?.x ?? 0) - (origin?.x ?? location?.x ?? 0) }
    public var dy: Double { (origin?.y ?? location?.y ?? 0) - (location?.y ?? 0) }
}
