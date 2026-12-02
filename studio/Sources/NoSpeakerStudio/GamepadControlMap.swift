#if os(macOS)
import SwiftUI
import NoSpeakerCore

struct GamepadBindingPicker: View {
    @EnvironmentObject private var studio: StudioController
    let slot: SensorSource
    let required: Set<SensorSource>

    private func otherSlot(_ id: UUID) -> SensorSource? {
        GamepadQuickAssignment.otherSlot(using: id, for: slot, required: required, selected: studio.gamepadBindings)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picker(GamepadFrame.slotLabel(slot), selection: Binding<UUID?>(
                get: { studio.gamepadChoice(for: slot) },
                set: { id in
                    if let id {
                        guard otherSlot(id) == nil, studio.gamepadChoices.contains(where: { $0.id == id }) else { return }
                    }
                    studio.setGamepadChoice(id, for: slot)
                }
            )) {
                Text("Unassigned").tag(UUID?.none)
                ForEach(studio.gamepadChoices) { choice in
                    if let owner = otherSlot(choice.id) {
                        Text(choice.name + " · assigned to " + GamepadFrame.slotLabel(owner))
                            .tag(Optional(choice.id)).disabled(true)
                    } else {
                        Text(choice.name).tag(Optional(choice.id))
                    }
                }
            }
            if let id = studio.gamepadChoice(for: slot), let owner = otherSlot(id) {
                Text("Also assigned to " + GamepadFrame.slotLabel(owner) + ". Clear one slot or choose another controller.")
                    .font(.caption).foregroundStyle(.orange)
            }
        }
        .disabled(studio.patchRunning || studio.groupGamepadsRunning)
    }
}

/// Selects a logical input for editing. No device subscription or MIDI output.
struct GamepadControlMap: View {
    let selection: SensorSignal
    let assignments: [SensorSignal: String]
    let select: (SensorSignal) -> Void
    @State private var showList = false

    private struct Control: Identifiable {
        let signal: SensorSignal
        let label: String
        let x: CGFloat
        let y: CGFloat
        var id: SensorSignal { signal }

        init(_ signal: SensorSignal, _ label: String, _ x: CGFloat, _ y: CGFloat) {
            self.signal = signal
            self.label = label
            self.x = x
            self.y = y
        }
    }

    private static let controls: [Control] = [
        .init(.padLT, "LT", 0.21, 0.07), .init(.padRT, "RT", 0.79, 0.07),
        .init(.padLB, "LB", 0.21, 0.19), .init(.padRB, "RB", 0.79, 0.19),
        .init(.padLClick, "LS", 0.22, 0.35),
        .init(.padLSX, "X axis", 0.15, 0.47), .init(.padLSY, "Y axis", 0.29, 0.47),
        .init(.padY, "Y", 0.78, 0.32), .init(.padX, "X", 0.69, 0.44),
        .init(.padB, "B", 0.87, 0.44), .init(.padA, "A", 0.78, 0.56),
        .init(.padUp, "↑", 0.36, 0.57), .init(.padLeft, "←", 0.28, 0.68),
        .init(.padRight, "→", 0.44, 0.68), .init(.padDown, "↓", 0.36, 0.79),
        .init(.padRClick, "RS", 0.61, 0.66),
        .init(.padRSX, "X axis", 0.55, 0.78), .init(.padRSY, "Y axis", 0.68, 0.78)
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Mapping view", selection: $showList) {
                Text("Controller map").tag(false)
                Text("Assignment list").tag(true)
            }
            .pickerStyle(.segmented)
            .frame(maxWidth: 300)

            if showList {
                assignmentList
            } else {
                ViewThatFits(in: .horizontal) {
                    VStack(alignment: .leading, spacing: 6) {
                        diagram
                        mappedLegend
                    }
                    .frame(minWidth: 470, idealWidth: 540, maxWidth: 640)
                    assignmentList
                }
            }
        }
    }

    private var diagram: some View {
        GeometryReader { geometry in
            ZStack {
                ControllerOutline()
                    .fill(.quaternary)
                    .overlay { ControllerOutline().stroke(.secondary, lineWidth: 1) }
                    .accessibilityHidden(true)
                ForEach(Self.controls) { control in
                    let input = control.signal
                    let assignment = assignments[input] ?? "Unmapped"
                    Button { select(input) } label: {
                        Text(control.label)
                            .font(.callout.weight(selection == input ? .bold : .medium))
                            .frame(minWidth: 21, minHeight: 18)
                    }
                    .buttonStyle(.bordered)
                    .tint(selection == input ? Color.accentColor : Color.secondary)
                    .overlay {
                        if selection == input {
                            RoundedRectangle(cornerRadius: 5)
                                .stroke(Color.primary, lineWidth: 2)
                                .allowsHitTesting(false)
                        }
                    }
                    .help(GamepadMappingEditor.label(input) + " · " + assignment)
                    .accessibilityLabel(GamepadMappingEditor.label(input))
                    .accessibilityValue(assignment)
                    .accessibilityAddTraits(selection == input ? .isSelected : [])
                    .position(x: geometry.size.width * control.x, y: geometry.size.height * control.y)
                }
            }
        }
        .aspectRatio(1.95, contentMode: .fit)
    }

    private var mappedLegend: some View {
        let inputs = GamepadFrame.signals.filter { assignments[$0] != nil }
        return Group {
            if inputs.isEmpty {
                Text("Choose a control on the map to assign it.")
                    .font(.callout).foregroundStyle(.secondary)
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 145))], alignment: .leading, spacing: 4) {
                    ForEach(inputs, id: \.self) { input in
                        Text("\(GamepadMappingEditor.label(input)) · \(assignments[input] ?? "")")
                            .font(.caption)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }

    private var assignmentList: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150))], alignment: .leading) {
            ForEach(GamepadFrame.signals, id: \.self) { input in
                Button { select(input) } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(GamepadMappingEditor.label(input)).font(.headline)
                        Text(assignments[input] ?? "Unmapped").font(.caption)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.bordered)
                .tint(selection == input ? Color.accentColor : Color.secondary)
                .accessibilityAddTraits(selection == input ? .isSelected : [])
            }
        }
    }
}

private struct ControllerOutline: Shape {
    func path(in rect: CGRect) -> Path {
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x * rect.width, y: rect.minY + y * rect.height)
        }
        var path = Path()
        path.move(to: point(0.21, 0.12))
        path.addQuadCurve(to: point(0.05, 0.51), control: point(0.11, 0.10))
        path.addQuadCurve(to: point(0.02, 0.87), control: point(0.01, 0.72))
        path.addQuadCurve(to: point(0.15, 0.93), control: point(0.02, 1.05))
        path.addLine(to: point(0.25, 0.81))
        path.addQuadCurve(to: point(0.43, 0.86), control: point(0.35, 0.91))
        path.addQuadCurve(to: point(0.57, 0.86), control: point(0.50, 0.83))
        path.addQuadCurve(to: point(0.75, 0.81), control: point(0.65, 0.91))
        path.addLine(to: point(0.85, 0.93))
        path.addQuadCurve(to: point(0.98, 0.87), control: point(0.98, 1.05))
        path.addQuadCurve(to: point(0.95, 0.51), control: point(0.99, 0.72))
        path.addQuadCurve(to: point(0.79, 0.12), control: point(0.89, 0.10))
        path.addQuadCurve(to: point(0.61, 0.16), control: point(0.70, 0.10))
        path.addLine(to: point(0.39, 0.16))
        path.addQuadCurve(to: point(0.21, 0.12), control: point(0.30, 0.10))
        path.closeSubpath()
        return path
    }
}
#endif
