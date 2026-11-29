import Foundation

/// Explicit 12-TET voicings, independent of the automatic scale bank.
/// Assignment is a draft until the user confirms the existing pad editor.
public enum ChordVoicingPreset: String, CaseIterable, Identifiable, Sendable {
    case major = "Major", minor = "Minor", diminished = "Diminished", augmented = "Augmented"
    case sus2 = "Sus2", sus4 = "Sus4", major7 = "Major 7", minor7 = "Minor 7"
    case dominant7 = "Dominant 7", halfDiminished7 = "Half-diminished 7", diminished7 = "Diminished 7"
    case major9 = "Major 9", minor9 = "Minor 9", dominant9 = "Dominant 9"
    case sixth = "6", minor6 = "Minor 6", add9 = "Add9", power = "Power (5)"
    public var id: String { rawValue }
    public var intervals: [Int] {
        switch self {
        case .major: [0,4,7]
        case .minor: [0,3,7]
        case .diminished: [0,3,6]
        case .augmented: [0,4,8]
        case .sus2: [0,2,7]
        case .sus4: [0,5,7]
        case .major7: [0,4,7,11]
        case .minor7: [0,3,7,10]
        case .dominant7: [0,4,7,10]
        case .halfDiminished7: [0,3,6,10]
        case .diminished7: [0,3,6,9]
        case .major9: [0,4,7,11,14]
        case .minor9: [0,3,7,10,14]
        case .dominant9: [0,4,7,10,14]
        case .sixth: [0,4,7,9]
        case .minor6: [0,3,7,9]
        case .add9: [0,4,7,14]
        case .power: [0,7]
        }
    }
    public func pad(root: Int) -> ChordPad? {
        guard (0...127).contains(root), let highest = intervals.last, root <= 127 - highest else { return nil }
        let names = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]
        let suffix: String
        switch self {
        case .major: suffix = ""
        case .minor: suffix = "m"
        case .diminished: suffix = "dim"
        case .augmented: suffix = "aug"
        case .sus2: suffix = "sus2"
        case .sus4: suffix = "sus4"
        case .major7: suffix = "maj7"
        case .minor7: suffix = "m7"
        case .dominant7: suffix = "7"
        case .halfDiminished7: suffix = "m7b5"
        case .diminished7: suffix = "dim7"
        case .major9: suffix = "maj9"
        case .minor9: suffix = "m9"
        case .dominant9: suffix = "9"
        case .sixth: suffix = "6"
        case .minor6: suffix = "m6"
        case .add9: suffix = "add9"
        case .power: suffix = "5"
        }
        let pad = ChordPad(name: names[root % 12] + suffix, notes: intervals.map { root + $0 })
        return pad.isValid ? pad : nil
    }
}
