#if os(macOS)
import SwiftUI
import NoSpeakerCore

enum KeyboardScaleFamily: String, CaseIterable {
    case classical = "Classical", jazz = "Jazz", world = "World", chordBank = "Chord bank"
}

/// Both keyboard setup screens share these choices. Switching family preserves
/// the other families' presets and tonics and never writes to the chord bank.
struct KeyboardFamilySettings: DynamicProperty {
    // Retain the chord bank as the starting source for existing bank owners.
    @AppStorage("keyboardScaleFamily.v1") var family: KeyboardScaleFamily =
        UserDefaults.standard.data(forKey: "TIHULU.chordBank.v1") == nil ? .classical : .chordBank
    @AppStorage("keyboardClassicalScale.v1") var classical = ChordScale.major
    @AppStorage("keyboardJazzScale.v1") var jazz = JazzScalePreset.dorian
    @AppStorage("keyboardWorldScale.v1") var worldID = "tr.hicaz-a"
    @AppStorage("keyboardClassicalTonic.v1") var classicalRoot = 60
    @AppStorage("keyboardJazzTonic.v1") var jazzRoot = 60
    @AppStorage("keyboardWorldTonic.v1") var worldRoot = 60

    var world: WorldTuningPreset? { WorldTuningLibrary.preset(id: worldID) }

    func root(chord: Int) -> Int {
        switch family {
        case .classical: classicalRoot
        case .jazz: jazzRoot
        case .world: worldRoot
        case .chordBank: chord
        }
    }

    var rootBinding: Binding<Int>? {
        switch family {
        case .classical: $classicalRoot
        case .jazz: $jazzRoot
        case .world: $worldRoot
        case .chordBank: nil
        }
    }

    func standardScale(chord: CustomScale) -> CustomScale {
        switch family {
        case .classical:
            var result = CustomScale()
            result.name = classical.rawValue
            result.intervals = classical.intervals
            return result
        case .jazz: return jazz.scale
        case .chordBank, .world: return chord
        }
    }
}

struct KeyboardFamilyPicker: View {
    var settings: KeyboardFamilySettings
    let audition: WorldAuditionPlayer

    var body: some View {
        Picker("Scale source", selection: settings.$family) {
            ForEach(KeyboardScaleFamily.allCases, id: \.self) { Text($0.rawValue).tag($0) }
        }
        .pickerStyle(.segmented)
        switch settings.family {
        case .classical:
            Picker("Classical scale", selection: settings.$classical) {
                ForEach([ChordScale.major, .naturalMinor, .harmonicMinor, .melodicMinor]) { Text($0.rawValue).tag($0) }
            }
        case .jazz:
            Picker("Jazz scale", selection: settings.$jazz) {
                ForEach(JazzScalePreset.allCases) { Text($0.title).tag($0) }
            }
        case .world:
            WorldTuningLibraryPanel(keyboard: settings, audition: audition)
        case .chordBank: EmptyView()
        }
        if settings.family != .world, let root = settings.rootBinding {
            Stepper("Tonic \((try? MusicTheory.noteName(midi: root.wrappedValue)) ?? String(root.wrappedValue)) · MIDI \(root.wrappedValue)",
                    value: root, in: 0...127)
        }
    }
}
#endif
