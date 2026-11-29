import Foundation

/// Local haptic string response, expressed in fractions of one string spacing.
/// Explicit validation prevents malformed saved settings from entering playback.
public struct LocalStringResponse: Codable, Equatable, Sendable {
    public var range: Double
    public var travel: Double
    public var deadZone: Double
    public var glideMargin: Double

    public init(range: Double = 2, travel: Double = 1, deadZone: Double = 0.06,
                glideMargin: Double = 0.21) {
        self.range = range
        self.travel = travel
        self.deadZone = deadZone
        self.glideMargin = glideMargin
    }

    public var isValid: Bool {
        range.isFinite && (0.5...12).contains(range) &&
        travel.isFinite && (0.25...2).contains(travel) &&
        deadZone.isFinite && (0...0.2).contains(deadZone) && deadZone < travel &&
        glideMargin.isFinite && (0...0.45).contains(glideMargin)
    }

    public static let standard = Self()
    public static let sensitive = Self(range: 2, travel: 0.5, deadZone: 0.03, glideMargin: 0.25)
    public static let controlled = Self(range: 2, travel: 1.5, deadZone: 0.12, glideMargin: 0.35)

    public func semitones(distanceInRows: Double) -> Double? {
        guard isValid, distanceInRows.isFinite else { return nil }
        let magnitude = min(1, max(0, (abs(distanceInRows) - deadZone) / (travel - deadZone)))
        return (distanceInRows < 0 ? -magnitude : magnitude) * range
    }
}
