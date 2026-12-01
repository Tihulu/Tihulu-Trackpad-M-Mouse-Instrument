#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// A schematic body with a rectangular inset shared by every map and contact
/// overlay. Native samples already have their selected orientation applied.
struct DeviceSurfaceFrame<Content: View>: View {
    let surface: TouchSurfaceKind
    let orientation: SurfaceOrientation
    @ViewBuilder let content: () -> Content

    private var aspect: CGFloat {
        if surface == .trackpad { return 1.5 }
        return orientation == .horizontal ? 1.9 : 1 / 1.9
    }

    var body: some View {
        GeometryReader { proxy in
            let size = proxy.size
            let shortSide = min(size.width, size.height)
            let radius = shortSide * (surface == .trackpad ? 0.08 : 0.48)
            let outline = RoundedRectangle(cornerRadius: radius, style: .continuous)
            ZStack {
                outline.fill(.quaternary)
                outline.strokeBorder(.secondary.opacity(0.65))
                content()
                    .padding(.horizontal, size.width * (surface == .trackpad ? 0.05 : 0.15))
                    .padding(.vertical, size.height * (surface == .trackpad ? 0.06 : 0.15))
            }
        }
        .aspectRatio(aspect, contentMode: .fit)
    }
}

struct HelperDevicePreview: View {
    let surface: TouchSurfaceKind
    let orientation: SurfaceOrientation
    let contacts: [HelperSurfaceContact]
    let assignments: MIDIHelperAssignments
    let sustain: Bool
    let sharePedal: Bool
    let vibratoCC: Int
    let expressionCC: Int

    private var mappings: String {
        var labels: [String] = []
        if sustain { labels.append("Sustain CC64") }
        if !sustain || sharePedal {
            if assignments.pitchBend { labels.append("X → Pitch Bend") }
            if assignments.vibrato { labels.append("Y → CC \(vibratoCC)") }
            if assignments.expression { labels.append("Contact size → CC \(expressionCC)") }
        }
        return labels.isEmpty ? "No controls assigned" : labels.joined(separator: " · ")
    }

    var body: some View {
        VStack(spacing: 5) {
            Text(surface.rawValue).font(.subheadline.weight(.semibold))
            DeviceSurfaceFrame(surface: surface, orientation: orientation) {
                GeometryReader { proxy in
                    let sensor = CGRect(origin: .zero, size: proxy.size)
                    ZStack {
                        Path { path in
                            path.move(to: CGPoint(x: sensor.minX, y: sensor.midY))
                            path.addLine(to: CGPoint(x: sensor.maxX, y: sensor.midY))
                            path.move(to: CGPoint(x: sensor.midX, y: sensor.minY))
                            path.addLine(to: CGPoint(x: sensor.midX, y: sensor.maxY))
                        }
                        .stroke(.secondary.opacity(0.30), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))

                        ForEach(Array(contacts.enumerated()), id: \.element.id) { index, contact in
                            let x = sensor.minX + CGFloat(min(1, max(0, contact.x))) * sensor.width
                            let y = sensor.maxY - CGFloat(min(1, max(0, contact.y))) * sensor.height
                            let diameter = 14 + 14 * CGFloat(min(1, max(0, contact.pressure)))
                            ZStack {
                                Circle().fill(Color.accentColor)
                                Text("\(index + 1)").font(.caption2.bold()).foregroundStyle(.white)
                            }
                            .frame(width: diameter, height: diameter)
                            .position(x: x, y: y)
                        }
                    }
                }
            }
            .frame(maxWidth: 330, maxHeight: 180)
            .accessibilityHidden(true)
            Text(mappings).font(.caption).foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(surface.rawValue))
        .accessibilityValue(Text("\(mappings). Contacts: \(contacts.count)"))
    }
}

/// A read-only view of the profile order used to build the native NSTouchBar.
/// The existing on-screen performance strip remains the interactive instrument.
struct TouchBarLayoutPreview: View {
    let profile: TouchBarProfile
    let builderRibbon: Bool

    var body: some View {
        GroupBox("Touch Bar layout preview") {
            VStack(alignment: .leading, spacing: 6) {
                ScrollView(.horizontal) {
                    HStack(spacing: 4) {
                        ForEach(profile.zones) { zone in
                            segment(zone == .keys ? "\(zone.rawValue) · \(profile.effectiveKeyCount)" : zone.rawValue)
                        }
                        ForEach(profile.effectiveSynthBank.controls, id: \.id) { control in
                            segment(control.name)
                        }
                        if builderRibbon { segment("Builder ribbon") }
                    }
                    .padding(6)
                    .background(Color.black, in: RoundedRectangle(cornerRadius: 9))
                }
                Text("Configured order from left to right. The Mac determines item widths and can override the order through Touch Bar customization.")
                    .font(.caption).foregroundStyle(.secondary)
            }.padding(6)
        }
    }

    private func segment(_ name: String) -> some View {
        Text(name).font(.caption.weight(.medium))
            .fixedSize()
            .padding(.horizontal, 8).padding(.vertical, 4)
            .foregroundStyle(.white)
            .background(Color.white.opacity(0.20), in: RoundedRectangle(cornerRadius: 4))
    }
}

struct NativeTouchBarCounters {
    var itemRequests: UInt64 = 0
    var inputCallbacks: UInt64 = 0
}

struct NativeTouchBarCounterReadout: View {
    @ObservedObject var activity: PerformanceDisplayState<NativeTouchBarCounters>

    var body: some View {
        Text("AppKit item requests: \(activity.value.itemRequests) · Native control callbacks: \(activity.value.inputCallbacks)")
            .font(.caption.monospacedDigit())
    }
}
#endif
