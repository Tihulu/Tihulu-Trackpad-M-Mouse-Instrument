import Testing
@testable import NoSpeakerCore

@Test func explicitChordVoicingsUseNamedIntervals() {
    #expect(ChordVoicingPreset.major.pad(root: 60) == ChordPad(name: "C", notes: [60,64,67]))
    #expect(ChordVoicingPreset.dominant9.pad(root: 67) == ChordPad(name: "G9", notes: [67,71,74,77,81]))
    #expect(ChordVoicingPreset.halfDiminished7.pad(root: 71) == ChordPad(name: "Bm7b5", notes: [71,74,77,81]))
    #expect(ChordVoicingPreset.sus4.pad(root: 60)?.notes == [60,65,67])
    #expect(ChordVoicingPreset.add9.pad(root: 60)?.notes == [60,64,67,74])
}
@Test func explicitChordVoicingsRejectOutOfRangeRatherThanClamp() {
    for quality in ChordVoicingPreset.allCases {
        for root in -1...128 {
            let pad = quality.pad(root: root)
            let valid = (0...127).contains(root) && root + (quality.intervals.last ?? 0) <= 127
            #expect((pad != nil) == valid)
            if let pad {
                #expect(pad.isValid)
                #expect(pad.notes == quality.intervals.map { root + $0 })
            }
        }
        #expect(quality.pad(root: Int.max) == nil)
        #expect(quality.pad(root: Int.min) == nil)
    }
}
@Test func explicitVoicingStaysAssignedUntilReset() {
    var bank = ChordBank()
    let chord = ChordVoicingPreset.minor9.pad(root: 61)
    bank.overrides[0] = chord
    bank.root = 48
    bank.scale = .dorian
    #expect(bank.pad(at: 0) == chord)
    bank.overrides.removeValue(forKey: 0)
    #expect(bank.pad(at: 0) != chord)
}
