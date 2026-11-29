import Testing
@testable import NoSpeakerCore

@Test func generatedBarTransferPreservesExactReviewedBarAndRejectsStaleDraft() throws {
    let sequence = NoteSequence(length: 32, steps: [
        NoteStep(index: 0, midi: 48), NoteStep(index: 16, midi: 60, velocity: 0.3, gate: 0.4),
        NoteStep(index: 31, midi: 67)])
    let draft = Array<Int?>(repeating: 72, count: 16)
    let transfer = try #require(GeneratedBarTransfer(sequence: sequence, bar: 2, draft: draft))
    var expected = Array<Int?>(repeating: nil, count: 16)
    expected[0] = 60
    expected[15] = 67
    #expect(transfer.applying(to: draft) == expected)
    var edited = draft
    edited[5] = 73
    #expect(transfer.applying(to: edited) == nil)
    #expect(sequence.steps[1].velocity == 0.3)
    #expect(sequence.steps[1].gate == 0.4)
}

@Test(arguments: [-1, 0, 3, Int.max])
func generatedBarTransferRejectsOutOfRangeBar(bar: Int) {
    #expect(GeneratedBarTransfer.pitches(sequence: NoteSequence(length: 32), bar: bar) == nil)
}

@Test func generatedBarTransferRejectsAmbiguousOrMalformedInput() {
    let draft = Array<Int?>(repeating: nil, count: 16)
    #expect(GeneratedBarTransfer(sequence: NoteSequence(), bar: 1, draft: []) == nil)
    #expect(GeneratedBarTransfer.pitches(sequence: NoteSequence(stepsPerBeat: 3), bar: 1) == nil)
    #expect(GeneratedBarTransfer.pitches(sequence: NoteSequence(length: 17), bar: 1) == nil)
    #expect(GeneratedBarTransfer.pitches(sequence: NoteSequence(steps: [.init(index: 16, midi: 60)]), bar: 1) == nil)
    #expect(GeneratedBarTransfer.pitches(sequence: NoteSequence(steps: [.init(index: 0, midi: 128)]), bar: 1) == nil)
    #expect(GeneratedBarTransfer(sequence: NoteSequence(steps: [.init(index: 0, midi: 60), .init(index: 0, midi: 61)]), bar: 1, draft: draft) == nil)
}
