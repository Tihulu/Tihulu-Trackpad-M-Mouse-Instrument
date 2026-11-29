import Testing
import Foundation
@testable import NoSpeakerCore

@Test func liveGlideBendsLocallyAndReanchorsBothDirections() throws {
    let start = try #require(LocalStringBend(y: 0.58, stringCount: 6))
    #expect(start.row == 2)
    let near = try #require(start.advancing(y: 0.49, glide: true))
    #expect(near == start)
    #expect(try #require(near.semitones(y: 0.49)) < 0)
    let down = try #require(near.advancing(y: 0.44, glide: true))
    #expect(down.row == 3)
    #expect(down.semitones(y: 0.44) == 0)
    let up = try #require(down.advancing(y: 0.75, glide: true))
    #expect(up.row == 1)
    #expect(up.semitones(y: 0.75) == 0)
    #expect(start.advancing(y: 0, glide: false) == start)
    #expect(start.advancing(y: .nan, glide: true) == nil)
}

@Test func liveGlideKeepsIndependentFingerOriginsAndSupportsAllStringCounts() throws {
    for count in 3...8 {
        let a = try #require(LocalStringBend(y: 0.9, stringCount: count))
        let b = try #require(LocalStringBend(y: 0.1, stringCount: count))
        let moved = try #require(a.advancing(y: 0.05, glide: true))
        #expect(moved.row == count - 1)
        #expect(moved.semitones(y: 0.05) == 0)
        #expect(b.semitones(y: 0.1) == 0)
        #expect(b.originY == 0.1)
    }
}

@Test func liveGlideSavedLayoutIsOptIn() throws {
    var layout = StringSurfaceLayout()
    let old = try JSONEncoder().encode(layout)
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: old).localStringGlide == nil)
    layout.localStringBend = true
    layout.localStringGlide = true
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: JSONEncoder().encode(layout)) == layout)
}
