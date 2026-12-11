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
    var localControls: [SensorCommand] = []
    var failOn: UInt8?
    func lastBend(_ member: UInt8) -> Int? {
        guard let message = bytes.last(where: { $0[0] == (0xe0 | member) }) else { return nil }
        return Int(message[1]) + 128 * Int(message[2])
    }
    lazy var player = NativeScaleStudioPlayer(localPlay: { _, frequency in self.localNotes.append(frequency) }, localMute: { _ in },
        localSuspend: {}, openPort: { self.opens += 1 }, send: { value in
            self.bytes.append(value)
            return self.failOn != value.first
        }, closePort: { self.closes += 1 }, localControl: { self.localControls.append($0) })
}

@MainActor
@Test func nativeScalePanelUsesExistingToneAndCannotEditAnotherManualOrAnEndedSession() throws {
    let fixture = ManualTestOutput(), view = UUID(), other = UUID(), owner = UUID()
    let player = fixture.player, frozen = fixture.player.panelSession
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0,4,7], root: 60))
    let pitch = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    player.releasePanel(owner, view: view, session: frozen, output: .midi)
    #expect(fixture.opens == 0 && fixture.bytes.isEmpty)
    player.begin(view, gesture: UUID(), pitch: pitch, output: .sound)
    let volume = SensorCommand(.init(.controlChange, number: 7), value: 72)
    #expect(player.sendPanel(volume, owner: owner, view: view, session: frozen, output: .sound))
    #expect(fixture.localNotes == [pitch.frequency] && fixture.localControls.last == volume)
    #expect(fixture.bytes.isEmpty && fixture.opens == 0)
    #expect(!player.sendPanel(.init(.init(.controlChange, number: 74), value: 24), owner: owner, view: view, session: frozen, output: .sound))
    #expect(!player.sendPanel(volume, owner: UUID(), view: other, session: frozen, output: .sound))
    player.leave(view)
    #expect(!player.sendPanel(volume, owner: owner, view: view, session: frozen, output: .midi))
    #expect(fixture.opens == 0)
}

@MainActor
@Test func nativeScalePanelSpringRestoresEachMicrotonalMemberAndSustainLayers() throws {
    let fixture = ManualTestOutput(), view = UUID(), owner = UUID(), left = UUID(), right = UUID()
    let player = fixture.player, frozen = fixture.player.panelSession
    let tuning = try #require(MicrotonalKeyboardTuning(degrees: [0,150,700], rootMIDI: 60))
    let map = try #require(PhysicalKeyboardScaleMap(tuning: tuning, inputRoot: 60, layout: .allKeys))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    let quarter = try #require(ScalePianoKeys.pitch(61, map: map, locked: true))
    player.begin(view, gesture: left, pitch: c, output: .both)
    player.begin(view, gesture: right, pitch: quarter, output: .both)
    #expect(player.sendPanel(.init(.init(.pitchBend), value: 12000), owner: owner, view: view, session: frozen, output: .both))
    #expect(player.sendPanel(.init(.init(.pitchBend), value: 8192), owner: owner, view: view, session: frozen, output: .both, release: true))
    let restored = fixture.bytes.suffix(8)
    #expect(restored.contains([0xe1,UInt8(c.bend & 127),UInt8(c.bend >> 7)]))
    #expect(restored.contains([0xe2,UInt8(quarter.bend & 127),UInt8(quarter.bend >> 7)]))
    #expect(fixture.localNotes.count == 2)
    player.setSustain(true, owner: view)
    #expect(player.sendPanel(.init(.init(.sustain), value: 127), owner: owner, view: view, session: frozen, output: .both))
    player.end(view, gesture: left)
    player.end(view, gesture: right)
    player.setSustain(false, owner: view)
    #expect(player.soundingKeys == [60,61])
    player.releasePanel(owner, view: view, session: frozen, output: .both)
    #expect(!player.sustain && player.soundingKeys.isEmpty)
    #expect(!fixture.bytes.contains { $0[0] & 0xf0 == 0xb0 && $0[1] == 64 })
    player.leave(view)
}

@MainActor
@Test func nativeScaleWheelMatchesTheMacAndEveryMemberAtBothLimits() throws {
    let fixture = ManualTestOutput(), view = UUID(), owner = UUID(), left = UUID(), right = UUID()
    let player = fixture.player, session = player.panelSession
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0,4,7], root: 60))
    let low = try #require(ScalePianoKeys.pitch(60, map: map, locked: true, edit: .init(cents: -50, enabled: true)))
    let high = try #require(ScalePianoKeys.pitch(64, map: map, locked: true, edit: .init(cents: 40, enabled: true)))
    player.begin(view, gesture: left, pitch: low, output: .both)
    player.begin(view, gesture: right, pitch: high, output: .both)
    player.setSustain(true, owner: view)
    player.end(view, gesture: right)
    for (raw, expectedCents) in [(0, -150.0), (8192, 0.0), (16383, 160.0)] {
        #expect(player.sendPanel(.init(.init(.pitchBend), value: raw), owner: owner, view: view, session: session, output: .both))
        let local = try #require(fixture.localControls.last)
        let offset = 200 * MIDIPitchBend.displacement(for: local.value)
        #expect(abs(offset - expectedCents) < 0.013)
        for (member, pitch) in [(UInt8(1), low), (UInt8(2), high)] {
            let wire = try #require(fixture.lastBend(member))
            let midi = 200 * MIDIPitchBend.displacement(for: wire)
            #expect(abs(midi - pitch.cents - offset) < 0.013)
        }
    }
    #expect(fixture.bytes.filter { $0[0] & 0xf0 == 0x90 }.count == 2)
    #expect(!fixture.bytes.contains { $0[0] & 0xf0 == 0x80 })
    let beforeLift = fixture.bytes.count
    player.setSustain(false, owner: view)
    // Removing the limiting voice must not jump to a wider interval.
    #expect(player.sendPanel(.init(.init(.pitchBend), value: 16000), owner: owner, view: view, session: session, output: .both))
    let held = try #require(fixture.localControls.last)
    #expect(abs(200 * MIDIPitchBend.displacement(for: held.value) - 160) < 0.013)
    player.releasePanel(owner, view: view, session: session, output: .both)
    #expect(fixture.lastBend(1) == low.bend)
    #expect(player.sendPanel(.init(.init(.pitchBend), value: 16383), owner: owner, view: view, session: session, output: .both))
    #expect(fixture.localControls.last?.value == 16383)
    #expect(!fixture.bytes.dropFirst(beforeLift).contains { $0[0] == 0xe2 })
    player.stopAll()
}

