import Testing
@testable import NoSpeakerCore

@Test func surfaceGestureLayoutIsIndependentOfAxes() throws {
    var draft = SurfaceGesturePreview()
    for layout in SurfaceGesturePreview.Layout.allCases {
        draft.layout = layout
        draft.pitchMode = .fretless
        let values = try #require(draft.values(dx: 0.125, dy: -0.5))
        #expect(values.slideSemitones == 1.5)
        #expect(values.vibratoDepth == 0.5)
        draft.pitchMode = .fretted
        #expect(draft.values(dx: 0.125, dy: 0)?.slideSemitones == 2)
    }
}

@Test func surfaceGestureSlideAndBendRemainIndependent() throws {
    var draft = SurfaceGesturePreview()
    draft.xAxis = .slide
    draft.yAxis = .bend
    let origin = try #require(draft.values(dx: 0, dy: 0))
    #expect(origin == .init())
    let values = try #require(draft.values(dx: 0.25, dy: 0.25))
    #expect(values.slideSemitones == 3)
    #expect(values.bendSemitones == 0.5)
    #expect(values.pitchSemitones == 3.5)
    draft.animationEnabled = false
    #expect(draft.values(dx: 0.25, dy: 0.25) == values)
}

@Test func surfaceGestureRejectsInvalidAndDuplicateMappings() {
    var draft = SurfaceGesturePreview()
    #expect(draft.values(dx: .nan, dy: 0) == nil)
    #expect(draft.values(dx: 1.01, dy: 0) == nil)
    draft.yAxis = .slide
    #expect(!draft.isValid)
    #expect(draft.values(dx: 0, dy: 0) == nil)
    draft.xyEnabled = false
    #expect(draft.values(dx: 1, dy: -1) == .init())
    draft.bendRange = .infinity
    #expect(!draft.isValid)
}
