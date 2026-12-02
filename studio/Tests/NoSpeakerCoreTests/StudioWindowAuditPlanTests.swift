import Testing
@testable import NoSpeakerCore

@Test func windowAuditKeepsPreferredFramesWhenScreenCanFitThem() throws {
    let preferred = [
        StudioWindowAuditSize(width: 900, height: 588),
        StudioWindowAuditSize(width: 1120, height: 788),
        StudioWindowAuditSize(width: 1320, height: 928)
    ]
    let actual = try #require(StudioWindowAuditPlan.frameSizes(preferred: preferred,
        maximum: .init(width: 1440, height: 1000)))
    #expect(actual == preferred)
}

@Test func windowAuditUsesDistinctRealFramesOnShorterDisplay() throws {
    let preferred = [
        StudioWindowAuditSize(width: 900, height: 588),
        StudioWindowAuditSize(width: 1120, height: 788),
        StudioWindowAuditSize(width: 1320, height: 928)
    ]
    let actual = try #require(StudioWindowAuditPlan.frameSizes(preferred: preferred,
        maximum: .init(width: 1400, height: 665)))
    #expect(actual == [.init(width: 900, height: 588), .init(width: 1120, height: 626),
                      .init(width: 1320, height: 665)])
    #expect(Set(actual).count == 3)
    #expect(actual.allSatisfy { $0.height <= 665 && $0.width <= 1400 })
}

@Test func windowAuditNeverPretendsToExerciseMissingSizes() {
    let preferred = StudioWindowAuditPlan.preferredContentSizes
    #expect(StudioWindowAuditPlan.frameSizes(preferred: preferred,
        maximum: .init(width: 880, height: 900)) == nil)
    #expect(StudioWindowAuditPlan.frameSizes(preferred: preferred,
        maximum: .init(width: 1320, height: 580)) == nil)
    #expect(StudioWindowAuditPlan.frameSizes(preferred: [preferred[0], preferred[0], preferred[2]],
        maximum: .init(width: 1400, height: 1000)) == nil)
    #expect(StudioWindowAuditPlan.frameSizes(preferred: preferred,
        maximum: .init(width: Int.max, height: 900)) == nil)
}
