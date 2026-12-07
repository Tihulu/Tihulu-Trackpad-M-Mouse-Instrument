#if os(macOS)
import SwiftUI
import NoSpeakerCore

struct GamepadBindingPicker: View {
    @EnvironmentObject private var studio: StudioController
    let slot: SensorSource
    let required: Set<SensorSource>
    var nativeRoom = false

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
        .disabled(!nativeRoom && (studio.patchRunning || studio.groupGamepadsRunning))
    }
}

/// Selects a logical input for inspection or editing. No device subscription
/// or MIDI output. Mapped targets are shown on fixed rails beside the body.
struct GamepadControlMap: View {
    let selection: SensorSignal
    let assignments: [SensorSignal: GamepadMapPresentation.Assignment]
    var liveInput: [SensorSignal: Double] = [:]
    let select: (SensorSignal) -> Void
    @State private var showList = false
    @ScaledMetric(relativeTo: .caption) private var railWidth: CGFloat = 120
    @ScaledMetric(relativeTo: .caption) private var rowHeight: CGFloat = 42

    private struct Control: Identifiable {
        let signal: SensorSignal
        let label: String
        let x: CGFloat
        let y: CGFloat
        let right: Bool
        let row: Int
        var id: SensorSignal { signal }

        init(_ signal: SensorSignal, _ label: String, _ x: CGFloat, _ y: CGFloat,
             right: Bool = false, row: Int) {
            self.signal = signal
            self.label = label
            self.x = x
            self.y = y
            self.right = right
            self.row = row
        }
    }

