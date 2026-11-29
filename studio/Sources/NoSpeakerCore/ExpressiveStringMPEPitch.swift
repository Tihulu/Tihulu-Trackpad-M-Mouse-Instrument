import Foundation

/// Receiver pitch projection for a locked or gliding string. The anchor
/// stays stable across fretless X motion; bend range is constant per layout.
public struct ExpressiveStringMPEPitch: Equatable, Sendable {
    public let anchor: Int
    public let bendRange: Int
    public let bend: Int
    public let pitch: Double

    public init?(layout: StringSurfaceLayout, row: Int, x: Double,
                 fretless: Bool, semitones: Double, response: LocalStringResponse) {
        guard layout.isValid, response.isValid, (0..<layout.rows).contains(row),
              x.isFinite, (0...1).contains(x), semitones.isFinite,
              abs(semitones) <= response.range + 1e-9 else { return nil }
        let y = 1 - (Double(row) + 0.5) / Double(layout.rows)
        let extra = min(response.range, max(-response.range, semitones))
        let base: Double
        let note: Int
        let range: Int
        if fretless {
            guard let cell = layout.continuousCell(x: x, y: y) else { return nil }
            base = cell.pitch
            note = cell.anchor
            range = Int(ceil(Double(cell.bendRange) + response.range))
        } else if layout.isMicrotonal {
            guard let cell = layout.microtonalCell(x: x, y: y) else { return nil }
            base = cell.pitch
            note = cell.anchor
            range = Int(ceil(0.5 + response.range))
        } else {
            guard let cell = layout.cell(x: x, y: y) else { return nil }
            base = Double(cell.note)
            note = cell.note
            range = Int(ceil(response.range))
        }
        let actual = base + extra
        guard (0...127).contains(note), (1...24).contains(range) else { return nil }
        let delta = (actual - Double(note)) / Double(range)
        guard abs(delta) <= 1 + 1e-9 else { return nil }
        let bounded = min(1, max(-1, delta))
        self.anchor = note
        self.bendRange = range
        self.bend = Int((8192 + bounded * (bounded < 0 ? 8192 : 8191)).rounded())
        self.pitch = actual
    }
}
