import Foundation

public enum MusicTheoryError: Error, Equatable {
    case invalidNote(String)
    case midiOutOfRange(Int)
}

public enum MusicTheory {
    // Offsets are relative to the written octave, not modulo 12.
    private static let semitones: [String: Int] = [
        "CB": -1, "C": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3,
        "E": 4, "E#": 5, "FB": 4, "F": 5, "F#": 6, "GB": 6, "G": 7, "G#": 8,
        "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11, "B#": 12
    ]

    public static func midiNumber(note: String) throws -> Int {
        let normalized = note.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard normalized.count >= 2 else { throw MusicTheoryError.invalidNote(note) }

        // Find the first octave character, not the final digit. This
        // preserves the sign and every digit of scientific pitch notation.
        guard let octaveStart = normalized.firstIndex(where: { $0 == "-" || $0.isNumber }) else {
            throw MusicTheoryError.invalidNote(note)
        }
        let name = String(normalized[..<octaveStart])
            .replacingOccurrences(of: "♯", with: "#")
            .replacingOccurrences(of: "♭", with: "B")
        let octaveString = String(normalized[octaveStart...])
        guard let semitone = semitones[name], let octave = Int(octaveString) else {
            throw MusicTheoryError.invalidNote(note)
        }
        let (shifted, overflow1) = octave.addingReportingOverflow(1)
        let (base, overflow2) = shifted.multipliedReportingOverflow(by: 12)
        let (midi, overflow3) = base.addingReportingOverflow(semitone)
        guard !overflow1, !overflow2, !overflow3 else { throw MusicTheoryError.invalidNote(note) }
        guard (0...127).contains(midi) else { throw MusicTheoryError.midiOutOfRange(midi) }
        return midi
    }

    /// Returns nil when the requested interval cannot be played in full.
    public static func transposed(midi: Int, by semitones: Int) -> Int? {
        guard (0...127).contains(midi) else { return nil }
        let (target, overflow) = midi.addingReportingOverflow(semitones)
        guard !overflow, (0...127).contains(target) else { return nil }
        return target
    }

    public static func frequency(midi: Int) throws -> Double {
        guard (0...127).contains(midi) else { throw MusicTheoryError.midiOutOfRange(midi) }
        return 440.0 * pow(2.0, Double(midi - 69) / 12.0)
    }

    public static func frequency(note: String) throws -> Double {
        try frequency(midi: midiNumber(note: note))
    }

    public static func noteName(midi: Int) throws -> String {
        guard (0...127).contains(midi) else { throw MusicTheoryError.midiOutOfRange(midi) }
        let names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
        return names[midi % 12] + String(midi / 12 - 1)
    }
}
