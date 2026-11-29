#if os(macOS)
import Foundation
import SwiftUI
import NoSpeakerCore

struct LocalStringResponseControls: View {
    @Binding var response: LocalStringResponse
    var midiResponse = false
    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Bend response").font(.subheadline.weight(.semibold))
            HStack {
                profileButton("Standard", .standard)
                profileButton("Sensitive", .sensitive)
                profileButton("Controlled", .controlled)
            }
            if response.isValid {
                Text(String(format: "±%.1f semitones · %.2f string spacing", response.range, response.travel))
                    .font(.caption.monospacedDigit())
                DisclosureGroup("Fine tune response", isExpanded: $expanded) {
                    VStack(alignment: .leading, spacing: 8) {
                        control("Pitch range (semitones)", value: $response.range, bounds: 0.5...12, step: 0.5)
                        control("Full bend travel (string spacing)", value: $response.travel, bounds: 0.25...2, step: 0.05)
                        control("Dead zone (string spacing)", value: $response.deadZone, bounds: 0...0.2, step: 0.01)
                        control("Glide boundary margin", value: $response.glideMargin, bounds: 0...0.45, step: 0.01)
                        Text(midiResponse ? "MPE receiver must accept the member-channel bend range. Fretted X rearticulates; fretless X slides. Y adds bend to the tuned pitch." : "These settings control the local motor only. The motor may not reproduce the full requested pitch range.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.padding(.top, 4)
                }
            } else {
                Label("Invalid saved response. Select a profile to restore bending.", systemImage: "exclamationmark.triangle")
                    .font(.caption).foregroundStyle(.orange)
            }
        }
    }

    private func profileButton(_ name: String, _ preset: LocalStringResponse) -> some View {
        Button {
            response = preset
        } label: {
            Label(name, systemImage: response == preset ? "checkmark.circle.fill" : "circle")
        }
        .buttonStyle(.bordered)
        .accessibilityAddTraits(response == preset ? .isSelected : [])
    }

    private func control(_ title: String, value: Binding<Double>,
                         bounds: ClosedRange<Double>, step: Double) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(title).font(.caption)
                Spacer()
                Text(String(format: "%.2f", value.wrappedValue)).font(.caption.monospacedDigit())
            }
            Slider(value: value, in: bounds, step: step)
                .accessibilityLabel(Text(title))
        }
    }
}
#endif
