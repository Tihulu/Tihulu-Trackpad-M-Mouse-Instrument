import Foundation

/// Normalized projection of an already admitted live string contact.
/// This is display-only; reduced motion and clipping never alter pitch.
public struct LiveStringBendFeedback: Equatable, Sendable {
    public let row: Int
    public let x: Double
    public let centerY: Double
    public let tipY: Double

    public init?(row: Int, rows: Int, x: Double, bend: Double, reduceMotion: Bool) {
        guard (3...8).contains(rows), (0..<rows).contains(row),
              x.isFinite, bend.isFinite else { return nil }
        self.row = row
        self.x = min(1, max(0, x))
        let center = (Double(row) + 0.5) / Double(rows)
        centerY = center
        let boundedBend = min(2, max(-2, bend))
        let offset = reduceMotion ? 0 : boundedBend / 2 * 0.65 / Double(rows)
        tipY = min(1, max(0, center - offset))
    }
}
