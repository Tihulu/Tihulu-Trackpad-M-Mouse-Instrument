import Foundation

public enum VocalMelodyExport {
    public enum Failure: LocalizedError, Equatable {
        case multipleChannels
        case overlappingNotes

        public var errorDescription: String? {
            switch self {
            case .multipleChannels: "Export one MIDI channel per vocal part."
            case .overlappingNotes: "A single vocal part needs one note at a time. Turn off Acid Bass slide and regenerate, or choose a take without overlapping notes."
            }
        }
    }

    /// A standard MIDI handoff from one frozen melody. The receiving editor
    /// assigns its singer, lyrics and phonemizer.
    public static func encode(_ input: MIDIClip) throws -> Data {
        let clip = try input.validated()
        guard let channel = clip.notes.first?.channel,
              clip.notes.allSatisfy({ $0.channel == channel }) else {
            throw Failure.multipleChannels
        }
        for (previous, next) in zip(clip.notes, clip.notes.dropFirst()) {
            guard previous.start + previous.duration <= next.start else {
                throw Failure.overlappingNotes
            }
        }
        return try MIDIClipWriter.encode(clip)
    }
}
