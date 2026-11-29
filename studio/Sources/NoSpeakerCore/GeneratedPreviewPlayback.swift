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
}
