/// Jazz practice pitch collections in 12-TET. Octave-repeating, not
/// direction-dependent melodic rules or chord-progression analysis.
public enum JazzScalePreset: String, Codable, CaseIterable, Identifiable, Sendable {
    case dorian, mixolydian, lydian, locrian, melodicMinor, lydianDominant,
         altered, locrianNatural2, phrygianDominant, wholeTone,
         diminishedHalfWhole, diminishedWholeHalf, bebopDominant, bebopMajor,
         bebopDorian, bluesMinor, bluesMajor
    public var id: String { rawValue }
    public var title: String {
        switch self {
        case .dorian: "Dorian"
        case .mixolydian: "Mixolydian"
        case .lydian: "Lydian"
        case .locrian: "Locrian"
        case .melodicMinor: "Jazz Melodic Minor"
        case .lydianDominant: "Lydian Dominant"
        case .altered: "Altered (Super Locrian)"
        case .locrianNatural2: "Locrian ♮2"
        case .phrygianDominant: "Phrygian Dominant"
        case .wholeTone: "Whole Tone"
        case .diminishedHalfWhole: "Diminished (Half–Whole)"
        case .diminishedWholeHalf: "Diminished (Whole–Half)"
        case .bebopDominant: "Dominant Bebop"
        case .bebopMajor: "Major Bebop"
        case .bebopDorian: "Dorian Bebop (added major third)"
        case .bluesMinor: "Minor Blues"
        case .bluesMajor: "Major Blues"
        }
    }
    public var intervals: [Int] {
        switch self {
        case .dorian: [0,2,3,5,7,9,10]
        case .mixolydian: [0,2,4,5,7,9,10]
        case .lydian: [0,2,4,6,7,9,11]
        case .locrian: [0,1,3,5,6,8,10]
        case .melodicMinor: [0,2,3,5,7,9,11]
        case .lydianDominant: [0,2,4,6,7,9,10]
        case .altered: [0,1,3,4,6,8,10]
        case .locrianNatural2: [0,2,3,5,6,8,10]
        case .phrygianDominant: [0,1,4,5,7,8,10]
        case .wholeTone: [0,2,4,6,8,10]
        case .diminishedHalfWhole: [0,1,3,4,6,7,9,10]
        case .diminishedWholeHalf: [0,2,3,5,6,8,9,11]
        case .bebopDominant: [0,2,4,5,7,9,10,11]
        case .bebopMajor: [0,2,4,5,7,8,9,11]
        case .bebopDorian: [0,2,3,4,5,7,9,10]
        case .bluesMinor: [0,3,5,6,7,10]
        case .bluesMajor: [0,2,3,4,7,9]
        }
    }
    public var practiceHint: String {
        switch self {
        case .dorian: "Minor seventh chords; ii in a major ii–V–I."
        case .mixolydian: "Dominant seventh chords."
        case .lydian: "Major seventh chords with a raised fourth."
        case .locrian: "Half-diminished harmony; flattened second."
        case .melodicMinor: "Minor-major seventh colors; same collection ascending and descending."
        case .lydianDominant: "Dominant seventh with raised eleventh."
        case .altered: "Altered dominant tension; resolve into the tonic."
        case .locrianNatural2: "Half-diminished chords with a natural second."
        case .phrygianDominant: "Dominant chords with flattened ninth and thirteenth."
        case .wholeTone: "Augmented dominant colors."
        case .diminishedHalfWhole: "Dominant seventh with flattened ninth."
        case .diminishedWholeHalf: "Diminished seventh chords."
        case .bebopDominant: "Mixolydian plus major seventh passing tone."
        case .bebopMajor: "Major plus raised fifth / flattened sixth passing tone."
        case .bebopDorian: "Dorian plus major third passing tone; one common variant."
        case .bluesMinor: "Minor pentatonic plus flattened fifth."
        case .bluesMajor: "Major pentatonic plus minor third."
        }
    }
    public var scale: CustomScale {
        var result = CustomScale()
        result.name = title
        result.intervals = intervals
        return result
    }
}
