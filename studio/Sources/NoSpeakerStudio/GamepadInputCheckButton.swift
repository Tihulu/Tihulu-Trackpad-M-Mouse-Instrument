#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

struct GamepadInputCheckButton: View {
    let slot: SensorSource
    let assignments: [SensorSignal: GamepadMapPresentation.Assignment]
    @State private var open = false

    var body: some View {
        Button("Check physical buttons and sticks…") { open = true }
            .sheet(isPresented: $open) { GamepadInputCheck(slot: slot, assignments: assignments) }
    }
}

// Read only when this sheet is open. Hardware events and MIDI ownership stay with the current session.
private struct GamepadInputCheck: View {
    @EnvironmentObject private var studio: StudioController
    @Environment(\.dismiss) private var dismiss
    let slot: SensorSource
    let assignments: [SensorSignal: GamepadMapPresentation.Assignment]
    @State private var choices: [BuilderGamepadSource.Choice] = []
    @State private var device: UUID?
    @State private var input: [SensorSignal: Double] = [:]
    @State private var available = false
    @State private var selected: SensorSignal = .padA

    private func refresh(initial: Bool = false) {
        choices = studio.gamepadsForInspection()
        let connected = Set(choices.map(\.id))
        if let device {
            if !connected.contains(device) { self.device = nil }
            return
        }
        guard initial else { return }
        if let bound = studio.gamepadChoice(for: slot), connected.contains(bound) { device = bound }
        else if connected.count == 1 { device = connected.first }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(GamepadFrame.slotLabel(slot) + " · physical input").font(.headline)
                Spacer()
                Button("Done") { dismiss() }
            }
            HStack {
                Picker("Inspect device", selection: $device) {
                    Text("Choose a connected controller").tag(UUID?.none)
                    ForEach(choices) { Text($0.name).tag(Optional($0.id)) }
                }
                Button("Refresh") { refresh() }
            }
            Text(status).font(.callout).fixedSize(horizontal: false, vertical: true)
            ScrollView {
                GamepadControlMap(selection: selected, assignments: assignments, liveInput: input) { selected = $0 }
            }
            Text("This check compares physical input with the selected slot’s assignments. Bind that controller in setup to play.")
                .font(.caption).foregroundStyle(.secondary)
        }
        .padding().frame(minWidth: 560, idealWidth: 720, minHeight: 460, idealHeight: 640)
        .onAppear { refresh(initial: true) }
        .task(id: device) { @MainActor in
            input = [:]
            available = false
            guard let device else { return }
            while !Task.isCancelled {
                let frame = studio.inspectGamepad(device)
                let next = frame?.active ?? [:]
                if input != next { input = next }
                if available != (frame != nil) { available = frame != nil }
                do { try await Task.sleep(nanoseconds: 80_000_000) } catch { return }
            }
        }
    }

    private var status: String {
        if choices.isEmpty { return "Pair a controller in macOS Bluetooth or connect it by USB, then refresh." }
        guard device != nil else { return "Choose the physical controller to check against this map." }
        guard available else { return "Waiting for the selected controller. Check its connection." }
        let active = GamepadFrame.signals.filter { input[$0] != nil }
        if active.isEmpty { return "Controller ready. Hold a button or move a stick to see its assignment." }
        return active.compactMap { signal in
            input[signal].map { value in
                GamepadMappingEditor.label(signal) + " " + GamepadMapPresentation.inputLabel(signal, value: value) +
                    " → " + (assignments[signal]?.compact ?? "Unmapped")
            }
        }.joined(separator: "   ·   ")
    }
}
#endif
