/// Frozen, pitch-only transfer from a generated 16-step bar to the legacy
/// single-bar draft. Never mutates a live transport or the source sequence.
public struct GeneratedBarTransfer: Equatable, Sendable {
    public let originalDraft: [Int?]
    public let replacement: [Int?]

    public init?(sequence: NoteSequence, bar: Int, draft: [Int?]) {
        guard draft.count == 16, let pitches = Self.pitches(sequence: sequence, bar: bar) else { return nil }
        self.originalDraft = draft
        self.replacement = pitches
    }

    /// Stale confirmations must not overwrite edits made after review.
    public func applying(to currentDraft: [Int?]) -> [Int?]? {
        currentDraft == originalDraft ? replacement : nil
    }

    public static func pitches(sequence: NoteSequence, bar: Int) -> [Int?]? {
        guard sequence.stepsPerBeat == 4, (16...256).contains(sequence.length),
              sequence.length % 16 == 0, (1...(sequence.length / 16)).contains(bar),
              sequence.steps.count <= 256 else { return nil }
        var seen = Set<Int>()
        var result = Array<Int?>(repeating: nil, count: 16)
        let offset = (bar - 1) * 16
        for step in sequence.steps {
            guard (0..<sequence.length).contains(step.index),
                  seen.insert(step.index).inserted,
                  step.midi.map({ (0...127).contains($0) }) ?? true else { return nil }
            if (offset..<(offset + 16)).contains(step.index) {
                result[step.index - offset] = step.midi
            }
        }
        return result
    }
}
