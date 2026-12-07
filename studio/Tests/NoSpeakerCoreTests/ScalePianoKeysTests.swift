import Foundation
import Testing
@testable import NoSpeakerCore

@Test func nativeScaleManualUsesTheSameBlackAndWhiteGeometryForGlissando() throws {
    for key in ScalePianoKeys.layout {
        #expect(ScalePianoKeys.offset(atX: key.x + key.width / 2, y: key.black ? 0.45 : 0.85) == key.offset)
    }
    #expect(ScalePianoKeys.offset(atX: 0.127, y: 0.3) == 1)
    #expect(ScalePianoKeys.offset(atX: 0.127, y: 0.8) == 2)
    #expect(ScalePianoKeys.offset(atX: -0.1, y: 0.3) == nil)
    #expect(ScalePianoKeys.offset(atX: 1.0, y: 0.8) == nil)
    #expect(ScalePianoKeys.offset(atX: 0.3, y: .nan) == nil)
}

@Test func nativeScaleManualHonorsTonicLockFractionalTuningAndMIDIBounds() throws {
    let major = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: ChordScale.major.intervals, root: 62))
    #expect(ScalePianoKeys.pitch(61, map: major, locked: true)?.anchor == 61)
    #expect(ScalePianoKeys.pitch(60, map: major, locked: true) == nil)
    #expect(ScalePianoKeys.pitch(60, map: major, locked: false)?.anchor == 60)
    #expect(ScalePianoKeys.pitch(128, map: major, locked: false) == nil)
    let tuning = try #require(MicrotonalKeyboardTuning(degrees: [0, 150, 700], rootMIDI: 60))
    let map = try #require(PhysicalKeyboardScaleMap(tuning: tuning, inputRoot: 60, layout: .allKeys))
    let pitch = try #require(ScalePianoKeys.pitch(61, map: map, locked: true))
    #expect(pitch == ScalePianoKeys.pitch(61, map: map, locked: false))
    #expect(abs(abs(pitch.cents) - 50) < 0.000001)
    #expect(pitch.bend != 8192)
    #expect(pitch.frequency == map.key(61)?.pitch?.frequency)
}

@Test func nativeScaleManualPreservesDecimalKeyEditsAndCanRestoreOrMuteScaleMembers() throws {
    let map = try #require(PhysicalKeyboardScaleMap.standardLock(intervals: ChordScale.major.intervals, root: 60))
    #expect(ScalePianoKeys.pitch(61, map: map, locked: true) == nil)
    let edit = ScalePianoKeys.Edit(cents: 109.43396226415, enabled: true)
    let stored = try JSONEncoder().encode([61: edit])
    let decoded = try JSONDecoder().decode([Int: ScalePianoKeys.Edit].self, from: stored)
    let edited = try #require(ScalePianoKeys.pitch(61, map: map, locked: true, edit: decoded[61]))
    #expect(edited.anchor == 62 && abs(edited.cents - 9.43396226415) < 0.000001)
    #expect(ScalePianoKeys.pitch(60, map: map, locked: true, edit: .init(cents: 0, enabled: false)) == nil)
    #expect(ScalePianoKeys.pitch(127, map: map, locked: false, edit: .init(cents: 100, enabled: true)) == nil)
    #expect(ScalePianoKeys.pitch(61, map: map, locked: true, edit: nil) == nil)
}
