import Testing
@testable import NoSpeakerCore

@Test func pianoOctaveLayoutHasCorrectPhysicalOrderAndBounds() throws {
    for start in stride(from: 0, through: 120, by: 12) {
        let layout = try #require(PianoOctaveLayout(start: start))
        #expect(layout.keys.count == 12)
        #expect(layout.keys.filter { !$0.isBlack }.map { $0.note-start } == [0,2,4,5,7,9,11])
        #expect(layout.keys.filter { $0.isBlack }.map { $0.note-start } == [1,3,6,8,10])
        #expect(layout.keys.allSatisfy { $0.x >= 0 && $0.x+$0.width <= 1.000001 })
        #expect(layout.keys.filter { $0.available }.count == (start == 120 ? 8 : 12))
        #expect(layout.keys.filter { $0.isBlack }.allSatisfy { $0.height < 1 && $0.width < 1.0/7 })
    }
    #expect(PianoOctaveLayout(start: -12) == nil)
    #expect(PianoOctaveLayout(start: 61) == nil)
    #expect(PianoOctaveLayout(start: 132) == nil)
}

@Test func pianoRangePreservesEveryConfiguredNoteAndHitPrecedence() throws {
    for low in 0...126 {
        for count in 2...min(25,128-low) {
            let layout=try #require(PianoRangeLayout(low:low,count:count))
            #expect(layout.keys.map(\.note).sorted() == Array(low..<(low+count)))
            #expect(layout.keys.allSatisfy { $0.x >= 0 && $0.x+$0.width <= 1.000001 })
            for key in layout.keys {
                let y=key.isBlack ? 0.2 : 0.9
                #expect(layout.note(x:key.x+key.width/2,y:y) == key.note)
            }
        }
    }
    let layout=try #require(PianoRangeLayout(low:60,count:13))
    #expect(layout.note(x:.nan,y:0.5) == nil)
    #expect(layout.note(x:0.5,y:1.01) == nil)
    #expect(PianoRangeLayout(low:127,count:2) == nil)
    #expect(PianoRangeLayout(low:60,count:26) == nil)
}
