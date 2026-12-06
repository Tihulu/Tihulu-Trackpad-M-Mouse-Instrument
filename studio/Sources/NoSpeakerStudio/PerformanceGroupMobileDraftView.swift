#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Host-side draft editor, not a live or remote browser configuration API.
struct PerformanceGroupMobileDraftView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var draft:PerformanceGroupMobileDraft
    @State private var signal:SensorSignal = .contact
    @State private var widgetSignal:SensorSignal = .contact
    @State private var message = ""
    @State private var family:PerformanceGroupRemoteSurface = .xy
    @State private var xyzScale = MobileExpressionPreset.major
    @State private var xyzRoot = 60
    @State private var hybridHelperChannel = 1
    @State private var xyzCustom = ""
    @State private var xyzPreset = DepthXYZHelperPreset.expression
    @State private var familyChannel=0
    @State private var familyTranspose=12
    private enum BeamRole: String, CaseIterable { case instrument = "Instrument", helper = "Helper", hybrid = "Hybrid" }
    @State private var beamRole = BeamRole.helper
    @State private var showLiDAR: Bool
    let apply:(PerformanceGroupMobileDraft)->Bool

    init(draft:PerformanceGroupMobileDraft,focusLiDAR: Bool = false,apply:@escaping(PerformanceGroupMobileDraft)->Bool) {
        _draft = State(initialValue:draft)
        _showLiDAR = State(initialValue: focusLiDAR)
        self.apply = apply
    }

    private var validation:PerformanceGroupProfile? {
        return try? draft.applying(to:draft.baseline)
    }

    private var beamInputIssue: String? {
        let controlCount = beamRole == .instrument ? 0 : xyzPreset.destinations.compactMap { $0 }.count
        var keyCount = 0
        if beamRole != .helper {
            guard let keys = xyzScale.notes(root: xyzRoot, custom: xyzCustom), Set(keys).count == keys.count else {
                return "Choose distinct notes within MIDI 0–127."
            }
            keyCount = keys.count
        }
        guard keyCount + controlCount <= draft.remainingRouteCapacity else {
            return "This mapping needs \(keyCount + controlCount) routes. Available routes · \(draft.remainingRouteCapacity)."
        }
        return nil
    }

    private func pitchZoneSummary(_ routes: [SensorMapping]) -> String {
        let ordered: [SensorMapping] = RemotePiano.keySignals.compactMap { signal in
            routes.first { $0.signal == signal }
        }
        let labels: [String] = ordered.map { route in
            let note: String = (try? MusicTheory.noteName(midi: route.destination.number))
                ?? String(route.destination.number)
            let channel: Int = route.destination.channel + 1
            return "\(note) (ch \(channel))"
        }
        return "Pitch zones · " + labels.joined(separator: " · ")
    }

    @ViewBuilder private var lidarSetup: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Place a LiDAR-equipped iPhone or iPad on a stand with its rear camera facing your playing hand. In the native companion open LiDAR XYZ.")
                .font(.callout)
            if draft.routes.isEmpty {
                Picker("What will this hand play?", selection: $beamRole) {
                    ForEach(BeamRole.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented)
                if beamRole != .helper {
                    Picker("Notes", selection: $xyzScale) {
                        ForEach(MobileExpressionPreset.allCases) { Text($0.title).tag($0) }
                    }
                    if xyzScale == .custom { TextField("Distinct MIDI notes, e.g. 60, 64, 67", text: $xyzCustom) }
                    else { Stepper("Tonic · MIDI \(xyzRoot)", value: $xyzRoot, in: 0...127) }
                    Stepper("Notes · channel \(familyChannel + 1)", value: $familyChannel, in: 0...15)
                    if let keys = xyzScale.notes(root: xyzRoot, custom: xyzCustom), Set(keys).count == keys.count {
                        Text(keys.map { (try? MusicTheory.noteName(midi: $0)) ?? String($0) }.joined(separator: " · "))
                            .font(.caption).accessibilityLabel("Pitch zones")
                    }
                }
                if beamRole != .instrument {
                    Picker("Hand movement controls", selection: $xyzPreset) {
                        ForEach(DepthXYZHelperPreset.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                    Stepper("Controls · channel \((beamRole == .hybrid ? hybridHelperChannel : familyChannel) + 1)",
                            value: beamRole == .hybrid ? $hybridHelperChannel : $familyChannel, in: 0...15)
                    ForEach(0..<3, id: \.self) { index in
                        let target = xyzPreset.destinations[index]
                        LabeledContent(["X · left / right", "Y · down / up", "Z · near / far"][index],
                                       value: target.map(GamepadQuickPerformance.label(for:)) ?? "Off")
                    }.font(.callout)
                }
                if let issue = beamInputIssue { Text(issue).font(.caption).foregroundStyle(.orange) }
                Button("Add \(beamRole.rawValue.lowercased()) mapping") {
                    let added: Bool
                    switch beamRole {
                    case .instrument: added = draft.addXYZInstrument(xyzScale, root: xyzRoot, channel: familyChannel, custom: xyzCustom)
                    case .helper: added = draft.addXYZHelper(xyzPreset, channel: familyChannel)
                    case .hybrid: added = draft.addXYZHybrid(xyzPreset, helperChannel: hybridHelperChannel, scale: xyzScale,
                                                             root: xyzRoot, noteChannel: familyChannel, custom: xyzCustom)
                    }
                    message = added ? "Mapping prepared. Apply to group draft, arm the group and pair the device." :
                        "Check whether this mobile slot or its pitch-bend channel already belongs to another mapping."
                }.disabled(beamInputIssue != nil)
            } else {
                let axes = RemotePedalboard.signals.prefix(3)
                let helperRoutes = draft.routes.filter { $0.measuredXYZHelper == true }
                let keys = draft.routes.filter { RemotePiano.keySignals.contains($0.signal) }
                if !keys.isEmpty || !helperRoutes.isEmpty {
                    Text("Mapped on this slot").font(.subheadline.bold())
                    if !keys.isEmpty {
                        Text(verbatim: pitchZoneSummary(keys)).font(.caption)
                    }
                    ForEach(Array(axes.enumerated()), id: \.offset) { index, signal in
                        if let route = helperRoutes.first(where: { $0.signal == signal }) {
                            LabeledContent(["X · horizontal", "Y · vertical", "Z · depth"][index],
                                           value: GamepadQuickPerformance.label(for: route.destination) + " · ch " + String(route.destination.channel + 1))
                        }
                    }
                    Text("On the device choose the matching role and axes. Apply this draft before pairing.")
                        .font(.caption)
                } else {
                    Text("This mobile slot already has a surface. Choose an empty slot for a new LiDAR mapping.")
                        .font(.callout)
                }
            }
        }.padding(.vertical, 4)
    }

    var body:some View {
        VStack(alignment:.leading,spacing:12) {
            Text("Mobile mapping · " + draft.source.rawValue).font(.headline)
            Text("Choose MIDI assignments for this mobile player, then apply them to the group draft.")
                .font(.caption).foregroundStyle(.secondary)
            ScrollView {
                VStack(alignment:.leading,spacing:8) {
                    DisclosureGroup("LiDAR · rear-camera playing space", isExpanded: $showLiDAR) {
                        lidarSetup
                    }
                    HStack {
                        Picker("Add control",selection:$signal) {
                            ForEach(PerformanceGroupMobileDraft.signals,id:\.self) { item in Text(item.rawValue).tag(item) }
                        }
                        Button("Add") {
                            if !draft.append(signal) { message = "Already mapped or no room." }
                        }.disabled(!draft.availableSignals.contains(signal))
                    }
                    HStack {
                        Picker("Add surface",selection:$family) {
                            ForEach(PerformanceGroupRemoteSurface.allCases,id:\.self) { item in
                                Text(item.rawValue).tag(item)
                            }
                        }
                        Button("Add missing controls") {
                            message = draft.appendFamily(family)
                                ? "Missing controls added; existing mappings kept."
                                : "No missing controls, insufficient capacity or conflicting surface."
                        }
                    }
                    DisclosureGroup("Selected surface: bulk MIDI routing") {
                        Text("Only existing mappings in this group and mobile slot change. All changes are validated together.")
                            .font(.caption).foregroundStyle(.secondary)
                        Stepper("MIDI channel \(familyChannel+1)",value:$familyChannel,in:0...15)
                        Button("Set channel for selected surface") {
                            message=draft.transformFamily(family,channel:familyChannel)
                                ? "Surface channel updated."
                                : "No change or invalid group configuration. Nothing applied."
                        }
                        Stepper("Transpose notes \(familyTranspose) semitones",value:$familyTranspose,in:-127...127)
                        Button("Transpose selected surface notes") {
                            message=draft.transformFamily(family,transpose:familyTranspose)
                                ? "Surface notes transposed."
                                : "No change, pitch outside MIDI range or conflicting configuration."
                        }.disabled(familyTranspose==0)
                    }
                    Text("Remaining MIDI targets across all groups: \(draft.remainingRouteCapacity)")
                        .font(.caption).foregroundStyle(.secondary)
                    ForEach($draft.routes) { $route in
                        GroupBox {
                            VStack(alignment:.leading,spacing:5) {
                                Text(RemotePedalboard.signals.firstIndex(of: route.signal).flatMap { $0 < 3 ? ["X", "Y", "Z"][$0] + " · " + route.signal.rawValue : nil } ?? route.signal.rawValue).font(.headline)
                                Picker("MIDI target",selection:Binding(
                                    get:{ route.destination.kind },
                                    set:{ kind in
                                        if !draft.retarget(route.id,kind:kind) { message = "Target incompatible with current calibration." }
                                    })) {
                                    ForEach(PerformanceGroupMobileDraft.allowedTargetKinds(for:route.signal),id:\.self) { kind in Text(kind.rawValue).tag(kind) }
                                }
                                Stepper("Channel \(route.destination.channel+1)",value:$route.destination.channel,in:0...15)
                                if route.destination.kind == .note || route.destination.kind == .controlChange {
                                    Picker("MIDI number",selection:Binding(
                                        get:{ route.destination.number },
                                        set:{ number in
                                            if !draft.retarget(route.id,kind:route.destination.kind,number:number) { message = "MIDI target rejected." }
                                        })) {
                                        ForEach(PerformanceGroupMobileDraft.allowedTargetNumbers(for:route.signal,kind:route.destination.kind),id:\.self) { number in
                                            Text(String(number)).tag(number)
                                        }
                                    }
                                }
                                if route.destination.kind == .note {
                                    Stepper("Velocity \(route.velocity)",value:$route.velocity,in:1...127)
                                }
                                Stepper("Priority \(route.priority)",value:$route.priority,in:-100...100)
                                if route.destination.kind == .note || route.destination.kind == .sustain {
                                    Slider(value:$route.threshold,in:0.05...1,step:0.01) { Text("Gate threshold") }
                                    Text("Threshold: " + String(format:"%.2f",route.threshold)).font(.caption)
                                    Slider(value:$route.hysteresis,in:0...0.5,step:0.01) { Text("Gate hysteresis") }
                                    Text("Hysteresis: " + String(format:"%.2f",route.hysteresis)).font(.caption)
                                }
                                if route.signal != .pedalSwitch1 && route.signal != .pedalSwitch2 {
                                    DisclosureGroup("Input calibration") {
                                        Slider(value:$route.calibration.minimum,in:0...1,step:0.01) { Text("Minimum") }
                                        Slider(value:$route.calibration.maximum,in:0...1,step:0.01) { Text("Maximum") }
                                        Text(String(format:"Range %.2f – %.2f",route.calibration.minimum,route.calibration.maximum)).font(.caption)
                                        Slider(value:$route.calibration.deadZone,in:0...0.45,step:0.01) { Text("Dead zone") }
                                        Text(String(format:"Dead zone %.2f",route.calibration.deadZone)).font(.caption)
                                        Slider(value:$route.calibration.exponent,in:0.25...4,step:0.25) { Text("Curve") }
                                        Text(String(format:"Curve %.2f",route.calibration.exponent)).font(.caption)
                                        let sensitivity = Binding<Double>(
                                            get: { route.calibration.sensitivity ?? 1 },
                                            set: { route.calibration.sensitivity = $0 == 1 ? nil : $0 })
                                        Slider(value: sensitivity, in: 0.25...4, step: 0.05) { Text("Sensitivity") }
                                        Text(String(format: "Sensitivity %.2f×", sensitivity.wrappedValue)).font(.caption)
                                        Toggle("Invert",isOn:$route.calibration.inverted)
                                        Button("Reset calibration") { route.calibration = .init() }
                                    }
                                }
                                if ContinuousResponse.isContinuous(route.destination) {
                                    Text("Release: " + String(route.response?.releaseValue(for:route.destination) ?? ContinuousResponse.defaultRelease(route.destination)))
                                        .font(.caption)
                                    if route.signal != .pedalSwitch1 && route.signal != .pedalSwitch2 {
                                        DisclosureGroup("Output range and smoothing") {
                                            let response = Binding<ContinuousResponse>(
                                                get:{ route.response ?? .init() },
                                                set:{ route.response = $0 })
                                            Slider(value:response.minimum,in:0...1,step:0.01) { Text("Output minimum") }
                                            Slider(value:response.maximum,in:0...1,step:0.01) { Text("Output maximum") }
                                            Text(String(format:"Output %.2f – %.2f",response.wrappedValue.minimum,response.wrappedValue.maximum)).font(.caption)
                                            let release = Binding<Double>(
                                                get: { response.wrappedValue.release ?? Double(ContinuousResponse.defaultRelease(route.destination)) / (route.destination.kind == .pitchBend ? 16383 : 127) },
                                                set: { response.wrappedValue.release = $0 })
                                            Slider(value: release, in: 0...1) { Text("Release value") }
                                            Stepper("Smoothing \(response.wrappedValue.smoothingMS) ms",value:response.smoothingMS,in:0...250,step:5)
                                        }
                                    }
                                    HStack {
                                        Button("Explicit zero release") {
                                            var response = route.response ?? .init()
                                            response.release = 0
                                            route.response = response
                                        }.disabled(route.signal == .pedalSwitch1 || route.signal == .pedalSwitch2)
                                        Button("Explicit center release") {
                                            var response = route.response ?? .init()
                                            response.release = 0.5
                                            route.response = response
                                        }.disabled(route.signal == .pedalSwitch1 || route.signal == .pedalSwitch2)
                                    }
                                }
                                if route.response != nil {
                                    Button("Remove custom response") { route.response = nil }
                                }
                                Button("Duplicate MIDI target for this input") {
                                    if !draft.duplicateMapping(route.id) {
                                        message = "No capacity or invalid target. Correct the mapping before duplicating."
                                    } else {
                                        message = "Target copied. Change the new row's MIDI destination as needed."
                                    }
                                }.disabled(draft.remainingRouteCapacity == 0)
                                Button("Remove mapping",role:.destructive) {
                                    let id = route.id
                                    draft.routes.removeAll { $0.id == id }
                                }
                            }
                        }
                    }
                    Divider()
                    Text("Control labels and host layout").font(.headline)
                    HStack {
                        Picker("Control label",selection:$widgetSignal) {
                            ForEach(PerformanceGroupMobileDraft.signals,id:\.self) { item in Text(item.rawValue).tag(item) }
                        }
                        Button("Add layout item") {
                            if !draft.addWidget(widgetSignal) { message = "Map this input first, or edit its existing item." }
                        }
                    }
                    ForEach($draft.widgets) { $widget in
                        VStack(alignment:.leading,spacing:4) {
                            Text(widget.signal.rawValue).font(.caption)
                            TextField("Custom label (may appear on phone)",text:$widget.label)
                            Picker("Host widget style",selection:$widget.kind) {
                                ForEach(PerformanceControlKind.allCases) { kind in Text(kind.rawValue).tag(kind) }
                            }
                            Toggle("Wide host widget",isOn:$widget.wide)
                            HStack {
                                Button("Move up") {
                                    let id = widget.id
                                    if let i = draft.widgets.firstIndex(where:{ $0.id == id }),i > 0 {
                                        draft.widgets.swapAt(i,i-1)
                                    }
                                }.disabled(draft.widgets.first?.id == widget.id)
                                Button("Remove layout item",role:.destructive) {
                                    let id = widget.id
                                    draft.widgets.removeAll { $0.id == id }
                                }
                            }
                        }.padding(5)
                    }
                }
            }
            Text(validation == nil ? "Invalid target, layout, capacity or more than two surface families across this slot. CC7/11 require explicit release; reserved CCs are refused." : "Draft is valid. Apply, then save the group profile. No MIDI is sent.")
                .font(.caption).foregroundStyle(validation == nil ? Color.orange : Color.secondary)
            if !message.isEmpty { Text(message).font(.caption) }
            HStack {
                Button("Cancel") { dismiss() }
                Spacer()
                Button("Apply to group draft") {
                    if apply(draft) { dismiss() }
                    else { message = "Profile changed or editing is locked. Nothing applied." }
                }.disabled(validation == nil)
            }
        }.padding(16).frame(minWidth:470,minHeight:530)
    }
}
#endif
