import Foundation

/// Opt-in physical string gesture for local haptics only. Coordinates are
/// normalized Y-up, as in StringSurfaceLayout. No MIDI or sensor ownership.
public struct LocalStringBend: Equatable, Sendable {
    public let row: Int
    public let originY: Double
    public let stringCount: Int
    public init?(y: Double, stringCount: Int) {
        guard y.isFinite, (0...1).contains(y), (3...8).contains(stringCount) else { return nil }
        self.stringCount = stringCount
        row = min(stringCount - 1, Int((1-y) * Double(stringCount)))
        originY = y
    }
    /// Retain the held row through small boundary motion; crossing a
    /// margin reanchors at neutral, never inheriting the previous bend.
    public func advancing(y: Double, glide: Bool) -> Self? {
        guard let candidate = Self(y: y, stringCount: stringCount) else { return nil }
        guard glide, candidate.row != row else { return self }
        let margin = 0.21 / Double(stringCount)
        let lower = 1 - Double(row + 1) / Double(stringCount) - margin
        let upper = 1 - Double(row) / Double(stringCount) + margin
        return y < lower || y > upper ? candidate : self
    }
    public var mappingY: Double { 1 - (Double(row) + 0.5) / Double(stringCount) }
    /// Signed, relative, bounded ±2 semitones. Full travel is one string
    /// spacing, with 6% of that spacing reserved for involuntary movement.
    public func semitones(y: Double) -> Double? {
        guard y.isFinite, (0...1).contains(y) else { return nil }
        let distance = (y - originY) * Double(stringCount)
        let magnitude = min(1, max(0, (abs(distance) - 0.06) / 0.94))
        return (distance < 0 ? -magnitude : magnitude) * 2
    }
}
