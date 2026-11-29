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

/// Compact contiguous MIDI range, including non-C starts and partial octaves.
/// The same normalized rectangles define drawing and point lookup.
/// No note is added or substituted to fill an edge.
public struct PianoRangeLayout: Sendable {
    public let keys: [PianoOctaveLayout.Key]
    public init?(low: Int, count: Int) {
        guard (0...127).contains(low), (2...25).contains(count), count <= 128-low else { return nil }
        let high = low + count - 1
        let first = (low/12)*12
        let last = (high/12)*12
        let raw = stride(from:first,through:last,by:12).flatMap { start in
            (PianoOctaveLayout(start:start)?.keys ?? []).filter { (low...high).contains($0.note) }.map { key in
                PianoOctaveLayout.Key(note:key.note,isBlack:key.isBlack,
                    x:key.x+Double(start/12),width:key.width,height:key.height)
            }
        }
        guard let left=raw.map(\.x).min(),let right=raw.map({$0.x+$0.width}).max(),right>left else{return nil}
        keys=raw.map { .init(note:$0.note,isBlack:$0.isBlack,x:($0.x-left)/(right-left),
                            width:$0.width/(right-left),height:$0.height) }
            .sorted { $0.isBlack == $1.isBlack ? $0.note < $1.note : !$0.isBlack }
    }
    /// Black keys take precedence where rectangles overlap. A disabled or
    /// unassigned black key must be handled by the caller, never fall through.
    public func note(x: Double,y: Double) -> Int? {
        guard x.isFinite,y.isFinite,(0...1).contains(x),(0...1).contains(y) else{return nil}
        return keys.reversed().first { x >= $0.x && (x < $0.x+$0.width || (x == 1 && $0.x+$0.width >= 1-1e-12)) && y <= $0.height }?.note
    }
}