@MainActor
@Test func nativeScaleWheelHeldBeforeAttackAndRetargetProtectsTheOldRelease() throws {
    let fixture = ManualTestOutput(), view = UUID(), owner = UUID(), id = UUID(), second = UUID()
    let player = fixture.player, session = player.panelSession
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0,4,7], root: 60))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    let low = try #require(ScalePianoKeys.pitch(64, map: map, locked: true, edit: .init(cents: -50, enabled: true)))
    #expect(player.sendPanel(.init(.init(.pitchBend), value: 0), owner: owner, view: view, session: session, output: .both))
    player.begin(view, gesture: id, pitch: c, output: .both)
    #expect(fixture.lastBend(1) == 0)
    player.begin(view, gesture: second, pitch: low, output: .both)
    #expect(fixture.localControls.last?.value == 2048)
    #expect(fixture.lastBend(1) == 2048)
    #expect(fixture.lastBend(2) == 0)
    let index = fixture.bytes.count
    player.move(view, gesture: second, pitch: c, output: .both)
    let transfer = Array(fixture.bytes.dropFirst(index))
    #expect(transfer.first == [0x82, low.anchor, 0])
    #expect(!transfer.contains { $0[0] == 0xe2 })
    #expect(transfer.last == [0x93, c.anchor, 100])
    #expect(fixture.lastBend(3) == 2048)
    player.end(view, gesture: second)
    #expect(player.soundingKeys == [60])
    player.releasePanel(owner, view: view, session: session, output: .both)
    #expect(fixture.lastBend(1) == 8192)
    #expect(fixture.lastBend(2) == 0)
    #expect(fixture.lastBend(3) == 2048)
    player.stopAll()
}

@MainActor
@Test func nativeScaleSoundOnlyRetainsFullWheelAndMIDIFaultClearsTheLimit() throws {
    let fixture = ManualTestOutput(), view = UUID(), owner = UUID()
    let player = fixture.player
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0,4,7], root: 60))
    let low = try #require(ScalePianoKeys.pitch(64, map: map, locked: true, edit: .init(cents: -50, enabled: true)))
    let command = SensorCommand(.init(.pitchBend), value: 0)
    player.begin(view, gesture: UUID(), pitch: low, output: .sound)
    #expect(player.sendPanel(command, owner: owner, view: view, session: player.panelSession, output: .sound))
    #expect(fixture.localControls.last?.value == 0)
    #expect(fixture.bytes.isEmpty)
    player.stopAll()
    player.begin(view, gesture: UUID(), pitch: low, output: .midi)
    let session = player.panelSession
    fixture.failOn = 0xe1
    #expect(!player.sendPanel(command, owner: owner, view: view, session: session, output: .midi))
    #expect(player.panelSession != session && player.soundingKeys.isEmpty && !player.connected)
    fixture.failOn = nil
    player.begin(view, gesture: UUID(), pitch: ScalePianoKeys.pitch(60, map: map, locked: true), output: .midi)
    #expect(player.sendPanel(command, owner: owner, view: view, session: player.panelSession, output: .midi))
    #expect(fixture.lastBend(1) == 0)
    player.stopAll()
}

@MainActor
@Test func nativeScaleBoundsRetireHeldKeysAndCompareExactFractionalPitch() throws {
    let fixture = ManualTestOutput(), view = UUID(), gesture = UUID(), player = fixture.player
    let frozen = player.panelSession
    let tuning = try #require(MicrotonalKeyboardTuning(degrees: [0,150,700], rootMIDI: 60))
    let map = try #require(PhysicalKeyboardScaleMap(tuning: tuning, inputRoot: 60, layout: .allKeys))
    let c = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    let quarter = try #require(ScalePianoKeys.pitch(61, map: map, locked: true))
    player.begin(view, gesture: gesture, pitch: quarter, output: .midi)
    let range = try #require(MIDIPanelNoteRange(low: 60, high: 61))
    #expect(player.setPanelRange(range, view: view, session: frozen))
    #expect(player.soundingKeys.isEmpty && fixture.bytes.contains([0x81, quarter.anchor, 0]))
    #expect(player.accepts(c) && !player.accepts(quarter))
    player.move(view, gesture: gesture, pitch: c, output: .midi)
    #expect(player.current == nil)
    player.begin(view, gesture: UUID(), pitch: quarter, output: .midi)
    #expect(player.current == nil)
    player.begin(view, gesture: UUID(), pitch: c, output: .midi)
    #expect(player.current == c)
    player.leave(view)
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
