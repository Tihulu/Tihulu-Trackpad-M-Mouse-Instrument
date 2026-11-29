import Testing
@testable import NoSpeakerCore

@Test func guitarRecommendedGesturesBendInBothDirections() throws {
    let draft = SurfaceGesturePreview.recommended(for: .strings)
    #expect(draft.xAxis == .slide)
    #expect(draft.yAxis == .bend)
    let up = try #require(draft.values(dx: 0, dy: 0.08))
    let down = try #require(draft.values(dx: 0, dy: -0.08))
    #expect(up.bendSemitones > 0.9)
    #expect(down.bendSemitones == -up.bendSemitones)
    #expect(draft.values(dx: 0, dy: 0.005)?.bendSemitones == 0)
    #expect(draft.values(dx: 0, dy: 1)?.bendSemitones == 2)
    #expect(draft.values(dx: 0, dy: -1)?.bendSemitones == -2)
    #expect(SurfaceGesturePreview.recommended(for: .piano).yAxis == .vibrato)
}

@Test func glidePreservesLocalBendAndReanchorsAfterCrossingMargin() throws {
    var state = NaturalSurfaceContact()
    let draft = SurfaceGesturePreview.recommended(for: .strings)
    func point(_ y: Double) throws -> NaturalSurfaceContact.Point {
        try #require(NaturalSurfaceContact.Point(x: 0.5, y: y))
    }
    state.update(try point(0.42), activated: true, layout: .strings, travel: .glide)
    state.update(try point(0.32), activated: true, layout: .strings, travel: .glide)
    #expect(state.aimed == 1)
    #expect(state.held == 2)
    #expect(try #require(draft.values(dx: state.dx, dy: state.dy)).bendSemitones > 1)
    state.update(try point(0.28), activated: true, layout: .strings, travel: .glide)
    #expect(state.held == 1)
    #expect(state.dy == 0)
    state.update(try point(0.35), activated: true, layout: .strings, travel: .glide)
    #expect(state.held == 1)
    #expect(try #require(draft.values(dx: state.dx, dy: state.dy)).bendSemitones < 0)
    state.update(nil, activated: false, layout: .strings, travel: .glide)
    #expect(state.held == nil)
    #expect(draft.values(dx: state.dx, dy: state.dy)?.bendSemitones == 0)
}

@Test func invalidBendResponseRejectsNonfiniteAndInvertedSettings() {
    var draft = SurfaceGesturePreview.recommended(for: .strings)
    draft.bendTravel = .nan
    #expect(draft.values(dx: 0, dy: 0) == nil)
    draft.bendTravel = 0.05
    draft.bendDeadZone = 0.06
    #expect(!draft.isValid)
}
