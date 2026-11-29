import Foundation
import Testing
@testable import NoSpeakerCore

@Test func localStringResponsePreservesOriginalDefaultAndOffersDistinctProfiles() throws {
    let gesture = try #require(LocalStringBend(y: 0.5, stringCount: 6))
    let standard = try #require(gesture.semitones(y: 0.55))
    let sensitive = try #require(gesture.semitones(y: 0.55, response: .sensitive))
    let controlled = try #require(gesture.semitones(y: 0.55, response: .controlled))
    #expect(standard == gesture.semitones(y: 0.55, response: .standard))
    #expect(sensitive > standard)
    #expect(standard > controlled)
    #expect(abs(standard - 2 * (0.3 - 0.06) / 0.94) < 1e-10)
    #expect(gesture.semitones(y: 0.5, response: .sensitive) == 0)
}

@Test func localStringResponseRejectsMalformedValuesAndBoundsBothDirections() {
    let response = LocalStringResponse(range: 7, travel: 0.5, deadZone: 0.1)
    #expect(response.isValid)
    #expect(response.semitones(distanceInRows: 0.05) == 0)
    #expect(response.semitones(distanceInRows: 10) == 7)
    #expect(response.semitones(distanceInRows: -10) == -7)
    #expect(response.semitones(distanceInRows: .nan) == nil)
    #expect(!LocalStringResponse(range: .infinity).isValid)
    #expect(!LocalStringResponse(travel: 0).isValid)
    #expect(!LocalStringResponse(deadZone: 0.4).isValid)
    #expect(!LocalStringResponse(glideMargin: -1).isValid)
}

@Test func localStringResponseGlideMarginChangesAcquisitionNotExistingOrigin() throws {
    let start = try #require(LocalStringBend(y: 0.58, stringCount: 6))
    let quick = LocalStringResponse(glideMargin: 0)
    let steady = LocalStringResponse(glideMargin: 0.45)
    let crossed = try #require(start.advancing(y: 0.48, glide: true, response: quick))
    #expect(crossed.row == 3)
    #expect(crossed.semitones(y: 0.48, response: quick) == 0)
    #expect(start.advancing(y: 0.48, glide: true, response: steady) == start)
    #expect(start.advancing(y: 0.48, glide: false, response: quick) == start)
}

@Test func localStringResponseArchiveAndVisualRangeAreConsistent() throws {
    var layout = StringSurfaceLayout()
    let old = try JSONEncoder().encode(layout)
    let restored = try JSONDecoder().decode(StringSurfaceLayout.self, from: old)
    #expect(restored.localStringResponse == nil)
    #expect(restored.effectiveLocalStringResponse == .standard)
    layout.localStringResponse = .sensitive
    #expect(try JSONDecoder().decode(StringSurfaceLayout.self, from: JSONEncoder().encode(layout)) == layout)
    let a = LiveStringBendFeedback(row: 2, rows: 6, x: 0.5, bend: 1, reduceMotion: false, range: 2)
    let b = LiveStringBendFeedback(row: 2, rows: 6, x: 0.5, bend: 6, reduceMotion: false, range: 12)
    #expect(a == b)
    #expect(LiveStringBendFeedback(row: 2, rows: 6, x: 0.5, bend: 1, reduceMotion: false, range: 0) == nil)
}