    private static let controls: [Control] = [
        .init(.padLT, "LT", 0.21, 0.07, row: 0),
        .init(.padLB, "LB", 0.21, 0.19, row: 1),
        .init(.padLClick, "LS", 0.22, 0.35, row: 2),
        .init(.padLSX, "LX", 0.15, 0.47, row: 3),
        .init(.padLSY, "LY", 0.29, 0.47, row: 4),
        .init(.padUp, "↑", 0.36, 0.57, row: 5),
        .init(.padLeft, "←", 0.28, 0.68, row: 6),
        .init(.padRight, "→", 0.44, 0.68, row: 7),
        .init(.padDown, "↓", 0.36, 0.79, row: 8),
        .init(.padRT, "RT", 0.79, 0.07, right: true, row: 0),
        .init(.padRB, "RB", 0.79, 0.19, right: true, row: 1),
        .init(.padY, "Y", 0.78, 0.32, right: true, row: 2),
        .init(.padB, "B", 0.87, 0.44, right: true, row: 3),
        .init(.padX, "X", 0.69, 0.44, right: true, row: 4),
        .init(.padA, "A", 0.78, 0.56, right: true, row: 5),
        .init(.padRClick, "RS", 0.61, 0.66, right: true, row: 6),
        .init(.padRSX, "RX", 0.55, 0.78, right: true, row: 7),
        .init(.padRSY, "RY", 0.68, 0.78, right: true, row: 8)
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
                    diagram.frame(minWidth: 2*railWidth+330, idealWidth: 2*railWidth+400,
                                  maxWidth: .infinity)
                    assignmentList
                }
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(GamepadMappingEditor.label(selection)).font(.headline)
                Text(assignments[selection]?.detail ?? "Unmapped")
                    .font(.callout).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .textSelection(.enabled)
            }
        }
    }

    private func bodyRect(_ size: CGSize) -> CGRect {
        let width = max(1, size.width-2*railWidth-32)
        let height = min(250, max(1, size.height-24))
        return CGRect(x: railWidth+16, y: (size.height-height)/2, width: width, height: height)
    }

    private func anchor(_ control: Control, in rect: CGRect) -> CGPoint {
        CGPoint(x: rect.minX + rect.width*control.x, y: rect.minY + rect.height*control.y)
    }

    private func calloutCenter(_ control: Control, size: CGSize) -> CGPoint {
        CGPoint(x: control.right ? size.width-railWidth/2 : railWidth/2,
                y: 8+(CGFloat(control.row)+0.5)*rowHeight)
    }

    private func showsCallout(_ control: Control) -> Bool {
        assignments[control.signal] != nil || liveInput[control.signal] != nil || control.signal == selection
    }

    private var diagram: some View {
        GeometryReader { geometry in
            let rect = bodyRect(geometry.size)
            ZStack {
                ControllerOutline()
                    .fill(.quaternary)
                    .overlay { ControllerOutline().stroke(.secondary, lineWidth: 1) }
                    .frame(width: rect.width, height: rect.height)
                    .position(x: rect.midX, y: rect.midY)
                    .accessibilityHidden(true)

                ForEach(Self.controls.filter(showsCallout)) { control in
                    let a = anchor(control, in: rect)
                    let b = calloutCenter(control, size: geometry.size)
                    Path { path in
                        path.move(to: a)
                        path.addLine(to: CGPoint(x: control.right ? rect.maxX+6 : rect.minX-6, y: b.y))
                        path.addLine(to: CGPoint(x: b.x+(control.right ? -railWidth/2+2 : railWidth/2-2), y: b.y))
                    }
                    .stroke(selection == control.signal ? Color.accentColor : Color.secondary.opacity(0.55),
                            lineWidth: selection == control.signal ? 1.8 : 0.8)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                }
                ForEach(Self.controls) { control in
                    controlButton(control)
                        .position(anchor(control, in: rect))
                }
                ForEach(Self.controls.filter(showsCallout)) { control in
                    callout(control)
                        .position(calloutCenter(control, size: geometry.size))
                }
            }
        }
        .frame(height: rowHeight*9+16)
    }

    private func controlButton(_ control: Control) -> some View {
        let input = control.signal
        let assignment = assignments[input]?.detail ?? "Unmapped"
        return Button { select(input) } label: {
            Text(control.label)
                .font(.caption.weight(selection == input ? .bold : .medium))
                .frame(minWidth: 18, minHeight: 18)
        }
        .buttonStyle(.bordered)
        .controlSize(.small)
        .tint(liveInput[input] != nil ? Color.green : (selection == input ? Color.accentColor : Color.secondary))
        .overlay {
            if liveInput[input] != nil || selection == input {
                RoundedRectangle(cornerRadius: 5)
                    .stroke(liveInput[input] != nil ? Color.green : Color.primary, lineWidth: liveInput[input] != nil ? 3 : 2)
                    .allowsHitTesting(false)
            }
        }
        .help(GamepadMappingEditor.label(input) + " · " + assignment)
        .accessibilityLabel(GamepadMappingEditor.label(input))
        .accessibilityValue([assignment, liveInput[input].map { GamepadMapPresentation.inputLabel(input, value: $0) }].compactMap { $0 }.joined(separator: " · "))
        .accessibilityAddTraits(selection == input ? .isSelected : [])
    }

    private func callout(_ control: Control) -> some View {
        let input = control.signal
        let selected = input == selection
        return Button { select(input) } label: {
            VStack(alignment: .leading, spacing: 1) {
                Text(liveInput[input].map { control.label + " · " + GamepadMapPresentation.inputLabel(input, value: $0) } ?? control.label).font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
                Text(assignments[input]?.compact ?? "Unmapped")
                    .font(.caption.weight(selected ? .bold : .medium))
                    .lineLimit(1).minimumScaleFactor(0.75)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(.horizontal, 6)
            .background(.quaternary, in: RoundedRectangle(cornerRadius: 6))
            .overlay {
                if selected {
                    RoundedRectangle(cornerRadius: 6).stroke(Color.accentColor, lineWidth: 1.5)
                }
            }
        }
        .buttonStyle(.plain)
        .frame(width: railWidth-4, height: rowHeight-4)
        .help(GamepadMappingEditor.label(input) + " · " + (assignments[input]?.detail ?? "Unmapped"))
        .accessibilityHidden(true) // Same action and full label as the physical control button.
    }

    private var assignmentList: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150))], alignment: .leading) {
            ForEach(GamepadFrame.signals, id: \.self) { input in
                Button { select(input) } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(GamepadMappingEditor.label(input) + (liveInput[input].map { " · " + GamepadMapPresentation.inputLabel(input, value: $0) } ?? "")).font(.headline)
                        Text(assignments[input]?.detail ?? "Unmapped").font(.caption)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.bordered)
                .tint(liveInput[input] != nil ? Color.green : (selection == input ? Color.accentColor : Color.secondary))
                .accessibilityAddTraits(selection == input ? .isSelected : [])
            }
        }
    }
}

/// A preset or prepared/live patch uses the same visual projection as the
/// editor. Selecting a controller or its control here is inspection only.
struct GamepadPatchMapPreview: View {
    let patch: InstrumentPatch
    var helperChannel: Int? = nil
    @State private var slot: SensorSource = .gamepad1
    @State private var selection: SensorSignal = .padA

    private var slots: [SensorSource] {
        GamepadFrame.orderedSources.filter { source in
            patch.routes.contains { $0.source == source }
        }
    }

    var body: some View {
        if let first = slots.first {
            let active = slots.contains(slot) ? slot : first
            VStack(alignment: .leading, spacing: 6) {
                if slots.count > 1 {
                    Picker("Controller", selection: Binding(
                        get: { active }, set: { slot = $0; selection = .padA }
                    )) {
                        ForEach(slots, id: \.self) { source in
                            Text(GamepadFrame.slotLabel(source)).tag(source)
                        }
                    }.pickerStyle(.segmented)
                } else {
                    Text(GamepadFrame.slotLabel(active)).font(.subheadline)
                }
                GamepadControlMap(selection: selection,
                    assignments: GamepadMapPresentation.assignments(in: patch, source: active,
                                                                     helperChannel: helperChannel)) {
                    selection = $0
                }
                GamepadInputCheckButton(slot: active, assignments: GamepadMapPresentation.assignments(in: patch, source: active, helperChannel: helperChannel))
                Text("Select a control to inspect its assignments.")
                    .font(.caption).foregroundStyle(.secondary)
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
