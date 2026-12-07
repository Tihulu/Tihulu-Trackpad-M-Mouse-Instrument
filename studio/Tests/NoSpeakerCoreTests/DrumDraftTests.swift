import Foundation
import Testing
@testable import NoSpeakerCore

@Test func pocketDrumWorkspaceRestoresLegacyStepsAndDefaultVelocity() throws {
    let archive = Data(#"{"active":["kick:0","snare:4"],"loop":true}"#.utf8)
    var draft = try JSONDecoder().decode(DrumDraft.self, from: archive)
    #expect(draft.isValid)
    #expect(draft.hits.map(\.index) == [0, 4])
    #expect(draft.hits.map(\.velocity) == [0.9, 0.9])
    draft.velocity = 0.45
    draft.output = .both
    let restored = try JSONDecoder().decode(DrumDraft.self, from: JSONEncoder().encode(draft))
    #expect(restored.output == .both)
    #expect(restored.hits.map(\.velocity) == [0.45, 0.45])
    let take = try restored.take(bpm: 97)
    #expect(take.kind == .drums && take.loop && take.clip.bpm == 97)
    draft.active.insert("kick:16")
    #expect(!draft.isValid)
    #expect(throws: FrozenSequencerPattern.ValidationError.invalidGrid) { try draft.take(bpm: 97) }
}

@Test func pocketDrumStopRejectsForeignOrEndedTransports() {
    let first = UUID(), next = UUID()
    let midi = DrumPlaybackReceipt.midi(first), haptic = DrumPlaybackReceipt.rendered(14)
    #expect(midi.isCurrent(rendering: true, generation: 14, sequencing: true, token: first))
    #expect(!midi.isCurrent(rendering: true, generation: 14, sequencing: true, token: next))
    #expect(!midi.isCurrent(rendering: true, generation: 14, sequencing: false, token: first))
    #expect(haptic.isCurrent(rendering: true, generation: 14, sequencing: true, token: next))
    #expect(!haptic.isCurrent(rendering: true, generation: 15, sequencing: true, token: first))
    #expect(!haptic.isCurrent(rendering: false, generation: 14, sequencing: true, token: first))
}
