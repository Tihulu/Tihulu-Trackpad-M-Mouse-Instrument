import Testing
@testable import NoSpeakerCore

@Test(arguments: JazzScalePreset.allCases)
func jazzScreenPracticeLockHighlightsWithoutRemapping(preset: JazzScalePreset) throws {
    for root in 60..<72 {
        for mode in PracticeKeyMode.allCases {
            let policy = try #require(PracticeKeyPolicy(intervals: preset.intervals, root: root, mode: mode))
            for note in 0...127 {
                let member = preset.intervals.contains((note - root + 144) % 12)
                #expect(policy.contains(note) == member)
                #expect(policy.permits(note) == (mode != .locked || member))
            }
            #expect(!policy.permits(-1))
            #expect(!policy.permits(128))
        }
    }
}
