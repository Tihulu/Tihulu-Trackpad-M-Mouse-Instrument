import Testing
@testable import NoSpeakerCore

@Test func standardScaleLockPreservesEveryInScaleMIDIKeyForEveryRoot() throws {
    let intervals=[0,2,4,5,7,9,11]
    for root in 0...127 {
        let map=try #require(PhysicalKeyboardScaleMap.standardLock(intervals:intervals,root:root))
        for note in 0...127 {
            let expected=intervals.contains((note-root+144)%12)
            #expect(map.key(note)?.isMapped==expected)
            if expected {
                #expect(map.memberPitch(note)?.anchor==note)
                #expect(map.memberPitch(note)?.bend==8192)
            }
        }
    }
}
@Test func standardScaleLockMuteBothEdgesAndPreserveVelocity() throws {
    var lock=try #require(PhysicalKeyboardScaleLock(intervals:[0,2,4,5,7,9,11],root:60,channel:3))
    var sent:[SensorCommand]=[]
    let sink:(SensorCommand)->Bool={sent.append($0);return true}
    #expect(lock.note(61,velocity:100,send:sink) == .muted)
    #expect(lock.note(61,velocity:0,send:sink) == .muted)
    #expect(lock.note(60,velocity:95,send:sink) == .delivered)
    #expect(lock.note(60,velocity:70,send:sink) == .ignored)
    #expect(lock.note(60,velocity:0,send:sink) == .delivered)
    #expect(lock.note(60,velocity:0,send:sink) == .ignored)
    #expect(sent == [.init(.init(.note,channel:3,number:60),value:95),.init(.init(.note,channel:3,number:60),value:0)])
}
@Test func standardScaleLockSustainAndRetainedCleanup() throws {
    var lock=try #require(PhysicalKeyboardScaleLock(intervals:[0,3,5,7,10],root:62))
    var sent:[SensorCommand]=[]
    let sink:(SensorCommand)->Bool={sent.append($0);return true}
    _=lock.sustain(64,send:sink)
    _=lock.note(62,velocity:100,send:sink)
    let failedStop=lock.stop(send:{_ in false})
    #expect(!failedStop)
    #expect(lock.pendingCleanup)
    sent.removeAll()
    let cleaned=lock.stop(send:sink)
    #expect(cleaned)
    #expect(sent == [.init(.init(.note,number:62),value:0),.init(.init(.sustain),value:0)])
    #expect(lock.note(62,velocity:90,send:sink) == .retired)
}
@Test func standardScaleLockAmbiguousSendFailureCannotRearm() throws {
    var lock=try #require(PhysicalKeyboardScaleLock(intervals:[0,2,4,7,9],root:60))
    #expect(lock.note(60,velocity:80,send:{_ in false}) == .failed)
    #expect(lock.pendingCleanup)
    let cleaned=lock.stop(send:{_ in true})
    #expect(cleaned)
    #expect(lock.note(60,velocity:80,send:{_ in true}) == .retired)
    #expect(PhysicalKeyboardScaleLock(intervals:[0,0],root:60) == nil)
    #expect(PhysicalKeyboardScaleLock(intervals:[0,2],root:60,channel:16) == nil)
}

@Test func standardScaleUnlockPassesOriginalNotesAndReleasesThem() throws {
    var lock=try #require(PhysicalKeyboardScaleLock(intervals:[0,2,4,7,9],root:60,channel:3,allowOutsideScale:true))
    var sent:[SensorCommand]=[]
    let sink:(SensorCommand)->Bool={sent.append($0);return true}
    let attack=lock.note(61,velocity:95,send:sink)
    #expect(attack == .delivered)
    let release=lock.note(61,velocity:0,send:sink)
    #expect(release == .delivered)
    #expect(sent == [.init(.init(.note,channel:3,number:61),value:95),.init(.init(.note,channel:3,number:61),value:0)])
    let duplicate=lock.note(61,velocity:0,send:sink)
    #expect(duplicate == .ignored)
}

@Test(arguments: PracticeKeyMode.allCases)
func keyboardPlayingModeKeepsMemberAndOutsideNoteOwnershipSeparate(mode: PracticeKeyMode) throws {
    var filter = try #require(PhysicalKeyboardScaleLock(scale: CustomScale(), root: 60, channel: 3, mode: mode))
    var sent: [SensorCommand] = []
    let sink: (SensorCommand) -> Bool = { sent.append($0); return true }
    let member = SensorDestination(.note, channel: 3, number: 60)
    let outside = SensorDestination(.note, channel: 3, number: 61)

    #expect(filter.note(60, velocity: 81, send: sink) == .delivered)
    switch mode {
    case .free, .highlight:
        #expect(filter.output(61) == .originalMIDI(61))
        #expect(filter.note(61, velocity: 99, send: sink) == .delivered)
        #expect(filter.note(60, velocity: 0, send: sink) == .delivered)
        #expect(!filter.isIdle)
        let stopped = filter.stop(send: sink)
        #expect(stopped)
        #expect(sent == [.init(member, value: 81), .init(outside, value: 99),
                         .init(member, value: 0), .init(outside, value: 0)])
    case .locked:
        #expect(filter.output(61) == .muted)
        #expect(filter.note(61, velocity: 99, send: sink) == .muted)
        #expect(filter.note(61, velocity: 0, send: sink) == .muted)
        #expect(filter.note(60, velocity: 0, send: sink) == .delivered)
        let stopped = filter.stop(send: sink)
        #expect(stopped)
        #expect(sent == [.init(member, value: 81), .init(member, value: 0)])
    }
    #expect(filter.isIdle)
}

