import Foundation
import Testing
@testable import NoSpeakerCore

@Test func screenPracticeExceptionsDoNotChangeMembership() throws {
    let p = try #require(PracticeKeyPolicy(intervals: [0,2,4,5,7,9,11], root: 60, mode: .locked))
    let token = p.togglingException(61)
    for root in [48,60,72] {
        let q = try #require(PracticeKeyPolicy(intervals: [0,2,4,5,7,9,11], root: root, mode: .locked, overrideToken: token))
        #expect(q.permits(61) && q.permits(73) && !q.contains(61))
        #expect(!q.permits(63) && !q.permits(-1) && !q.permits(128))
        #expect(q.togglingException(61) == p.togglingException(60))
    }
    let different = try #require(PracticeKeyPolicy(intervals: [0,2,4,5,7,9,11], root: 62, mode: .locked, overrideToken: token))
    #expect(!different.isException(61))
    let corrupt = try #require(PracticeKeyPolicy(intervals: [0,2,4,5,7,9,11], root: 60, mode: .locked, overrideToken: "0:0,2,4,5,7,9,11|-1"))
    #expect(!corrupt.permits(61))
}

@Test func savedPracticeScaleRoundTripAndInvalidData() throws {
    var scale = CustomScale()
    scale.name = "My microtonal scale"
    scale.centOffsets = [2: -20]
    let entry = SavedPracticeScale(scale: scale, root: 62, favorite: true)
    let data = try #require(PracticeScaleLibrary.encode([entry]))
    #expect(PracticeScaleLibrary.decode(data) == [entry])
    #expect(PracticeScaleLibrary.encode([entry, entry]) == nil)
    #expect(PracticeScaleLibrary.decode(Data("bad".utf8)) == nil)
    #expect(PracticeScaleLibrary.encode([SavedPracticeScale(scale: scale, root: 128)]) == nil)
}
