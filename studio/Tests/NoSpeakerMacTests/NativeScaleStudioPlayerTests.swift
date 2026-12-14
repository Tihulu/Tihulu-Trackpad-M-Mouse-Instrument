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
    var selectedSounds: [String] = []
    var muted: [Int] = []
    var suspended = 0
    var preferences: UserDefaults?
    var failOn: UInt8?
    func lastBend(_ member: UInt8) -> Int? {
        guard let message = bytes.last(where: { $0[0] == (0xe0 | member) }) else { return nil }
        return Int(message[1]) + 128 * Int(message[2])
    }
    lazy var player = NativeScaleStudioPlayer(localPlay: { _, frequency in self.localNotes.append(frequency) }, localMute: { self.muted.append($0) },
        localSuspend: { self.suspended += 1 }, openPort: { self.opens += 1 }, send: { value in
            self.bytes.append(value)
            return self.failOn != value.first
        }, closePort: { self.closes += 1 }, localControl: { self.localControls.append($0) },
        preferences: preferences, localSelectSound: { self.selectedSounds.append($0) })
}

@Test func nativeScaleRecordedKanunDecodesEveryShippedFLACWithoutOpeningAudioHardware() throws {
    let studio = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent()
    let directory = studio.appendingPathComponent("Resources/scale-piano", isDirectory: true)
    let references = ScaleSoundBank.references(for: "kanun")
    let samples = try ScaleStudioSampleLoader.load(bank: "kanun", directory: directory)
    let patch = try #require(ScaleSoundBank.patch(id: "kanun-sampled"))
    #expect(samples.count == 18 && samples.count == references.count)
    for (sample, reference) in zip(samples, references) {
        #expect(sample.midi == reference.midi && sample.sampleRate > 0)
        #expect(sample.frames.allSatisfy { $0.isFinite } && sample.frames.contains { $0 != 0 })
        var voice = try ScaleSoundVoice(patch: patch, frequency: 440 * pow(2, (reference.midi - 69) / 12),
                                       sampleRate: 48_000, recording: sample)
        var peak: Float = 0
        var finite = true
        for _ in 0..<14_400 {
            let value = voice.nextSample()
            finite = finite && value.isFinite
            peak = max(peak, abs(value))
        }
        #expect(finite && peak > 0.00001 && peak < 1, "Decoded recording did not play: \(reference.file)")
        voice.release()
        for _ in 0..<9600 { _ = voice.nextSample() }
        #expect(!voice.isActive)
    }
    #expect(throws: ScaleStudioSampleLoader.Failure.self) {
        try ScaleStudioSampleLoader.load(bank: "kanun", directory: directory.appendingPathComponent("missing-bank"))
    }
    #expect(throws: ScaleStudioSampleLoader.Failure.self) {
        try ScaleStudioSampleLoader.load(bank: "unknown-bank", directory: directory)
    }
}

@MainActor
@Test func nativeScaleSoundSelectionRestoresStableIDWithoutOpeningAudioOrMIDI() throws {
    let suite = "ScaleSoundTests-" + UUID().uuidString
    let preferences = try #require(UserDefaults(suiteName: suite))
    defer { preferences.removePersistentDomain(forName: suite) }
    let range = try #require(MIDIPanelNoteRange(low: 48, high: 84))
    preferences.set(try JSONEncoder().encode(range), forKey: "TIHULU.scaleManual.noteRange.v1")
    preferences.set("glass-pad", forKey: "TIHULU.scaleManual.sound.v1")
    let fixture = ManualTestOutput()
    fixture.preferences = preferences
    let player = fixture.player
    #expect(player.soundID == "glass-pad" && fixture.selectedSounds == ["glass-pad"])
    #expect(player.panelNoteRange == range)
    #expect(fixture.opens == 0 && fixture.bytes.isEmpty && fixture.localNotes.isEmpty && fixture.suspended == 0)
    #expect(player.selectSound("kanun-sampled", owner: UUID(), session: player.panelSession))
    #expect(preferences.string(forKey: "TIHULU.scaleManual.sound.v1") == "kanun-sampled")
    #expect(player.panelNoteRange == range && fixture.opens == 0 && fixture.localNotes.isEmpty)
    let restored = ManualTestOutput()
    restored.preferences = preferences
    #expect(restored.player.soundID == "kanun-sampled")
    preferences.set("deleted-or-malformed", forKey: "TIHULU.scaleManual.sound.v1")
    let invalid = ManualTestOutput()
    invalid.preferences = preferences
    #expect(invalid.player.soundID == ScaleSoundBank.defaultID)
    #expect(invalid.opens == 0 && invalid.bytes.isEmpty && invalid.localNotes.isEmpty)
}

