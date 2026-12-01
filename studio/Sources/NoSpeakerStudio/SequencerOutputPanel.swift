#if os(macOS)
import SwiftUI
import NoSpeakerCore

struct SequencerOutputPanel: View {
    @EnvironmentObject private var studio: StudioController
    @Binding var output: MusicalOutput?

    var body: some View {
        GroupBox("Sequencer output") {
            VStack(alignment: .leading, spacing: 6) {
                Picker("Destination", selection: Binding(
                    get: { output ?? .haptic }, set: { output = $0 }
                )) {
                    ForEach(MusicalOutput.allCases) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented).disabled(studio.sequenceRunning)
                Text(destinationHelp)
                    .font(.caption).foregroundStyle(.secondary)
                if (output ?? .haptic).sendsMIDI {
                    Text("One MIDI sequence plays at a time. Edits apply at the next Play. DAW clock sync is unavailable.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }.padding(6)
        }
    }

    private var destinationHelp: String {
        switch output ?? .haptic {
        case .haptic:
            return "Play Pattern sends vibration to the trackpad. For instrument sound, choose MIDI or Both."
        case .midi:
            return "To hear Play Pattern, select TIHULU Sequencer as the input on a DAW instrument track. Use channel 1 for notes or channel 10 for drums."
        case .both:
            return "Play Pattern uses the trackpad exclusively and also sends MIDI. Select TIHULU Sequencer on a DAW instrument track, channel 1 for notes or channel 10 for drums. Trackpad and MIDI timing may differ."
        }
    }
}
#endif
