#if os(macOS)
import NoSpeakerCore
import SwiftUI

/// Switch the visible editor without creating a second controller or starting a device.
struct MacStudioControls: View {
    @Binding var section: MacStudioSection
    @Binding var haptics: MacHapticsSource
    let language: String
    let openRoutes: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Label(text("Mac Studio"), systemImage: "laptopcomputer")
                    .font(.headline)
                Spacer()
                Button(action: openRoutes) {
                    Label(text("Live Routes"), systemImage: "point.3.connected.trianglepath.dotted")
                }
            }
            Picker(text("Workspace section"), selection: $section) {
                ForEach(MacStudioSection.allCases) { item in
                    Text(text(title(for: item))).tag(item)
                }
            }
            .labelsHidden()
            .pickerStyle(.segmented)
            .accessibilityLabel(text("Workspace section"))

            if section == .haptics {
                Picker(text("Haptic source"), selection: $haptics) {
                    ForEach(MacHapticsSource.allCases) { item in
                        Text(text(sourceName(item))).tag(item)
                    }
                }
                .pickerStyle(.menu)
                .help(text("Play the trackpad with MIDI, audio or speech."))
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 8)
    }

    private func text(_ key: String) -> String {
        macStudioText(key, language: language)
    }

    private func title(for section: MacStudioSection) -> String {
        switch section {
        case .surfaces: "Surfaces"
        case .haptics: "Haptics"
        case .midiHelper: "MIDI Helper"
        case .lidPedal: "Lid Pedal"
        case .touchBar: "Touch Bar"
        case .stage: "Stage"
        }
    }

    private func sourceName(_ source: MacHapticsSource) -> String {
        switch source {
        case .midi: "MIDI input or file"
        case .audio: "Audio file"
        case .voice: "Voice"
        case .speaker: "Trackpad Speaker"
        }
    }
}
#endif
