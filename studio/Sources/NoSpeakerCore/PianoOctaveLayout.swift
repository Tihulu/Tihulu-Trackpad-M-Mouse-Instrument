/// One octave of ordinary physical piano keys. Geometry is normalized to
/// seven white keys. Accidentals overlap the white-key boundaries.
public struct PianoOctaveLayout: Sendable {
    public struct Key: Equatable, Identifiable, Sendable {
        public let note: Int
        public let isBlack: Bool
        public let x: Double
        public let width: Double
        public let height: Double
        public var id: Int { note }
        public var available: Bool { (0...127).contains(note) }
    }
    public let keys: [Key]
    public init?(start: Int) {
        guard (0...120).contains(start), start % 12 == 0 else { return nil }
        let white = [0,2,4,5,7,9,11].enumerated().map { index, offset in
            Key(note: start + offset, isBlack: false, x: Double(index)/7, width: 1.0/7, height: 1)
        }
        let black = [(1,1),(3,2),(6,4),(8,5),(10,6)].map { offset, boundary in
            Key(note: start + offset, isBlack: true, x: (Double(boundary)-0.32)/7, width: 0.64/7, height: 0.63)
        }
        keys = white + black
    }
}
