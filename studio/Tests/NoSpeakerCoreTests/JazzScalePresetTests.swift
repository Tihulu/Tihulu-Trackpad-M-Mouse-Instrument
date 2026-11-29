import Testing
@testable import NoSpeakerCore

@Test func jazzPresetsAreValidAndPreserveExactIntervals() {
    #expect(JazzScalePreset.allCases.count == 17)
    #expect(JazzScalePreset.altered.intervals == [0,1,3,4,6,8,10])
    #expect(JazzScalePreset.bebopDominant.intervals == [0,2,4,5,7,9,10,11])
    #expect(JazzScalePreset.diminishedHalfWhole.intervals == [0,1,3,4,6,7,9,10])
    #expect(JazzScalePreset.diminishedWholeHalf.intervals == [0,2,3,5,6,8,9,11])
    for preset in JazzScalePreset.allCases {
        #expect(preset.scale.isValid)
        #expect(!preset.scale.isMicrotonal)
        #expect(preset.scale.degreeCents == preset.intervals.map { $0 * 100 })
    }
}

@Test(arguments: JazzScalePreset.allCases)
func jazzScaleLockAcrossEveryTonicAndMIDIKey(preset: JazzScalePreset) throws {
    for root in 60..<72 {
        let locked = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: preset.intervals, root: root))
        let unlocked = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: preset.intervals, root: root, allowOutsideScale: true))
        for note in 0...127 {
            let inside = preset.intervals.contains((note - root + 144) % 12)
            #expect(locked.key(note)?.isMapped == inside)
            if inside { #expect(locked.output(note) == unlocked.output(note)) }
            else {
                #expect(locked.output(note) == .muted)
                #expect(unlocked.output(note) == .originalMIDI(note))
            }
        }
        var bank = ChordBank()
        bank.root = root
        bank.customScale = preset.scale
        #expect(bank.isValid)
        for index in 0..<ChordBank.padCount {
            let pad = try #require(bank.pad(at: index))
            #expect(pad.notes.allSatisfy { preset.intervals.contains(($0 - root + 144) % 12) })
        }
    }
}

@Test func jazzLockFiltersActualInjectedNoteEventsAndAllowsExplicitUnlock() throws {
    let scale = JazzScalePreset.lydianDominant
    var locked = try #require(PhysicalKeyboardScaleLock(intervals: scale.intervals, root: 60))
    var free = try #require(PhysicalKeyboardScaleLock(intervals: scale.intervals, root: 60, allowOutsideScale: true))
    var sent: [SensorCommand] = []
    let muted = locked.note(65, velocity: 90, send: { sent.append($0); return true })
    #expect(muted == .muted)
    #expect(sent.isEmpty)
    let inScale = locked.note(66, velocity: 90, send: { sent.append($0); return true })
    let release = locked.note(66, velocity: 0, send: { sent.append($0); return true })
    let outside = free.note(65, velocity: 90, send: { sent.append($0); return true })
    #expect(inScale == .delivered)
    #expect(release == .delivered)
    #expect(outside == .delivered)
    #expect(sent.map { $0.destination.number } == [66,66,65])
    #expect(sent.map(\.value) == [90,0,90])
}
