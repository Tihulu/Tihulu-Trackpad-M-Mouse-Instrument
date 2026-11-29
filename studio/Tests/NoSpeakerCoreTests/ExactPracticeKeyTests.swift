import Testing
@testable import NoSpeakerCore

@Test func exactKeyOverridesTakePrecedenceAndClassActionClearsThem() throws {
    let intervals = [0,2,4,5,7,9,11]
    func policy(_ token: String = "", root: Int = 60) throws -> PracticeKeyPolicy {
        try #require(PracticeKeyPolicy(intervals: intervals, root: root, mode: .locked, overrideToken: token))
    }
    let base = try policy()
    let single = try policy(base.togglingExactException(61))
    #expect(single.permits(61))
    #expect(!single.permits(49) && !single.permits(73))
    #expect(!single.contains(61))
    let all = try policy(single.togglingException(61))
    #expect(all.permits(49) && all.permits(61) && all.permits(73))
    #expect(!all.hasExactOverride(61))
    let blocked = try policy(all.togglingExactException(61))
    #expect(!blocked.permits(61) && blocked.permits(49) && blocked.permits(73))
    #expect(blocked.isClassException(61))
    let restored = try policy(blocked.togglingExactException(61))
    #expect(restored == all)
    let wrongRoot = try policy(base.togglingExactException(61), root: 62)
    #expect(!wrongRoot.isException(61))
    let bad = try policy("0:0,2,4,5,7,9,11|2|61,189")
    #expect(!bad.permits(61))
    #expect(!bad.permits(-1) && !bad.permits(128))
}

@Test func exactKeyUnlockUsesPhysicalFilterOwnedRelease() throws {
    let intervals = [0,2,4,5,7,9,11]
    let policy = try #require(PracticeKeyPolicy(intervals: intervals, root: 60, mode: .locked))
    var filter = try #require(PhysicalKeyboardScaleLock(intervals: intervals, root: 60, overrideToken: policy.togglingExactException(61)))
    var sent = [SensorCommand]()
    let send: (SensorCommand) -> Bool = { sent.append($0); return true }
    let muted = filter.note(73, velocity: 90, send: send)
    #expect(muted == .muted)
    let delivered = filter.note(61, velocity: 90, send: send)
    #expect(delivered == .delivered)
    let duplicate = filter.note(61, velocity: 90, send: send)
    #expect(duplicate == .ignored)
    let stopped = filter.stop(send: send)
    #expect(stopped)
    #expect(sent.count == 2)
    #expect(sent.last == SensorCommand(.init(.note, channel: 0, number: 61), value: 0))
}