@Test(arguments: PracticeKeyMode.allCases)
func keyboardPlayingModeRequiresValidScaleAndNeverRetunesPassingNotes(mode: PracticeKeyMode) throws {
    var scale = CustomScale()
    scale.centOffsets = [4: -25]
    if mode == .locked {
        #expect(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: mode) == nil)
    } else {
        var filter = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: mode))
        var sent: [SensorCommand] = []
        let sink: (SensorCommand) -> Bool = { sent.append($0); return true }
        #expect(filter.note(64, velocity: 92, send: sink) == .delivered)
        #expect(filter.note(64, velocity: 0, send: sink) == .delivered)
        let naturalE = SensorDestination(.note, number: 64)
        #expect(sent == [.init(naturalE, value: 92), .init(naturalE, value: 0)])
    }
    scale.centOffsets = [4: 50]
    #expect(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: mode) == nil)
}

@Test func frozenPianoGuideKeepsWorldHighlightsSeparateFromOutput() throws {
    let hicaz = try #require(WorldTuningLibrary.preset(id: "tr.hicaz-a"))
    let expected = [60, 61, 64, 65, 67, 68, 70]
    for mode in PracticeKeyMode.allCases {
        let filter = try #require(PhysicalKeyboardScaleLock(world: hicaz, root: 60, channel: 0, mode: mode))
        let members = (60..<72).filter { filter.guideDisposition($0) == .member }
        #expect(members == (mode == .free ? [] : expected))
        #expect(filter.guideDisposition(62) == (mode == .locked ? .locked : .freeOutside))
        #expect(filter.permits(62) == (mode != .locked))
        #expect(filter.guideDisposition(128) == .unavailable)
    }
    let finite = try #require(WorldTuningLibrary.preset(id: "tr.saba"))
    let highlight = try #require(PhysicalKeyboardScaleLock(world: finite, root: 126, channel: 0, mode: .highlight))
    #expect(highlight.guideMap == nil)
    #expect(highlight.guideDisposition(127) == .freeOutside)
    #expect(PhysicalKeyboardScaleLock(world: finite, root: 126, channel: 0, mode: .locked) == nil)
}

@Test func frozenPianoGuidePreservesExactChordBankUnlocks() throws {
    let scale = CustomScale()
    let policy = try #require(PracticeKeyPolicy(intervals: scale.intervals, root: 60, mode: .locked))
    let unlock = policy.settingException(61, allowed: true, allOctaves: false)
    let filter = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked, overrideToken: unlock))
    #expect(filter.guideDisposition(60) == .member)
    #expect(filter.guideDisposition(61) == .manualUnlock)
    #expect(filter.guideDisposition(73) == .locked)
}

@Test func physicalExactPermissionsOverlayTheChordBankAndFreezeAtStart() throws {
    let scale = CustomScale()
    let policy = try #require(PracticeKeyPolicy(intervals: scale.intervals, root: 60, mode: .locked))
    let chordUnlock = policy.settingException(63, allowed: true, allOctaves: false)
    var draft = [60: false, 61: true, 63: false]
    var filter = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, channel: 4, mode: .locked,
                                                        overrideToken: chordUnlock, keyPermissions: draft))
    draft.removeAll()
    #expect(filter.guideDisposition(60) == .locked)
    #expect(filter.guideDisposition(61) == .manualUnlock)
    #expect(filter.guideDisposition(63) == .locked)
    #expect(filter.guideDisposition(72) == .member)
    #expect(filter.guideDisposition(73) == .locked)
    var wire: [SensorCommand] = []
    func receive(_ value: SensorCommand) -> Bool { wire.append(value); return true }
    #expect(filter.note(60, velocity: 100, send: receive) == .muted)
    #expect(filter.note(61, velocity: 87, send: receive) == .delivered)
    #expect(filter.note(63, velocity: 90, send: receive) == .muted)
    let releasedAll = filter.stop(send: receive)
    #expect(releasedAll)
    #expect(wire == [.init(.init(.note, channel: 4, number: 61), value: 87),
                     .init(.init(.note, channel: 4, number: 61), value: 0)])

    let restored = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked,
                                                         overrideToken: chordUnlock, keyPermissions: draft))
    #expect(restored.guideDisposition(60) == .member)
    #expect(restored.guideDisposition(61) == .locked)
    #expect(restored.guideDisposition(63) == .manualUnlock)
    for mode in [PracticeKeyMode.free, .highlight] {
        let open = try #require(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: mode,
                                                         keyPermissions: [60: false, 61: true]))
        #expect(open.permits(60) && open.permits(61))
        #expect(open.guideDisposition(60) == (mode == .highlight ? .member : .freeOutside))
        #expect(open.guideDisposition(61) == .freeOutside)
    }
    #expect(PhysicalKeyboardScaleLock(scale: scale, root: 60, mode: .locked, keyPermissions: [-1: true]) == nil)
}
