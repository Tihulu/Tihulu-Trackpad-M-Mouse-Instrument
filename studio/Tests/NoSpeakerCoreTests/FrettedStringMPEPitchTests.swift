import Foundation
import Testing
@testable import NoSpeakerCore

@Test func frettedMPEBendUsesExactSignedEndpointsAndNeutral() throws {
    let center = try #require(FrettedStringMPEPitch(anchor: 60, semitones: 0, range: 2))
    #expect(center.anchor == 60)
    #expect(center.bendRange == 2)
    #expect(center.bend == 8192)
    #expect(FrettedStringMPEPitch(anchor: 60, semitones: -2, range: 2)?.bend == 0)
    #expect(FrettedStringMPEPitch(anchor: 60, semitones: 2, range: 2)?.bend == 16383)
}

@Test func frettedMPEBendFractionalRangeUsesNegotiatedIntegerRange() throws {
    let pitch = try #require(FrettedStringMPEPitch(anchor: 64, semitones: 2.5, range: 2.5))
    #expect(pitch.bendRange == 3)
    #expect(abs(Double(pitch.bend - 8192) / 8191 * 3 - 2.5) < 0.001)
    #expect(FrettedStringMPEPitch(anchor: 64, semitones: -2.5, range: 2.5)?.bend == 1365)
}

@Test func frettedMPEBendRejectsMalformedAndOutOfRangeValues() {
    #expect(FrettedStringMPEPitch(anchor: 128, semitones: 0, range: 2) == nil)
    #expect(FrettedStringMPEPitch(anchor: 60, semitones: .nan, range: 2) == nil)
    #expect(FrettedStringMPEPitch(anchor: 60, semitones: 3, range: 2) == nil)
    #expect(FrettedStringMPEPitch(anchor: 60, semitones: 0, range: .infinity) == nil)
}

@Test func frettedMPEBendArchiveRequiresExplicitOptIn() throws {
    var layout = StringSurfaceLayout()
    let old = try JSONEncoder().encode(layout)
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: old).mpeStringBend == nil)
    layout.mpeStringBend = true
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: JSONEncoder().encode(layout)) == layout)
}
