import Foundation
import Testing
@testable import NoSpeakerCore

@Test func localStringBendKeepsAcquiredRowAcrossConfiguredTunings() throws {
    for count in 3...8 {
        let layout = StringSurfaceLayout(customOpenNotes: Array(repeating: 48, count: count))
        for row in 0..<count {
            let y = 1 - (Double(row) + 0.5) / Double(count)
            let gesture = try #require(LocalStringBend(y: y, stringCount: count))
            #expect(gesture.row == row)
            #expect(layout.cell(x: 0.5, y: gesture.mappingY)?.string == row)
            #expect(layout.continuousCell(x: 1, y: gesture.mappingY)?.string == row)
            #expect(gesture.semitones(y: y) == 0)
        }
    }
}

@Test func localStringBendBoundsAndNeutralReacquisition() throws {
    let gesture = try #require(LocalStringBend(y: 0.5, stringCount: 6))
    #expect(gesture.semitones(y: 0.505) == 0)
    #expect(gesture.semitones(y: 1) == 2)
    #expect(gesture.semitones(y: 0) == -2)
    #expect(gesture.semitones(y: .nan) == nil)
    #expect(LocalStringBend(y: -1, stringCount: 6) == nil)
    #expect(LocalStringBend(y: 0.5, stringCount: 0) == nil)
    let next = try #require(LocalStringBend(y: 0.9, stringCount: 6))
    #expect(next.row != gesture.row)
    #expect(next.semitones(y: 0.9) == 0)
}

@Test func localStringBendLayoutIsBackwardCompatible() throws {
    var layout = StringSurfaceLayout()
    let previous = try JSONEncoder().encode(layout)
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: previous).localStringBend == nil)
    layout.localStringBend = true
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: JSONEncoder().encode(layout)) == layout)
}
