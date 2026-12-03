#if os(macOS)
import SwiftUI
import AppKit
import NoSpeakerCore

/// The first Air Drums Studio slice edits the host layout and prepares
/// existing mobile drum pad routes. It deliberately does not claim spatial tracking.
struct AirDrumStudioPanel: View {
    @EnvironmentObject private var studio: StudioController
    @Environment(\.dismiss) private var dismiss
    @Binding var patch: InstrumentPatch
    let onPrepare: (SensorSource) -> Void
    @State private var layout: AirDrumKitLayout
    @State private var originalPatch: InstrumentPatch
    @State private var workingPatch: InstrumentPatch
    @State private var selected = 1
    @State private var source: SensorSource = .phone
    @State private var dragOrigin: AirDrumKitLayout.Part?
    @State private var status = ""
    @State private var shareMessage = ""
    @State private var pendingPreset: AirDrumKitLayout?

    init(patch: Binding<InstrumentPatch>, onPrepare: @escaping (SensorSource) -> Void) {
        _patch = patch
        self.onPrepare = onPrepare
        let base = patch.wrappedValue
        _originalPatch = State(initialValue: base)
        _workingPatch = State(initialValue: base)
        let saved = base.airDrumKitLayout
        let initial = saved.flatMap { $0.isValid ? $0 : nil } ?? .mini
        _layout = State(initialValue: initial)
        _selected = State(initialValue: initial.visibleSlots.first(where: { $0 == 1 }) ?? initial.visibleSlots[0])
    }

    private var editable: Bool {
        !studio.patchRunning && !studio.groupGamepadsRunning && patch == originalPatch
    }
    private var part: AirDrumKitLayout.Part { layout.parts[selected] }
    private var missing: Int { layout.missingSlots(in: workingPatch, source: source).count }
    private var hasCapacity: Bool { workingPatch.routes.count + missing <= SensorRouter.maxMappings }
    private var currentNote: Int { routes(selected).first?.destination.number ?? RemoteDrumPads.defaults[selected].note }
    private var currentChannel: Int { routes(selected).first?.destination.channel ?? GMDrumPads.midiChannel }
    private var currentVelocity: Int { routes(selected).first?.velocity ?? 100 }

    private func title(_ slot: Int) -> String {
        AirDrumKitSoundEditor.title(in: workingPatch, source: source, slot: slot)
    }

    private func routes(_ slot: Int) -> [SensorMapping] {
        AirDrumKitSoundEditor.routes(in: workingPatch, source: source, slot: slot)
    }

    private func routeLabel(_ slot: Int) -> String {
        let mapped = routes(slot)
        if mapped.isEmpty { return "Not mapped" }
        return mapped.map(AirDrumKitSoundEditor.detail).joined(separator: "\n")
    }

