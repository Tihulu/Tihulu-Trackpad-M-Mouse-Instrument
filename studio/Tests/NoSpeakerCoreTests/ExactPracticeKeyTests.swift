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

@Test func explicitPermissionStatesAndScopesMatchActualAdmission() throws {
    let intervals = [0,2,4,5,7,9,11]
    func policy(_ token: String = "", _ mode: PracticeKeyMode = .locked) throws -> PracticeKeyPolicy {
        try #require(.init(intervals: intervals, root: 60, mode: mode, overrideToken: token))
    }
    let base = try policy()
    #expect(base.disposition(60) == .member)
    #expect(base.disposition(61) == .locked)
    #expect(base.disposition(128) == .unavailable)
    let single = try policy(base.settingException(61, allowed:true, allOctaves:false))
    #expect(single.disposition(61) == .manualUnlock && single.disposition(73) == .locked)
    let all = try policy(single.settingException(61, allowed:true, allOctaves:true))
    #expect(all.disposition(61) == .manualUnlock && all.disposition(73) == .manualUnlock)
    let blocked = try policy(all.settingException(61, allowed:false, allOctaves:false))
    #expect(blocked.disposition(61) == .locked && blocked.disposition(73) == .manualUnlock)
    let reopen = try policy(blocked.settingException(61, allowed:true, allOctaves:true))
    #expect(reopen == all)
    let closed = try policy(single.settingException(61, allowed:false, allOctaves:true))
    #expect(closed == base)
    let free = try policy(all.settingException(61, allowed:true, allOctaves:true), .free)
    #expect(free.disposition(61) == .freeOutside)
    #expect(!free.disposition(61).canChangePermission)
    let unchanged = try policy(free.settingException(61, allowed:false, allOctaves:true))
    #expect(unchanged == all)
    let filter = try #require(PhysicalKeyboardScaleLock(intervals:intervals,root:60,overrideToken:blocked.settingException(61,allowed:false,allOctaves:false)))
    for note in -1...128 {
        #expect(blocked.disposition(note).playable == blocked.permits(note))
        #expect(blocked.permits(note) == filter.permits(note))
    }
}

@Test func permissionEditCannotChangeMembersOrUnavailableKeys() throws {
    let policy = try #require(PracticeKeyPolicy(intervals:[0,2,4,5,7,9,11],root:60,mode:.locked))
    for note in [-1,0,60,127,128] {
        if !policy.disposition(note).canChangePermission {
            for scope in [false,true] {
                for allowed in [false,true] {
                    let next = try #require(PracticeKeyPolicy(intervals:[0,2,4,5,7,9,11],root:60,mode:.locked,
                        overrideToken:policy.settingException(note,allowed:allowed,allOctaves:scope)))
                    #expect(next == policy)
                }
            }
        }
    }
}
