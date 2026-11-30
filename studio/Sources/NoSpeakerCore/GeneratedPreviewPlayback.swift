/// Exact nominal clip for generated preview export and explicit one-shot
/// MIDI playback. Existing sequencer ownership/cleanup remains authoritative.
public enum GeneratedPreviewPlayback {
    public static func clip(_ sequence: NoteSequence) throws -> MIDIClip {
        guard sequence.stepsPerBeat == 4, (16...256).contains(sequence.length),
              sequence.length % 16 == 0 else {
            throw FrozenSequencerPattern.ValidationError.invalidGrid
        }
        return try FrozenSequencerPattern(notes: sequence, loop: false).clip
    }
    /// Map a generated bass draft to Standard MIDI using the receiver's
    /// rehearsal convention: 1...99 is ordinary, 100...127 is accented.
    /// A slide overlaps only the last adjacent rising pair within each bar.
    /// Repeated pitches still retrigger, and an empty step still separates notes.
    public static func acidBassClip(_ sequence: NoteSequence, slide: Bool = false) throws -> MIDIClip {
        var result = try clip(sequence)
        let step = MIDIClip.ppq / 4
        let barLength = step * 16
        let overlap = step / 8
        var bar = -1
        var hasSlide = false
        for index in result.notes.indices.reversed() {
            let note = result.notes[index]
            let noteBar = note.start / barLength
            if noteBar != bar {
                bar = noteBar
                hasSlide = false
            }
            if slide, !hasSlide, index + 1 < result.notes.count {
                let next = result.notes[index + 1]
                if next.start / barLength == bar, next.start - note.start == step,
                   next.pitch > note.pitch, next.duration > 1 {
                    hasSlide = true
                    result.notes[index].duration = step + min(overlap, next.duration - 1)
                }
            }
            let beginsBar = index == 0 || result.notes[index - 1].start / barLength != bar
            result.notes[index].velocity = beginsBar ? max(note.velocity, 100) : min(note.velocity, 99)
        }
        return try result.validated()
    }
}
