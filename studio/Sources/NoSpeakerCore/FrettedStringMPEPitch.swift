import Foundation

/// Explicit fretted-string MPE pitch. A fret is the note anchor; vertical
/// bend changes only the member channel. No receiver or channel allocation.
public struct FrettedStringMPEPitch: Equatable, Sendable {
    public let anchor: Int
    public let bendRange: Int
    public let bend: Int

    public init?(anchor: Int, semitones: Double, range: Double) {
        guard (0...127).contains(anchor), range.isFinite, (0.5...12).contains(range),
              semitones.isFinite, abs(semitones) <= range + 1e-9 else { return nil }
        self.anchor = anchor
        bendRange = Int(ceil(range))
        let delta = min(range, max(-range, semitones)) / Double(bendRange)
        bend = Int((8192 + delta * (delta < 0 ? 8192 : 8191)).rounded())
    }
}