@MainActor
@Test func nativeScaleAllBankChoicesPersistByIDWithoutTouchingMIDIOrPlaying() throws {
    let suite = "ScaleSoundChoiceTests-" + UUID().uuidString
    let preferences = try #require(UserDefaults(suiteName: suite))
    defer { preferences.removePersistentDomain(forName: suite) }
    let fixture = ManualTestOutput(), view = UUID()
    fixture.preferences = preferences
    let player = fixture.player
    for group in ScaleSoundBank.groups {
        for patch in ScaleSoundBank.patches where patch.group == group.id {
            #expect(player.selectSound(patch.id, owner: view, session: player.panelSession))
            #expect(player.soundID == patch.id && fixture.selectedSounds.last == patch.id)
            let restored = ManualTestOutput()
            restored.preferences = preferences
            #expect(restored.player.soundID == patch.id)
            #expect(restored.opens == 0 && restored.bytes.isEmpty && restored.localNotes.isEmpty)
        }
    }
    #expect(fixture.opens == 0 && fixture.bytes.isEmpty && fixture.localNotes.isEmpty)
}

@MainActor
@Test func nativeScaleSoundSwitchReleasesOwnedNotesWithoutChangingMIDIProgramOrTuning() throws {
    let fixture = ManualTestOutput(), view = UUID(), gesture = UUID(), other = UUID()
    let player = fixture.player, session = player.panelSession
    let tuning = try #require(MicrotonalKeyboardTuning(degrees: [0,150,700], rootMIDI: 60))
    let map = try #require(PhysicalKeyboardScaleMap(tuning: tuning, inputRoot: 60, layout: .allKeys))
    let pitch = try #require(ScalePianoKeys.pitch(61, map: map, locked: true))
    player.begin(view, gesture: gesture, pitch: pitch, output: .both)
    #expect(!player.selectSound("flute", owner: other, session: session))
    #expect(!player.selectSound("unknown-sound", owner: view, session: session))
    #expect(player.current == pitch && fixture.muted.isEmpty)
    #expect(player.selectSound("clarinet", owner: view, session: session))
    #expect(player.current == nil && player.soundingKeys.isEmpty && player.connected)
    #expect(fixture.muted == [1] && fixture.suspended == 1)
    #expect(fixture.bytes.contains([0x81, pitch.anchor, 0]))
    #expect(!fixture.bytes.contains { $0[0] & 0xf0 == 0xc0 })
    player.move(view, gesture: gesture, pitch: pitch, output: .both)
    #expect(fixture.localNotes.count == 1)
    player.begin(view, gesture: UUID(), pitch: pitch, output: .both)
    #expect(fixture.localNotes == [pitch.frequency, pitch.frequency])
    #expect(fixture.bytes.contains([0xe1, UInt8(pitch.bend & 127), UInt8(pitch.bend >> 7)]))
    player.stopAll()
    #expect(!player.selectSound("flute", owner: view, session: session))
    #expect(player.soundID == "clarinet")
}

@MainActor
@Test func nativeScaleSoundSwitchDoesNotPersistWhenOwnedMIDIReleaseFails() throws {
    let suite = "ScaleSoundFailureTests-" + UUID().uuidString
    let preferences = try #require(UserDefaults(suiteName: suite))
    defer { preferences.removePersistentDomain(forName: suite) }
    let fixture = ManualTestOutput(), view = UUID()
    fixture.preferences = preferences
    let player = fixture.player, session = player.panelSession
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: [0,4,7], root: 60))
    let pitch = try #require(ScalePianoKeys.pitch(60, map: map, locked: true))
    player.begin(view, gesture: UUID(), pitch: pitch, output: .both)
    fixture.failOn = 0x81
    #expect(!player.selectSound("ney", owner: view, session: session))
    #expect(player.soundID == ScaleSoundBank.defaultID && preferences.string(forKey: "TIHULU.scaleManual.sound.v1") == nil)
    #expect(player.current == nil && !player.connected && player.error != nil)
    #expect(fixture.selectedSounds == [ScaleSoundBank.defaultID])
    fixture.failOn = nil
    #expect(player.selectSound("ney", owner: view, session: player.panelSession))
    #expect(player.soundID == "ney" && preferences.string(forKey: "TIHULU.scaleManual.sound.v1") == "ney")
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
