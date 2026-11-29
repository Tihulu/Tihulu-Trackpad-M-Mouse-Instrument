import Foundation

/// Import a user-selected monophonic MIDI melody into touch-to-step mode.
/// Original timing is intentionally not retained: contact length owns gate.
/// No automatic channel choice, chord reduction, playback or file access.
public enum TrackpadSongMIDIImport {
    public enum Failure: Error, Equatable, Sendable {
        case oversized, invalidChannel, emptyChannel, tooManyNotes, invalidNote, overlappingNotes
    }

    public static let maximumBytes = 1024 * 1024

    public static func phrase(data: Data, sourceChannel: Int, outputChannel: Int) throws -> TrackpadSongMIDIPhrase {
        guard data.count <= maximumBytes else { throw Failure.oversized }
        guard (0...15).contains(sourceChannel), (0...15).contains(outputChannel) else { throw Failure.invalidChannel }
        return try phrase(parsed: MIDIFileParser.parse(data), sourceChannel: sourceChannel, outputChannel: outputChannel)
    }

    public static func phrase(parsed: ParsedMIDIFile, sourceChannel: Int, outputChannel: Int) throws -> TrackpadSongMIDIPhrase {
        guard (0...15).contains(sourceChannel), (0...15).contains(outputChannel) else { throw Failure.invalidChannel }
        let notes = parsed.notes.filter { $0.channel == sourceChannel }
        guard !notes.isEmpty else { throw Failure.emptyChannel }
        guard notes.count <= 4096 else { throw Failure.tooManyNotes }
        guard notes.allSatisfy({
            $0.startSeconds.isFinite && $0.startSeconds >= 0 &&
            $0.durationSeconds.isFinite && $0.durationSeconds > 0 &&
            ($0.startSeconds + $0.durationSeconds).isFinite &&
            (0...127).contains($0.note) && (1...127).contains($0.velocity)
        }) else { throw Failure.invalidNote }

        let ordered = notes.sorted { $0.startSeconds < $1.startSeconds }
        var previousEnd: Double?
        var previousStart: Double?
        for note in ordered {
            // Exact simultaneous onsets are ambiguous. The small tolerance
            // accommodates floating-point addition at adjacent note boundaries.
            if let previousStart, note.startSeconds <= previousStart { throw Failure.overlappingNotes }
            if let previousEnd, note.startSeconds + 1e-9 < previousEnd { throw Failure.overlappingNotes }
            previousStart = note.startSeconds
            previousEnd = note.startSeconds + note.durationSeconds
        }
        guard let result = TrackpadSongMIDIPhrase(notes: ordered.map {
            .init(pitch: $0.note, velocity: $0.velocity)
        }, channel: outputChannel) else { throw Failure.invalidNote }
        return result
    }
}