    private func setSound(note: Int, channel: Int, velocity: Int) {
        guard editable, layout.visibleSlots.contains(selected),
              let next = AirDrumKitSoundEditor.assigning(in: workingPatch, source: source, slot: selected,
                                                        note: note, channel: channel, velocity: velocity) else {
            status = "Cannot edit this part. Check route capacity or layered assignments."
            return
        }
        workingPatch = next
        status = ""
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Air Drums Studio").font(.title2.bold())
                    Text("Arrange your kit, then connect a phone or tablet.").foregroundStyle(.secondary)
                }
                Spacer()
                Button("Close") { dismiss() }.keyboardShortcut(.cancelAction)
            }
            Divider()
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
                        Picker("Editing device", selection: $source) {
                            Text("Phone").tag(SensorSource.phone)
                            Text("Tablet").tag(SensorSource.tablet)
                        }.pickerStyle(.segmented)
                        Text("Each device has its own sound assignments. The layout is shared.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.disabled(!editable)
                    HStack {
                        Button("Mini kit") { choose(.mini) }
                        Button("Full kit") { choose(.full) }
                        Menu("Add part") {
                            ForEach(layout.parts.filter { !$0.visible }) { item in
                                Button(title(item.slot)) {
                                    if layout.setVisible(slot: item.slot, true) { selected = item.slot }
                                }
                            }
                        }.disabled(layout.visibleSlots.count == 8)
                        Spacer()
                        Text("\(layout.visibleSlots.count) parts").font(.caption).foregroundStyle(.secondary)
                    }.disabled(!editable)
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .top, spacing: 16) {
                            canvas.frame(width: 360, height: 360)
                            inspector.frame(minWidth: 205)
                        }
                        VStack(alignment: .leading, spacing: 12) {
                            canvas.aspectRatio(1, contentMode: .fit).frame(maxWidth: 360)
                            inspector
                        }
                    }
                    if !layout.overlappingSlots.isEmpty {
                        Label("Some kit parts overlap. Move or resize them to keep the layout readable.",
                              systemImage: "exclamationmark.triangle")
                            .font(.caption).foregroundStyle(.orange)
                    }
                    GroupBox("Connect your device") {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Selected device: " + (source == .phone ? "Phone" : "Tablet"))
                                .font(.headline)
                            Text("\(layout.visibleSlots.count-missing) of \(layout.visibleSlots.count) visible pads already mapped")
                                .font(.callout)
                            Text("Prepare pairing adds only missing pads on MIDI channel 10. Existing mappings and hidden-pad routes are kept.")
                                .font(.caption).foregroundStyle(.secondary)
                            Text("Air Stick plays the selected mapped pad using motion, not spatial tracking.")
                                .font(.caption).foregroundStyle(.secondary)
                            Button("Copy kit code") { copyKitCode() }
                            Text("Before pairing in the browser, open Import a Mac drum kit and paste the code. Only geometry is copied.")
                                .font(.caption).foregroundStyle(.secondary)
                            if !shareMessage.isEmpty { Text(shareMessage).font(.caption) }
                            if !hasCapacity { Text("Not enough route slots. Free routes in Advanced before preparing.").foregroundStyle(.orange) }
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(5)
                    }.disabled(!editable)
                }
            }
            if !editable {
                Text(patch != originalPatch
                     ? "The instrument draft changed elsewhere. Close and reopen this editor to keep the newer draft."
                     : "Stop the active Builder or Instrument Groups session before editing.")
                    .font(.caption).foregroundStyle(.orange)
            }
            if !status.isEmpty { Text(status).font(.caption).foregroundStyle(.orange) }
            Divider()
            HStack {
                Button("Apply changes to draft") { applyLayout() }
                    .disabled(!editable || !workingPatch.isValid || !layout.isValid)
                Spacer()
                Button("Prepare pairing") { prepare() }
                    .buttonStyle(.borderedProminent)
                    .disabled(!editable || !workingPatch.isValid || !layout.isValid || !hasCapacity)
            }
            Text("Apply or Prepare pairing to keep these edits; closing discards them. Save the instrument in Play Setup to retain them. No MIDI or sensors start here.")
                .font(.caption).foregroundStyle(.secondary)
        }
        .padding(18)
        .frame(minWidth: 510, idealWidth: 690, minHeight: 480, idealHeight: 650)
        .confirmationDialog("Replace the current kit arrangement?", isPresented: Binding(
            get: { pendingPreset != nil }, set: { if !$0 { pendingPreset = nil } }
        ), titleVisibility: .visible) {
            Button("Replace layout", role: .destructive) {
                if editable, let next = pendingPreset { setLayout(next) }
                pendingPreset = nil
            }
            Button("Cancel", role: .cancel) { pendingPreset = nil }
        } message: { Text("This changes the visual arrangement only. MIDI routes are preserved.") }
        .onChange(of: editable) { allowed in if !allowed { dragOrigin = nil } }
    }

    private func choose(_ next: AirDrumKitLayout) {
        guard editable, next != layout else { return }
        if layout == .mini || layout == .full { setLayout(next) }
        else { pendingPreset = next }
    }

    private func setLayout(_ next: AirDrumKitLayout) {
        layout = next
        dragOrigin = nil
        if !layout.visibleSlots.contains(selected) { selected = layout.visibleSlots[0] }
        status = ""
    }

    private var canvas: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            ZStack(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: 10).fill(Color.secondary.opacity(0.06))
                Path { path in
                    for i in 1..<10 {
                        let p = side * CGFloat(i) / 10
                        path.move(to: CGPoint(x:p,y:0)); path.addLine(to:CGPoint(x:p,y:side))
                        path.move(to: CGPoint(x:0,y:p)); path.addLine(to:CGPoint(x:side,y:p))
                    }
                }.stroke(Color.secondary.opacity(0.16), lineWidth: 0.5)
                ForEach(layout.parts.filter(\.visible)) { item in
                    kitPart(item, side: side)
                }
            }.frame(width: side, height: side)
                .coordinateSpace(name: "air-kit-canvas")
                .overlay(alignment: .bottomTrailing) {
                    Text("X / Y · top view").font(.caption2).foregroundStyle(.secondary).padding(4)
                        .allowsHitTesting(false)
                }
        }
        .disabled(!editable)
        .accessibilityLabel("Drum kit layout")
    }

    private func kitPart(_ item: AirDrumKitLayout.Part, side: CGFloat) -> some View {
        let cymbal = [2,3,6,7].contains(item.slot)
        let diameter = CGFloat(item.radius*2/100) * side
        return ZStack {
            Circle().fill(cymbal ? Color.yellow.opacity(0.30) : Color.accentColor.opacity(0.14))
            Circle().strokeBorder(selected == item.slot ? Color.accentColor : Color.secondary,
                                  lineWidth: selected == item.slot ? 3 : 1)
            Circle().strokeBorder(Color.secondary.opacity(0.5), lineWidth: 1).padding(5)
            VStack(spacing: 2) {
                Text(title(item.slot)).font(.caption.bold()).lineLimit(2).minimumScaleFactor(0.65)
                Text(routes(item.slot).isEmpty ? "Unmapped" : "Mapped")
                    .font(.caption2).lineLimit(1).minimumScaleFactor(0.65)
            }.padding(5)
        }
        .frame(width: diameter, height: diameter)
        .contentShape(Circle())
        .position(x: CGFloat(item.x/100)*side, y: CGFloat(item.y/100)*side)
        .zIndex(selected == item.slot ? 1 : 0)
        .gesture(DragGesture(minimumDistance: 0, coordinateSpace: .named("air-kit-canvas"))
            .onChanged { value in
                guard editable, side > 0 else { return }
                if dragOrigin == nil { selected = item.slot; dragOrigin = item }
                guard let start = dragOrigin, start.slot == item.slot else { return }
                layout.move(slot: start.slot, x: start.x + Double(value.translation.width/side)*100,
                            y: start.y + Double(value.translation.height/side)*100)
            }
            .onEnded { value in
                defer { dragOrigin = nil }
                guard editable, side > 0, let start = dragOrigin, start.slot == item.slot else { return }
                layout.move(slot: start.slot, x: start.x + Double(value.translation.width/side)*100,
                            y: start.y + Double(value.translation.height/side)*100)
            })
        .accessibilityLabel(title(item.slot))
        .accessibilityValue(routeLabel(item.slot))
        .accessibilityAddTraits(selected == item.slot ? .isSelected : [])
    }

    private var inspector: some View {
        VStack(alignment: .leading, spacing: 9) {
            Text("Selected part").font(.headline)
            Picker("Part", selection: $selected) {
                ForEach(layout.parts.filter(\.visible)) { item in
                    Text(title(item.slot)).tag(item.slot)
                }
            }
            Text(routeLabel(selected)).font(.callout)
                .fixedSize(horizontal: false, vertical: true)
            if routes(selected).count > 1 {
                Text("Layered targets are preserved. Edit their individual destinations in Advanced Routes.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                soundInspector
            }
            Divider()
            positionSlider("X", value: Binding(get: { part.x }, set: { layout.move(slot: selected, x: $0, y: part.y) }))
            positionSlider("Y", value: Binding(get: { part.y }, set: { layout.move(slot: selected, x: part.x, y: $0) }))
            HStack {
                Text("Size")
                Slider(value: Binding(get: { part.radius }, set: { layout.resize(slot: selected, radius: $0) }), in: 8...18)
                Text(String(format: "%.0f", part.radius*2)).monospacedDigit()
            }
            Button("Hide this part") {
                if layout.setVisible(slot: selected, false) { selected = layout.visibleSlots[0] }
            }.disabled(layout.visibleSlots.count == 1)
            Text("Drag to move. Hide only changes the visual layout, not MIDI assignments.").font(.caption).foregroundStyle(.secondary)
        }.disabled(!editable)
    }

    private var soundInspector: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Sound").font(.headline)
            Menu(currentChannel == GMDrumPads.midiChannel ? "Choose drum sound" : "Choose GM note") {
                ForEach(GMDrumPads.standard) { drum in
                    Button(drum.name) {
                        setSound(note: drum.midiNote, channel: currentChannel, velocity: currentVelocity)
                    }
                }
            }
            if currentChannel != GMDrumPads.midiChannel {
                Text("GM note choices keep your current MIDI channel. The receiver defines the sound.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            if routes(selected).isEmpty {
                Button("Assign default sound") {
                    setSound(note: RemoteDrumPads.defaults[selected].note,
                             channel: GMDrumPads.midiChannel, velocity: 100)
                }
                Text("Choose a sound or assign the default.").font(.caption).foregroundStyle(.secondary)
            }
            Stepper("Velocity \(currentVelocity)", value: Binding(
                get: { currentVelocity },
                set: { setSound(note: currentNote, channel: currentChannel, velocity: $0) }
            ), in: 1...127)
            DisclosureGroup("MIDI details") {
                VStack(alignment: .leading, spacing: 6) {
                    Stepper("Note \(currentNote)", value: Binding(
                        get: { currentNote },
                        set: { setSound(note: $0, channel: currentChannel, velocity: currentVelocity) }
                    ), in: 0...127)
                    Picker("Channel", selection: Binding(
                        get: { currentChannel },
                        set: { setSound(note: currentNote, channel: $0, velocity: currentVelocity) }
                    )) {
                        ForEach(0..<16) { channel in
                            Text(String(channel+1)).tag(channel)
                        }
                    }
                    Text("General MIDI drum names apply on channel 10. Sound choices preserve the selected channel. The receiving instrument determines the sound; velocity is fixed per strike.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(.top, 4)
            }
        }
        .disabled(!workingPatch.isValid ||
                  (routes(selected).isEmpty && workingPatch.routes.count >= SensorRouter.maxMappings))
    }

    private func positionSlider(_ name: String, value: Binding<Double>) -> some View {
        HStack {
            Text(name).frame(width: 14)
            Slider(value: value, in: part.radius...(100-part.radius), step: 1)
            Text(String(format: "%.0f", value.wrappedValue)).monospacedDigit().frame(width: 28)
        }
    }

    private func copyKitCode() {
        guard editable, let code = layout.transferCode() else { return }
        let pasteboard = NSPasteboard.general
        pasteboard.clearContents()
        shareMessage = pasteboard.setString(code, forType: .string)
            ? "Kit code copied. Paste on the browser connection screen."
            : "Could not copy the kit code."
    }

    private func applyLayout() {
        guard editable, layout.isValid else { return }
        var next = workingPatch
        next.airDrumKitLayout = layout
        guard next.isValid else { status = "Correct the invalid draft before applying."; return }
        patch = next
        dismiss()
    }

    private func prepare() {
        guard editable, let next = layout.preparing(workingPatch, source: source) else {
            status = "Cannot prepare this draft. Check route validity, capacity and supported native inputs."
            return
        }
        patch = next
        onPrepare(source)
        dismiss()
    }
}
#endif
