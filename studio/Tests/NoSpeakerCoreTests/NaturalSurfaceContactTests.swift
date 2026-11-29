import Testing
@testable import NoSpeakerCore

@Test func naturalStringCentersMatchLiveStringRows() throws {
    let strings = StringSurfaceLayout()
    for row in 0..<6 {
        let y = try #require(NaturalSurfaceContact.stringCenter(row))
        let p = try #require(NaturalSurfaceContact.Point(x: 0.5, y: y))
        #expect(NaturalSurfaceContact.hit(p, layout: .strings) == row)
        #expect(strings.cell(x: p.x, y: 1-p.y)?.string == row)
    }
}

@Test func naturalStringLockBendsUntilReleaseAndReacquires() throws {
    var state = NaturalSurfaceContact()
    let first = try #require(NaturalSurfaceContact.Point(x: 0.5, y: 0.42))
    let upper = try #require(NaturalSurfaceContact.Point(x: 0.5, y: 0.1))
    state.update(first, activated: true, layout: .strings, travel: .lock)
    #expect(state.held == 2)
    state.update(upper, activated: true, layout: .strings, travel: .lock)
    #expect(state.aimed == 0)
    #expect(state.held == 2)
    #expect(state.dy > 0)
    state.update(upper, activated: false, layout: .strings, travel: .lock)
    #expect(state.held == nil)
    #expect(state.dy == 0)
    state.update(upper, activated: true, layout: .strings, travel: .lock)
    #expect(state.held == 0)
    #expect(state.dy == 0)
}

@Test func naturalStringGlideCrossesBothDirectionsWithoutInheritedBend() throws {
    var state = NaturalSurfaceContact()
    for y in [0.5, 0.1, 0.9] {
        let point = try #require(NaturalSurfaceContact.Point(x: 0.5, y: y))
        state.update(point, activated: true, layout: .strings, travel: .glide)
        #expect(state.held == NaturalSurfaceContact.hit(point, layout: .strings))
        #expect(state.dy == 0)
    }
    state.update(nil, activated: true, layout: .strings, travel: .glide)
    #expect(state == .init())
}

@Test func naturalSurfaceAimDoesNotPlayAcrossEveryLayout() throws {
    let point = try #require(NaturalSurfaceContact.Point(x: 0.14, y: 0.2))
    for layout in SurfaceGesturePreview.Layout.allCases {
        var state = NaturalSurfaceContact()
        state.update(point, activated: false, layout: layout, travel: .lock)
        #expect(state.aimed != nil)
        #expect(state.held == nil)
        state.update(point, activated: true, layout: layout, travel: .lock)
        #expect(state.held == state.aimed)
        state.update(point, activated: false, layout: layout, travel: .lock)
        #expect(state.held == nil)
        #expect(state.dx == 0)
    }
    #expect(NaturalSurfaceContact.hit(point, layout: .piano) == 1)
    #expect(NaturalSurfaceContact.Point(x: .nan, y: 0) == nil)
}
