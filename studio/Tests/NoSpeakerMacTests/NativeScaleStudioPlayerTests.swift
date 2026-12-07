#if os(macOS)
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerStudio

@MainActor
private final class ManualTestOutput {
    var opens = 0
    var closes = 0
    var localNotes = [Double]()
    var bytes = [[UInt8]]()
    var failOn: UInt8?
    lazy var player = NativeScaleStudioPlayer(localPlay: { _, frequency in self.localNotes.append(frequency) }, localMute: { _ in },
        localSuspend: {}, openPort: { self.opens += 1 }, send: { value in
            self.bytes.append(value)
            return self.failOn != value.first
        }, closePort: { self.closes += 1 })
}

@MainActor
@Test func nativeScaleManualDoesNotArmOnLoadAndReleasesBeforeChangingNotes() throws {
    let fixture = ManualTestOutput()
    let player = fixture.player
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: ChordScale.major.intervals, root: 60))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    let d = try #require(ScalePianoKeys.pitch(62, map: map, locked: true))
    let view = UUID(), id = UUID(), other = UUID()
    #expect(fixture.opens == 0 && fixture.bytes.isEmpty && fixture.localNotes.isEmpty)
    player.begin(view, gesture: id, pitch: c, output: .both)
    player.move(view, gesture: id, pitch: c, output: .both)
    player.begin(other, gesture: UUID(), pitch: d, output: .both)
    player.leave(other)
    player.move(view, gesture: id, pitch: d, output: .both)
    player.end(view, gesture: id)
    #expect(fixture.opens == 1)
    #expect(fixture.localNotes == [c.frequency, d.frequency])
    #expect(fixture.bytes.filter { $0[0] & 0xf0 == 0x80 || $0[0] & 0xf0 == 0x90 } == [
        [0x91, 60, 100], [0x81, 60, 0], [0x91, 62, 100], [0x81, 62, 0]
    ])
    #expect(player.current == nil)
    player.stopAll()
    #expect(fixture.closes == 1)
    player.move(view, gesture: id, pitch: d, output: .both)
    #expect(fixture.localNotes.count == 2)
}

@MainActor
@Test func nativeScaleManualClosesOnlyItsMIDIPortAndReclaimsAfterFault() throws {
    let fixture = ManualTestOutput(), id = UUID(), view = UUID()
    let p = fixture.player
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: ChordScale.major.intervals, root: 60))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    p.begin(view, gesture: id, pitch: c, output: .sound)
    #expect(fixture.opens == 0 && fixture.bytes.isEmpty)
    p.leave(view)
    p.begin(view, gesture: id, pitch: c, output: .midi)
    fixture.failOn = 0x81
    p.end(view, gesture: id)
    #expect(p.error != nil && !p.connected && p.current == nil)
    #expect(fixture.closes == 1)
    p.move(view, gesture: id, pitch: c, output: .midi)
    #expect(fixture.opens == 1)
    fixture.failOn = nil
    p.begin(view, gesture: UUID(), pitch: c, output: .midi)
    #expect(fixture.opens == 2 && p.current == c)
    p.stopAll()
    #expect(p.current == nil && p.owner == nil && !p.connected)
}

@MainActor
@Test func nativeScaleManualHoldsTunedChordVoicesAndReleasesPedalTailsIndependently() throws {
    let fixture = ManualTestOutput(), view = UUID(), left = UUID(), right = UUID()
    let p = fixture.player
    let tuning = try #require(MicrotonalKeyboardTuning(degrees: [0, 150, 700], rootMIDI: 60))
    let map = try #require(PhysicalKeyboardScaleMap(tuning: tuning, inputRoot: 60, layout: .allKeys))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    let quarter = try #require(ScalePianoKeys.pitch(61, map: map, locked: true))
    p.begin(view, gesture: left, pitch: c, output: .both)
    p.setSustain(true, owner: view)
    p.end(view, gesture: left)
    p.begin(view, gesture: right, pitch: quarter, output: .both)
    #expect(p.soundingKeys == [60, 61])
    #expect(fixture.bytes.contains([0x91, c.anchor, 100]))
    #expect(fixture.bytes.contains([0x92, quarter.anchor, 100]))
    #expect(fixture.bytes.contains([0xe2, UInt8(quarter.bend & 127), UInt8(quarter.bend >> 7)]))
    #expect(!fixture.bytes.contains { $0[0] & 0xf0 == 0x80 })
    p.setSustain(false, owner: view)
    #expect(p.soundingKeys == [61] && fixture.bytes.contains([0x81, c.anchor, 0]))
    p.leave(view)
    #expect(p.soundingKeys.isEmpty && fixture.bytes.contains([0x82, quarter.anchor, 0]))
    p.move(view, gesture: right, pitch: quarter, output: .both)
    #expect(fixture.localNotes.count == 2)
}

@MainActor
@Test func nativeScaleManualExhaustionKeepsHeldKeysAndCanStealReleasedPedalTails() throws {
    let fixture = ManualTestOutput(), view = UUID()
    let player = fixture.player
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: Array(0...11), root: 60))
    let gestures = (0..<9).map { _ in UUID() }
    player.setSustain(true, owner: view)
    for i in 0..<9 {
        player.begin(view, gesture: gestures[i], pitch: ScalePianoKeys.pitch(60+i, map: map, locked: true), output: .midi)
    }
    #expect(player.soundingKeys == Set(60...67))
    player.end(view, gesture: gestures[1])
    player.end(view, gesture: gestures[8])
    player.begin(view, gesture: UUID(), pitch: ScalePianoKeys.pitch(68, map: map, locked: true), output: .midi)
    #expect(player.soundingKeys == Set([60,62,63,64,65,66,67,68]))
    #expect(fixture.bytes.contains([0x82,61,0]))
    #expect(fixture.bytes.contains([0x92,68,100]))
    player.stopAll()
    #expect(!player.sustain && player.soundingKeys.isEmpty)
}

@MainActor
@Test func movingBetweenStudioWindowsReleasesKeysAndKeepsTheDAWConnection() throws {
    let fixture = ManualTestOutput(), first = UUID(), second = UUID(), gesture = UUID()
    let player = fixture.player
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0, 4, 7], root: 60))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    player.begin(first, gesture: gesture, pitch: c, output: .both)
    player.setSustain(true, owner: first)
    player.releaseInput(second)
    #expect(player.soundingKeys == [60])
    player.releaseInput(first)
    #expect(player.soundingKeys.isEmpty && !player.sustain && player.connected)
    #expect(fixture.bytes.contains([0x81, 60, 0]) && fixture.closes == 0)
    player.move(first, gesture: gesture, pitch: c, output: .both)
    #expect(player.current == nil)
    player.begin(second, gesture: UUID(), pitch: c, output: .midi)
    player.leave(first)
    #expect(player.connected && fixture.opens == 1 && player.owner == second)
    player.leave(second)
    #expect(!player.connected && fixture.closes == 1)
}
#endif
