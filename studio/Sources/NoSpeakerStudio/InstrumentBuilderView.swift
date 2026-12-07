#if os(macOS)
import SwiftUI
import AppKit
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac

enum BuilderSetupDevice: String, CaseIterable {
    case phone = "Phone"
    case tablet = "Tablet"
    case gamepad = "Xbox / gamepad"
    case lidar = "LiDAR"

    var symbol: String {
        switch self {
        case .phone: "iphone"
        case .tablet: "ipad"
        case .gamepad: "gamecontroller"
        case .lidar: "sensor.tag.radiowaves.forward"
        }
    }

    var connectionHint: String {
        switch self {
        case .phone, .tablet: "Browser · same Wi-Fi"
        case .gamepad: "USB or Bluetooth"
        case .lidar: "Native depth companion"
        }
    }

    var marker: String {
        switch self {
        case .phone: "play-setup-device-phone"
        case .tablet: "play-setup-device-tablet"
        case .gamepad: "play-setup-device-gamepad"
        case .lidar: "play-setup-device-lidar"
        }
    }

    var anchor: String {
        switch self {
        case .gamepad: "builder-gamepad-binding"
        case .lidar: "builder-groups"
        case .phone, .tablet: "builder-remote-pairing"
        }
    }

    var mobileSource: SensorSource? {
        switch self {
        case .phone: .phone
        case .tablet: .tablet
        case .gamepad, .lidar: nil
        }
    }

    func hasRoutes(in patch: InstrumentPatch) -> Bool {
        patch.routes.contains { route in
            switch self {
            case .phone: route.source == .phone
            case .tablet: route.source == .tablet
            case .gamepad: GamepadFrame.sources.contains(route.source)
            case .lidar: false // Depth assignments belong to Instrument Groups.
            }
        }
    }
}

struct InstrumentBuilderView: View {
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    let openChordPads: () -> Void
    @State private var performanceDiagnosticsExpanded = false
    @State private var templatesExpanded = false
    @State private var groupsSetupExpanded = false
    @State private var monitorExpanded = false
    @State private var inputDetailsExpanded = false
    @State private var mobileRole: PlaySetupMobileRole = .notes
    @State private var customPadsExpanded = false
    @State private var keyboardSetupExpanded = false
    @State private var assignmentsExpanded: Bool?
    var initialDevice: BuilderSetupDevice? = nil
    var initialGamepadStyle: MusicianQuickStart? = nil
    var openStudioLibrary: (() -> Void)? = nil
    var initialSection: BuilderWorkspaceSection = .device
    var initialAnchor: String? = nil
    @AppStorage("macStudioLanguage") private var language = "en"
    @State private var section: BuilderWorkspaceSection = .device
    @State private var visited: Set<BuilderWorkspaceSection> = [.device]
    @State private var assignmentEditor: BuilderAssignmentEditor = .routes
    @State private var ensembleExpanded = false
    @State private var setupDevice: BuilderSetupDevice = .phone
    @State private var setupAnchor = "builder-test"
    @State private var separateRemotePlayers = false
    @State private var pairingSource: SensorSource = .phone
    @State private var pendingSetupAnchor: String?
    @State private var setupJump: Int = 0
    @State private var draft = InstrumentPatch()
    @State private var sendMIDI = false
    @State private var sendHaptics = false
    @State private var gamepadKeyboardTarget: KeyboardPerformanceTarget?
    @ObservedObject private var keyboardHost = NativeKeyboardScaleHost.shared
    @State private var splitGamepadOutputs = false
    @State private var gamepadOutputSelection = GamepadOutputSelection()
    @State private var physical = false
    @State private var tunedAir = false
    @State private var selectedGamepadSlot:SensorSource = .gamepad1
    @State private var gamepadPresetRole:GamepadFrame.Role = .lead
    @State private var gamepadPresetChannel = 3
    @State private var syntheticSource: SensorSource?
    @State private var values: [PatchSimulation.Input: Double] = [:]
    @State private var message = ""
    @State private var performanceReport = ""
    @State private var showPatchbay = false
    @State private var showLayout = false
    @State private var showAirDrumStudio = false
    @State private var pendingAirDrumPairing: SensorSource?
    @State private var airRange = AirRangeCapture()
    @State private var drumPreset: AirDrumPreset = .snare
    @State private var remoteSource: SensorSource = .phone
    @State private var expressionPreset: MobileExpressionPreset = .major
    @State private var expressionRoot = 48
    @State private var expressionChannel = 0
    @State private var expressionCustom = "48, 50, 52, 53, 55, 57, 59, 60"
    @State private var routeSource: SensorSource?
    @State private var routeSearch = ""
    @State private var expandedRoutes: Set<String> = []
    @State private var pendingReplacement: InstrumentPatch?
    @State private var confirmReplacement = false
    @State private var pendingNativePreparation = false
    @State private var pendingDAWPreparation = false
    @State private var showDepthSetup = false
    @State private var groupStarter = PerformanceGroupStarterPreset.trackpadSolo
    @State private var quickStart: MusicianQuickStart = .phoneExpression
    @State private var gamepadQuickStyle: MusicianQuickStart = .controllerLead
    @State private var gamepadHelperChannel = 0

    private var dirty: Bool { draft != studio.savedInstrumentPatch }
    private var gamepadHapticAvailable: Bool {
        physical && syntheticSource == nil && !tunedAir && GamepadHapticVoices.supports(draft) &&
            draft.routes.contains { $0.destination.kind == .note }
    }

    private var splitGamepadAvailable: Bool {
        gamepadHapticAvailable && Set(draft.routes.map(\.source)).count >= 2
    }
    private var splitGamepadValid: Bool {
        !splitGamepadOutputs || (splitGamepadAvailable &&
            GamepadOutputPlan(patch:draft,selection:gamepadOutputSelection) != nil)
    }

    private var visibleRouteIDs: Set<String> {
        Set(BuilderRouteTools.visibleIDs(in:draft,source:routeSource,query:routeSearch))
    }

    private var needsRemotePairing: Bool {
        physical && draft.routes.contains { $0.source == .phone || $0.source == .tablet }
    }

    var body: some View {
        VStack(spacing: 0) {
            playSetupHeader
            Divider()
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if let native = studio.nativeStudioRun {
                            nativePerformanceNotice(native)
                        } else {
                            deviceConnectionPanel.id("builder-device-setup")
                                .builderPane(visible: section == .device)
                            // Keep the pairing and clock views mounted after their first visit.
                            // Leaving a visible tab must not revoke an invitation or stop a clock.
                            if visited.contains(.connections) || section == .connections {
                                connectionWorkspace.builderPane(visible: section == .connections)
                            }
                            if section == .assignments { instrumentEditor }
                            if visited.contains(.tools) || section == .tools {
                                toolsWorkspace.builderPane(visible: section == .tools)
                            }
                        }
                        if !message.isEmpty {
                            Text(text(message)).font(.callout).foregroundStyle(.secondary)
                                .padding(.top, 8).textSelection(.enabled)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                }
                .onChange(of: setupJump) { _ in
                    let target = setupAnchor
                    revealSetupAnchor(target)
                    Task { @MainActor in
                        await Task.yield()
                        guard target == setupAnchor else { return }
                        proxy.scrollTo(target, anchor: .top)
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { builderSessionBar }
        .sheet(isPresented: $showPatchbay) { VisualPatchbayView(patch: $draft) }
        .sheet(isPresented: $showLayout) { PerformanceLayoutEditor(patch: $draft) }
        .sheet(isPresented: $showAirDrumStudio, onDismiss: {
            guard let source = pendingAirDrumPairing else { return }
            pendingAirDrumPairing = nil
            guard !studio.patchRunning, !studio.groupGamepadsRunning else { return }
            setupDevice = source == .phone ? .phone : .tablet
            selectPairingSource(source)
            prepareNativeInput(anchor: "builder-remote-pairing")
        }) {
            AirDrumStudioPanel(patch: $draft) { source in pendingAirDrumPairing = source }
        }
        .confirmationDialog("Replace unsaved instrument draft?", isPresented: $confirmReplacement, titleVisibility: .visible) {
            Button("Replace draft", role: .destructive) {
                if !studio.patchRunning, let replacement = pendingReplacement {
                    applyReplacement(replacement)
                    if pendingNativePreparation { prepareNativeInput(anchor: pendingSetupAnchor, forDAW: pendingDAWPreparation) }
                }
                pendingReplacement = nil
                pendingNativePreparation = false
                pendingDAWPreparation = false
                pendingSetupAnchor = nil
            }
            Button("Cancel", role: .cancel) {
                pendingReplacement = nil
                pendingNativePreparation = false
                pendingDAWPreparation = false
                pendingSetupAnchor = nil
            }
        } message: {
            Text("Unsaved routes, labels and settings in the current draft will be replaced. Save changes or Start test stores the draft. Starting a phone or tablet listener uses the draft for this session.")
        }
        .onAppear {
            draft = studio.resumeBuilderDraft()
            section = initialSection
            selectedGamepadSlot = GamepadMapPresentation.initialSlot(in: draft)
            if let initialDevice {
                setupDevice = initialDevice
                if let source = initialDevice.mobileSource { remoteSource = source }
                assignmentEditor = initialDevice == .gamepad ? .controller : .routes
                showDepthSetup = initialDevice == .lidar
            }
            if let initialGamepadStyle { gamepadQuickStyle = initialGamepadStyle }
            if let initialAnchor {
                revealSetupAnchor(initialAnchor)
                jumpToInstrument(initialAnchor)
            }
            if studio.patchRunning && studio.nativeStudioRun == nil {
                physical = studio.patchPhysical; sendMIDI = studio.patchMIDIEnabled
                sendHaptics = studio.patchHapticEnabled; syntheticSource = studio.patchHybridSource
                tunedAir = studio.patchTunedAirActive
                gamepadKeyboardTarget = attachedGamepadRoute?.target
                splitGamepadOutputs = studio.patchGamepadOutputSelection != nil
                if let selection = studio.patchGamepadOutputSelection { gamepadOutputSelection = selection }
            }
        }
        .onChange(of:studio.patchRunning) { running in
            if running { performanceReport = "" }
        }
        .onChange(of: section) { destination in
            visited.insert(destination)
        }
        .onChange(of: setupDevice) { device in
            showDepthSetup = device == .lidar
            if let source = device.mobileSource { remoteSource = source }
            assignmentEditor = device == .gamepad ? .controller : .routes
        }
        .onChange(of:gamepadHapticAvailable) { available in
            if !available && !studio.patchRunning { sendHaptics = false }
        }
        .onChange(of:splitGamepadAvailable) { available in
            if !available && !studio.patchRunning { splitGamepadOutputs = false }
        }
        .task(id:studio.patchHybridRunID) {
            guard let runID = studio.patchHybridRunID else { return }
            while !Task.isCancelled && studio.patchRunning && studio.patchHybridRunID == runID {
                do { try await Task.sleep(for:.milliseconds(100)) } catch { return }
                guard !Task.isCancelled else { return }
                studio.refreshHybridControls(runID:runID)
            }
        }
        .onDisappear {
            // Temporary studio performances and instrument groups own their own
            // lifetime. Only unwind simulation controls for a Builder run here.
            if studio.nativeStudioRun == nil {
                studio.stopEnsembleClock()
                if studio.patchRunning {
                    if studio.patchPhysical { studio.releaseHybridControls() }
                    else { studio.stopInstrumentPatch() }
                }
            }
            studio.rememberBuilderDraft(draft)
        }
    }

    private func nativePerformanceNotice(_ native: StudioController.NativeStudioRun) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(text("Studio performance is running"), systemImage: "waveform").font(.headline)
            Text(native.patch.name)
            Text(text("Stop the performance to edit your custom mapping."))
                .font(.callout).foregroundStyle(.secondary)
            Button(text("Stop studio performance")) {
                guard studio.nativeStudioRun != nil else { return }
                studio.stopInstrumentPatch()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var instrumentEditor: some View {
        VStack(alignment: .leading, spacing: 12) {
            Picker(text("Edit"), selection: $assignmentEditor) {
                ForEach(BuilderAssignmentEditor.allCases, id: \.self) { item in
                    Text(text(item.rawValue)).tag(item)
                }
            }
            switch assignmentEditor {
            case .routes: routeAssignments
            case .controller: controllerAssignments
            case .mobile: mobileAssignments
            case .camera: cameraAssignments
            case .instrument: savedInstrument
            }
        }
        .id("builder-editor")
    }

    private var savedInstrument: some View {
        VStack(alignment: .leading, spacing: 12) {
            GroupBox("Instrument") {
                VStack(alignment: .leading, spacing: 8) {
                    TextField("Instrument name", text: $draft.name)
                    Text(dirty ? "Unsaved draft · retained while this app is open. Save before quitting." : "Matches saved instrument.")
                        .font(.caption).foregroundStyle(dirty ? Color.orange : Color.secondary)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 132), alignment: .leading)],
                              alignment: .leading, spacing: 7) {
                        Button("Blank") { replaceDraft(with: InstrumentPatch()) }
                        Button("Expressive template") { replaceDraft(with: .starter) }
                        Button("Revert draft") { replaceDraft(with: studio.savedInstrumentPatch) }.disabled(!dirty)
                        Button("Save changes") {
                            studio.updateInstrumentPatch(draft)
                            message = studio.savedInstrumentPatch == draft ? "Saved locally." : "Could not save this instrument."
                        }.disabled(!draft.isValid || !dirty)
                        Button("Export JSON") { exportPatch() }.disabled(!draft.isValid)
                        Button("Import JSON") { importPatch() }
                        Button("Visual Patchbay") { showPatchbay = true }.buttonStyle(.borderedProminent)
                        Button("Control Layout") { showLayout = true }.disabled(draft.routes.isEmpty)
                    }
                }.padding(8).disabled(studio.patchRunning)
            }
            .id("builder-saved-instrument")
        }
    }

    private var routeAssignments: some View {
        VStack(alignment: .leading, spacing: 12) {
            GroupBox("Routes · \(draft.routes.count)/64") {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Picker("Source filter", selection: $routeSource) {
                            Text("All sources").tag(nil as SensorSource?)
                            ForEach(SensorSource.legacyBuilderSources, id: \.self) { source in
                                Text(source.rawValue).tag(Optional(source))
                            }
                        }
                        TextField("Search signal, MIDI target or label", text: $routeSearch)
                        Button("Clear filter") { routeSource = nil; routeSearch = "" }
                    }
                    let visible = visibleRouteIDs
                    Text("\(visible.count) of \(draft.routes.count) routes shown · Filters do not change the instrument.")
                        .font(.caption).foregroundStyle(.secondary)
                    if visible.isEmpty && !draft.routes.isEmpty {
                        Text("No matching routes. Clear the filter to see all mappings.").font(.caption)
                    }
                    Button("Collapse all routes") { expandedRoutes.removeAll() }.controlSize(.small)
                    ForEach($draft.routes) { $route in
                        if visible.contains(route.id) {
                            let id = route.id
                            DisclosureGroup(isExpanded: Binding(
                                get: { expandedRoutes.contains(id) },
                                set: { expanded in
                                    if expanded { expandedRoutes.insert(id) } else { expandedRoutes.remove(id) }
                                })) {
                                routeEditor($route)
                                Button("Remove route", role: .destructive) {
                                    expandedRoutes.remove(id)
                                    draft.routes.removeAll { $0.id == id }
                                }.font(.caption)
                            } label: {
                                Text(BuilderRouteTools.summary(route))
                                    .foregroundStyle(InstrumentPatch.permits(route) ? Color.primary : Color.orange)
                            }
                            Divider()
                        }
                    }
                    if routeSource == nil || routeSource == .phone {
                        Button("Add Pocket Wah route (Phone · CC74)") {
                            var next = draft
                            next.routes.append(.init(id: UUID().uuidString, source: .phone, signal: .tiltPitch,
                                                     destination: .init(.controlChange, number: 74),
                                                     response: .init(smoothingMS: 35)))
                            if next.isValid { draft = next; message = "Pocket Wah route added. Map CC74 to a wah/filter parameter in your DAW." }
                            else { message = "Cannot add route: check capacity and release-value conflicts." }
                        }.disabled(draft.routes.count >= SensorRouter.maxMappings || draft.routes.contains { $0.source == .phone && $0.signal == .tiltPitch && $0.destination == .init(.controlChange, number: 74) })
                        Button("Add Air Whammy route (Phone · Pitch Bend)") {
                            var next = draft
                            next.routes.append(.init(id: UUID().uuidString, source: .phone, signal: .tiltRoll,
                                                     destination: .init(.pitchBend), response: .init(smoothingMS: 20)))
                            if next.isValid { draft = next; message = "Air Whammy route added. Set the pitch-bend range on your DAW instrument." }
                            else { message = "Cannot add route: check capacity and release-value conflicts." }
                        }.disabled(draft.routes.count >= SensorRouter.maxMappings || draft.routes.contains { $0.source == .phone && $0.signal == .tiltRoll && $0.destination == .init(.pitchBend) })
                    }
                    Button("Add route") {
                        let id = UUID().uuidString
                        let source: SensorSource
                        switch routeSource {
                        case .phone: source = .phone
                        case .tablet: source = .tablet
                        default: source = .trackpad
                        }
                        draft.routes.append(.init(id: id, source: source, signal: .contact, destination: .init(.note, number: 60)))
                        if routeSource != nil && routeSource != source { routeSource = nil }
                        routeSearch = ""
                        expandedRoutes.insert(id)
                    }.disabled(draft.routes.count >= SensorRouter.maxMappings)
                    if !draft.isValid {
                        Text("Correct invalid names, calibration, thresholds, reserved CC numbers, conflicting release values or Air Drums sensitivity before saving.")
                            .font(.caption).foregroundStyle(.orange)
                    }
                }.padding(8).disabled(studio.patchRunning)
            }
            .id("builder-route-editor")
            DisclosureGroup(text("Input roles and shared output")) {
            GroupBox("Input roles · draft mapping") {
                VStack(alignment:.leading,spacing:4) {
                    Text("A device is not tied to one role: notes = Instrument, control routes = Helper, both = Hybrid. This describes the draft, not active hardware or output permission.").font(.caption).foregroundStyle(.secondary)
                    if draft.routes.isEmpty {Text("No assigned input routes").font(.caption)}
                    ForEach(BuilderRouteTools.sourceRoles(in:draft)){ item in
                        HStack {
                            Text(item.source.rawValue)
                            Spacer()
                            Text(item.role.rawValue).font(.caption.bold())
                            Text("\(item.noteRoutes) note / \(item.helperRoutes) control").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                        }
                    }
                }.padding(4)
            }
            sharedOutputPanel
            }
        }
    }

    private var controllerAssignments: some View {
        VStack(alignment: .leading, spacing: 12) {
            GamepadMappingPanel(patch: $draft, physical: $physical, slot: $selectedGamepadSlot)
                .disabled(studio.patchRunning).id("builder-gamepad-map")
            GroupBox("Game controllers · Xbox / extended gamepad") {
                VStack(alignment:.leading,spacing:8) {
                    HStack {
                        Picker("Slot",selection:$selectedGamepadSlot) {
                            ForEach(GamepadFrame.orderedSources,id:\.self) { source in
                                Text(GamepadFrame.slotLabel(source)).tag(source)
                            }
                        }
                        Picker("Role",selection:$gamepadPresetRole) {
                            ForEach(GamepadFrame.Role.allCases) { Text($0.rawValue.capitalized).tag($0) }
                        }
                        Stepper("MIDI ch \(gamepadPresetChannel+1)",value:$gamepadPresetChannel,in:0...15)
                        Button("Add mappings") {
                            var next = draft
                            next.routes += gamepadPresetRole.routes(source:selectedGamepadSlot,channel:gamepadPresetChannel)
                            if next.isValid { draft = next; physical = true; message = "Choose the controller in Play Setup, release all controls, then Start." }
                            else { message = "Cannot add preset: duplicate mappings or route capacity." }
                        }
                    }
                    Text("Customize buttons, triggers and sticks in Routes. Helper has no notes or gain controls by default; use RT sustain, LT filter (CC74), left X bend and right Y modulation.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(8)
            }.disabled(studio.patchRunning)
        }
    }

    private var ensembleTemplates: some View {
        VStack(alignment: .leading, spacing: 12) {
            GroupBox("Orchestra & Jam · ensemble templates") {
                VStack(alignment:.leading,spacing:8) {
                    ForEach(EnsemblePreset.allCases) { preset in
                        HStack {
                            VStack(alignment:.leading,spacing:2) {
                                Text(preset.title).font(.headline)
                                Text(preset.instructions).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button("Load template") {
                                guard let next = preset.patch() else { message = "Invalid ensemble template."; return }
                                replaceDraft(with:next)
                            }
                        }
                    }
                    Button("Load multi-device Party Jam") {
                        guard let next = PartyJamPreset.patch() else { message = "Invalid party template."; return }
                        replaceDraft(with:next)
                    }
                    Text("Phone drums + XY ch 10; tablet piano ch 2; Controller 1 lead ch 4; Controller 2 piano helper ch 2; Trackpad bass, Mouse pedal, lid and ribbon ch 3; camera modulation ch 4. Optional hardware may remain idle, but mapped controller slots must be explicitly bound. Multiple phones of the same role share mappings.")
                        .font(.caption).foregroundStyle(.secondary)
                    Text("Templates configure host-side routes only. Choose Native inputs, then start Remote TLS explicitly for mobile players. Assign separate DAW tracks to the indicated MIDI channels; no automatic playback or network listener.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(8)
            }.disabled(studio.patchRunning).id("builder-jam-setup")
        }
    }

    private var cameraAssignments: some View {
        VStack(alignment: .leading, spacing: 12) {
            ExpressivePresetPanel(patch: $draft).disabled(studio.patchRunning)
            AirHandsHelperPanel(patch: $draft, physical: $physical)
                .disabled(studio.patchRunning).id("builder-air-motion")
            AirInstrumentPresetPanel(patch: $draft).disabled(studio.patchRunning)
            GroupBox("Dual Hand · camera chords") {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Show a closed chord hand to arm, then 1–5 fingers to select C, Dm, Em, F or G. Open and pinch the helper hand to play; open it to release. Edit the individual notes in Assignments under Routes.")
                        .font(.caption).foregroundStyle(.secondary)
                    Button("Add dual-hand chord routes") {
                        var next = draft
                        next.routes += AirDualHandPerformance.routes()
                        if next.isValid {
                            draft = next
                            physical = true
                            message = "Dual Hand added. Enable MIDI output, grant camera permission and start explicitly."
                        } else { message = "Cannot add dual-hand routes: check route capacity." }
                    }.disabled(draft.routes.count + 15 > SensorRouter.maxMappings ||
                                draft.routes.contains { $0.source == .camera && !AirHandsHelper.allSignals.contains($0.signal) })
                    HStack {
                        Button("Add Air Guitar · 6 strings") {
                            var next = draft
                            next.routes += AirStrumPerformance.routes(bank:AirStrumPerformance.guitarBank)
                            if next.isValid { draft = next; physical = true; message = "Select chord, pinch helper, then sweep X across strings." }
                        }.disabled(draft.routes.count + 30 > SensorRouter.maxMappings || draft.routes.contains { $0.source == .camera && !AirHandsHelper.allSignals.contains($0.signal) })
                        Button("Replace with 3-course Air") {
                            replaceDraft(with:.init(name:"Air three-course strings",routes:AirStrumPerformance.routes(bank:AirStrumPerformance.threeCourseBank)))
                        }
                        Button("Add 3-course Air · experimental") {
                            var next = draft
                            next.routes += AirStrumPerformance.routes(bank:AirStrumPerformance.threeCourseBank)
                            if next.isValid { draft = next; physical = true; message = "Three-course equal-tempered preset; not makam tuning." }
                        }.disabled(draft.routes.count + 15 > SensorRouter.maxMappings || draft.routes.contains { $0.source == .camera && !AirHandsHelper.allSignals.contains($0.signal) })
                    }
                    if AirStrumPerformance.usesStrum(draft.routes) {
                        Text("Pinch arms the stroke; sweep X to cross virtual strings. Opening the pinch releases all string pulses. Edit each string note in Routes.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Button("Add helper effects · Bend / Expression / Wah") {
                        var next = draft
                        next.routes += AirDualHandPerformance.helperRoutes()
                        if next.isValid {
                            draft = next
                            message = "Helper effects added. X = bend, Y = expression, aperture = CC74. Assign these in your DAW."
                        } else { message = "Cannot add helper effects: check route capacity, duplicate IDs and release settings." }
                    }.disabled(draft.routes.count + 3 > SensorRouter.maxMappings ||
                                !AirDualHandPerformance.usesDualCamera(draft.routes) ||
                                AirDualHandPerformance.hasHelperRoutes(draft.routes))
                    Text("Optional helper axes remain active after opening the pinch while a valid chord is selected. Tracking loss releases all camera-owned controls. Customize targets, ranges and smoothing in Routes.")
                        .font(.caption).foregroundStyle(.secondary)
                    Toggle("Swap physical chord and helper hands", isOn: $studio.patchCameraSwapRoles)
                    Text("Experimental live camera mode; connect a DAW to the dedicated Builder MIDI output. Simulation routes remain available.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(8).disabled(studio.patchRunning)
            }
        }
    }

    private var mobileAssignments: some View {
        VStack(alignment: .leading, spacing: 12) {
            GroupBox("Mobile instruments") {
                VStack(alignment: .leading, spacing: 8) {
                    Picker(text("Device"), selection: $remoteSource) {
                        Text(text("Phone")).tag(SensorSource.phone)
                        Text(text("Tablet")).tag(SensorSource.tablet)
                    }
                    Text("\(max(0, SensorRouter.maxMappings - draft.routes.count)) routes available · Existing mappings and labels are preserved.")
                        .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                    ForEach(BuilderRouteTools.MobilePreset.allCases) { preset in
                        let missing = preset.missingCount(in:draft,source:remoteSource)
                        let remaining = SensorRouter.maxMappings - draft.routes.count
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(preset.title)
                                Text("\(preset.signals.count - missing)/\(preset.signals.count) mapped" + (missing > remaining ? " · Not enough route slots" : ""))
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button(missing == 0 ? "Mapped" : "Add \(missing) missing") { addMobilePreset(preset) }
                                .disabled(missing == 0 || missing > remaining || !draft.isValid)
                        }
                    }
                    Text("Defaults: drums on channel 10; piano and pedalboard on channel 1. Customize all targets in Routes. Scale guidance requires a verified default mapping; motion wah and manual wah can share a parameter only deliberately.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(8).disabled(studio.patchRunning)
            }
            expressionPresetPanel.disabled(studio.patchRunning)
            DisclosureGroup("Advanced Air Drums · direct motion mapping") {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Picker(text("Device"), selection: $remoteSource) {
                            Text(text("Phone")).tag(SensorSource.phone)
                            Text(text("Tablet")).tag(SensorSource.tablet)
                        }
                        Picker("Drum", selection: $drumPreset) {
                            ForEach(AirDrumPreset.allCases) { Text($0.label).tag($0) }
                        }
                        Button("Add drum route") { addDrumRoute() }
                            .disabled(draft.routes.count >= SensorRouter.maxMappings)
                    }
                    Text("General MIDI channel 10 defaults. Enable acceleration in the paired browser to play. Add one drum per source, or deliberately layer notes using identical strike sensitivity. Map to a drum instrument in your DAW.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(8).disabled(studio.patchRunning)
            }
        }
    }


    private var sessionPanel: some View {
        GroupBox(text("Inputs and outputs")) {
            VStack(alignment: .leading, spacing: 8) {
                if setupDevice == .lidar {
                    Text(text("Live depth assignments use Instrument Groups in Tools."))
                        .font(.callout).foregroundStyle(.secondary)
                }
                let noteCount = draft.routes.filter { $0.destination.kind == .note }.count
                Text("\(draft.name) · \(noteCount) note routes · \(draft.routes.count - noteCount) control routes")
                    .font(.caption).foregroundStyle(.secondary)
                if physical && draft.routes.contains(where: { [.phone, .tablet].contains($0.source) }) {
                    Text("Pair the phone or tablet below. Monitor-only mode stays silent. Enable MIDI for a receiving instrument.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text(physical ? "Connected device input" : "On-screen simulation input")
                    .font(.caption.weight(.medium))
                DisclosureGroup("Input details · simulation & controller bindings", isExpanded: $inputDetailsExpanded) {
                    VStack(alignment: .leading, spacing: 8) {
                        Picker("Input", selection: $physical) {
                            Text("Simulation").tag(false)
                            Text("Native inputs (experimental)").tag(true)
                        }.pickerStyle(.segmented).disabled(studio.patchRunning)
                        if physical {
                            Picker("Synthetic source (Hybrid)",selection:$syntheticSource) {
                                Text("None · native only").tag(nil as SensorSource?)
                                ForEach([SensorSource.trackpad,.magicMouse,.touchBar,.lid,.external,.camera],id:\.self) { source in
                                    if draft.routes.contains(where: { $0.source == source }) {
                                        Text(source.rawValue + " · on-screen").tag(Optional(source))
                                    }
                                }
                            }.disabled(studio.patchRunning)
                            .onChange(of:syntheticSource) { _ in if !studio.patchRunning { sendMIDI = false } }
                            if syntheticSource != nil {
                                Text("Only the selected source is simulated. Other sources are native. Leaving this page releases simulated controls; a stalled UI lease expires in 350 ms. For paired phone/tablet routes, start through the Remote TLS panel.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        if physical && draft.routes.contains(where:{GamepadFrame.sources.contains($0.source)}) {
                            GroupBox("Bind paired gamepads") {
                                VStack(alignment:.leading,spacing:6) {
                                    Button("Refresh connected controllers") { studio.refreshBuilderGamepads() }
                                    ForEach(GamepadFrame.orderedSources.filter { source in
                                        draft.routes.contains(where:{ $0.source == source })
                                    },id:\.self) { source in
                                        GamepadBindingPicker(slot: source, required: gamepadRequired)
                                    }
                                    Text("Up to four distinct controllers. Each mapped slot reserves one of the existing 16 router sessions; remote capacity is reduced accordingly.")
                                        .font(.caption).foregroundStyle(.secondary)
                                    if GamepadFrame.orderedSources.contains(where: { source in
                                        draft.routes.contains(where: { $0.source == source }) &&
                                            !studio.gamepadChoices.contains(where: { $0.id == studio.gamepadChoice(for: source) })
                                    }) {
                                        Text("Playback needs a connected controller for each mapped slot.")
                                            .font(.caption).foregroundStyle(.orange)
                                    }
                                    Text("Pair in macOS Bluetooth settings first. Release all buttons, triggers and sticks to arm. Disconnect releases only that slot; restart to bind a replacement. Native change callbacks plus watchdog; very short physical taps still need hardware verification.")
                                        .font(.caption).foregroundStyle(.secondary)
                                }.padding(6).disabled(studio.patchRunning)
                            }.id("builder-gamepad-binding")
                            Button("View gamepad assignments") { jumpToInstrument("builder-gamepad-map") }
                        }
                    }.padding(.top, 6)
                }
                gamepadOutputPanel
                Text(sessionSoundSummary).font(.callout.weight(.medium))
                if studio.patchRunning ? studio.patchKeyboardGamepadSession != nil : (gamepadKeyboardTarget != nil) {
                    gamepadKeyboardSummary(studio.patchRunning ? studio.instrumentPatch : draft)
                } else {
                    dawRoutingPanel
                }
                if AirStrumPerformance.usesStrum(draft.routes) || tunedAir {
                    Toggle("Tune Air strings from current Custom Scale (MPE)",isOn:$tunedAir)
                        .disabled(studio.patchRunning)
                    if tunedAir {
                        Text("Dedicated TIHULU Air Strings MPE port. Camera strings and supported master effects, one logical MIDI channel, up to 15 distinct notes. Explicit MIDI output required. No Hybrid/Remote. Armed recording preserves MPE setup and effects. The current bank root and offsets are frozen at Start.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                if physical && syntheticSource != .camera && draft.routes.contains(where: { $0.source == .camera }) {
                    DisclosureGroup("Camera setup") {
                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                Picker("Camera", selection: $studio.patchCameraDeviceID) {
                                    Text("System default").tag("")
                                    if !studio.patchCameraDeviceID.isEmpty &&
                                        !studio.patchCameraChoices.contains(where: { $0.id == studio.patchCameraDeviceID }) {
                                        Text("Selected camera unavailable").tag(studio.patchCameraDeviceID)
                                    }
                                    ForEach(studio.patchCameraChoices) { Text($0.name).tag($0.id) }
                                }
                                Button("Refresh") { studio.refreshBuilderCameras() }
                            }
                            Picker("Control orientation", selection: $studio.patchCameraOrientation) {
                                ForEach(AirControlOrientation.allCases) { Text($0.rawValue).tag($0) }
                            }
                            Toggle("Mirror horizontal control", isOn: $studio.patchCameraMirrorX)
                            Text("Rotates the derived X/Y controls only. Recalibrate after changing camera or orientation. Selection stays local to this app session.")
                                .font(.caption).foregroundStyle(.secondary)
                        }.disabled(studio.patchRunning)
                    }
                }
                if physical && draft.routes.contains(where: { $0.source == .phone || $0.source == .tablet }) {
                    if tunedAir {
                        Text("Turn off tuned Air explicitly before starting Remote, or use a string-only patch.").font(.caption).foregroundStyle(.orange)
                    } else {
                        RemoteLoopbackPanel(patch: draft, sendMIDI: $sendMIDI, syntheticSource:syntheticSource,
                                            separatePlayerMIDI: $separateRemotePlayers,
                                            source: Binding(get: { pairingSource }, set: { selected in selectPairingSource(selected) }))
                            .id("builder-remote-pairing")
                    }
                }
                if physical && !needsRemotePairing && !(syntheticSource.map { PhysicalPatchRuntime.supportsHybrid(draft,synthetic:$0) } ?? PhysicalPatchRuntime.supports(draft)) {
                    Text("Normal native mode supports local surfaces, lid, ribbon and camera. For valid phone/tablet touch, piano, drum pads, pedalboard and motion routes, use the Remote panel above. Other unsupported signals remain simulation-only.")
                        .font(.caption).foregroundStyle(.orange)
                }
                if !draft.isValid || draft.routes.isEmpty {
                    Text("Add a valid note or control route before starting.").font(.caption).foregroundStyle(.orange)
                }
                if studio.groupGamepadsRunning {
                    Text("Stop group MIDI before starting Builder.").font(.caption).foregroundStyle(.orange)
                }
                let cameraPreset = [MusicianQuickStart.macWebcamNotes, .macWebcamHelper].first {
                    $0.title == draft.name && draft.routes.allSatisfy { $0.source == .camera }
                }
                if let cameraPreset {
                    Text(cameraPreset.instructions).font(.callout).id("builder-webcam-start")
                }
                HStack {
                    let usesMacCamera = cameraPreset != nil && physical && syntheticSource == nil
                    if !needsRemotePairing {
                        Button(usesMacCamera ? "Start Mac camera" : "Start test") { startPreparedPatch() }
                            .buttonStyle(.borderedProminent)
                            .disabled(!canStartPreparedPatch)
                    }
                    Spacer()
                    Text(studio.patchStatus).font(.caption)
                }
                EnsembleTakePanel()
                if studio.patchRunning { EnsembleClockPanel() }
                else if studio.ensembleClockStatus.contains("Stop delivery failed") {
                    HStack {
                        Text(studio.ensembleClockStatus).font(.caption).foregroundStyle(.orange)
                        Button("Retry clock Stop") { studio.stopEnsembleClock() }
                    }
                }
                if section == .connections && studio.patchRunning && (!studio.patchPhysical || studio.patchHybridSource != nil) {
                    if studio.patchAirDebugAvailable { AirDualDebugPanel() }
                    if studio.patchHelperDebugAvailable { AirHandsHelperDebugPanel() }
                    if studio.patchHybridSource != nil && studio.patchHybridSource != .camera {
                        Button("Release all synthetic controls") {
                            studio.releaseHybridControls()
                            values = [:]
                        }
                    }
                    PerformanceControlsView(patch: studio.instrumentPatch, values: $values)
                }
                if studio.patchRunning && studio.patchNativeBar, let token = studio.builderBarToken {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Builder ribbon · native Touch Bar / on-screen fallback").font(.headline)
                        Slider(value: Binding(get: { values[.init(source: .touchBar, signal: .x)] ?? 0.5 },
                                              set: { value in
                            values[.init(source: .touchBar, signal: .x)] = value
                            studio.builderBarValue(value, token: token)
                        }), in: 0...1, onEditingChanged: { editing in
                            if !editing { studio.builderBarValue(nil, token: token) }
                        })
                        Button("Release ribbon") { studio.builderBarValue(nil, token: token) }
                        Text("No native hardware detection claim. Inactive samples release after 350 ms.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                if physical && draft.routes.contains(where: { $0.source == .camera }) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(studio.patchCameraStatus).font(.headline)
                        if studio.patchAirRecordAvailable {
                            Text("Selected slot: " + (studio.patchAirLiveSelected.map { String($0) } ?? "—") + " · Sounding: " + (studio.patchAirLiveSounding.map { String($0) } ?? "—"))
                                .font(.caption.monospacedDigit())
                            HStack {
                                Button("Record diagnostic trace") { studio.startAirTrace() }.disabled(studio.patchAirRecording)
                                Button("Stop recording") { studio.stopAirTrace() }.disabled(!studio.patchAirRecording)
                                Text("\(studio.patchAirTraceCount) frames").font(.caption.monospacedDigit())
                            }
                            Text("Opt-in, in-memory derived hand coordinates only. Up to 30 seconds / 600 frames. Replay in Simulation mode after stopping live input.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Text(AirDualHandPerformance.usesDualCamera(draft.routes) ?
                             (AirStrumPerformance.usesStrum(draft.routes) ?
                              "Dual hand strings: close chord hand to arm, select 1–5 fingers, pinch helper and sweep X. Open pinch to release all strings." :
                              "Dual hand: close chord hand to arm, select 1–5 fingers, pinch helper to play. Open pinch to release notes. Optional helper axes remain active with a valid selection.") :
                             "Show one hand: X/Y are index fingertip position, gesture is thumb/index aperture relative to palm length, contact is reliable hand presence. Camera permission is required. No image recording or network.")
                            .font(.caption).foregroundStyle(.secondary)
                        if let hand = studio.patchCameraHand {
                            HStack {
                                Text("X"); ProgressView(value: hand.x)
                                Text("Y"); ProgressView(value: hand.y)
                                Text("Aperture"); ProgressView(value: hand.aperture)
                            }.font(.caption)
                        }
                        AirCalibrationPanel(patch: $draft, capture: $airRange)
                    }
                }
                if physical && draft.routes.contains(where: { $0.source == .lid }) {
                    Text(studio.patchLidStatus + (studio.patchLidDegrees.map { String(format: " · %.1f°", $0) } ?? ""))
                        .font(.caption)
                    Text("Lid angle is normalized from 5–175°. Use input calibration to limit the sweep to a comfortable range. Do not force or repeatedly move the lid.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if physical {
                    Text("Primary contact per surface; contact size is not measured pressure. The private macOS driver groups compatible external touch surfaces under Magic Mouse; device identity is not verified here. The shared monitor supports independent Touch Instrument and MIDI Helper sessions; route the dedicated MIDI source separately in the DAW. Lift or loss of input releases owned controls. No automatic pointer capture.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text("Use " + (tunedAir ? "TIHULU Air Strings MPE" : "TIHULU Instrument Builder") + " as a dedicated DAW input if MIDI is enabled. Connect a separate instrument/channel. Stop or Panic releases owned controls. Physical sessions continue across pages; simulation ends when leaving. Remote starts only explicitly; LAN requires a successful Mac-only diagnostic and trusted certificate.")
                    .font(.caption).foregroundStyle(.secondary)
            }.padding(8)
        }.id("builder-test")
    }

    private var sessionSoundSummary: String {
        let active = studio.patchRunning
        var midi = active ? studio.patchMIDIEnabled : sendMIDI
        var haptics = active ? studio.patchHapticEnabled : (gamepadHapticAvailable && sendHaptics)
        let split = active ? studio.patchGamepadOutputSelection != nil : splitGamepadOutputs
        if split {
            let selection: GamepadOutputSelection? = active ? studio.patchGamepadOutputSelection : gamepadOutputSelection
            guard active || splitGamepadAvailable, let selection,
                  let plan = GamepadOutputPlan(patch: active ? studio.instrumentPatch : draft, selection: selection) else {
                return "Review separate controller outputs before Start"
            }
            midi = plan.hasMIDI
            haptics = plan.hasHaptics
        }
        if midi && haptics { return "Sound from a DAW instrument and the Force Touch trackpad" }
        if haptics { return "Sound from the Force Touch trackpad" }
        if midi { return "Arm a receiving instrument in your DAW for sound" }
        return "Silent input check · no sound output selected"
    }

    private var commandMonitor: some View {
        GroupBox("Command monitor") {
            VStack(alignment: .leading, spacing: 4) {
                if studio.patchTunedAirActive {
                    Text("Logical router commands (before MPE channel translation). Verify wire channels and pitch bends in your DAW MIDI monitor.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                ForEach(Array(studio.patchMessages.enumerated()), id: \.offset) { item in
                    Text(item.element).font(.system(.caption, design: .monospaced))
                }
                if studio.patchMessages.isEmpty { Text("Move an input after starting the test.").foregroundStyle(.secondary) }
                DisclosureGroup("Performance diagnostics · manual snapshot", isExpanded: $performanceDiagnosticsExpanded) {
                    HStack {
                        Button("Reset timing") {
                            studio.resetBuilderPerformanceMetrics()
                            performanceReport = ""
                        }
                        Button("Refresh timing") { performanceReport = studio.builderPerformanceReport() }
                        Button("Copy report") {
                            NSPasteboard.general.clearContents()
                            NSPasteboard.general.setString(performanceReport,forType:.string)
                        }.disabled(performanceReport.isEmpty)
                    }
                    if !performanceReport.isEmpty {
                        Text(performanceReport).font(.system(.caption,design:.monospaced)).textSelection(.enabled)
                    }
                    Text("Timing resets on Start. Refresh after playing; no live timing UI or background timer is added.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                .id("builder-performance-diagnostics")
            }.frame(maxWidth: .infinity, alignment: .leading).padding(8)
        }
    }

    private var dawRoutingPanel: some View {
        let active = studio.patchRunning
        let patch = active ? studio.instrumentPatch : draft
        let midi = active ? studio.patchMIDIEnabled : sendMIDI
        let tuned = active ? studio.patchTunedAirActive : tunedAir
        let selection = active ? studio.patchGamepadOutputSelection :
            (splitGamepadOutputs && splitGamepadAvailable ? gamepadOutputSelection : nil)
        let split = active ? selection != nil : splitGamepadOutputs
        let tunedValid: Bool
        if active {
            tunedValid = studio.patchTunedAirActive
        } else if tuned, midi, syntheticSource == nil, let scale = studio.chordBank.customScale {
            tunedValid = (try? AirTunedOutput(patch:patch,scale:scale,root:studio.chordBank.root)) != nil
        } else {
            tunedValid = false
        }
        return DAWSetupAssistantView(projection:.init(patch:patch,sendMIDI:midi,tunedAir:tuned,
            splitRequested:split,splitSelection:selection,tunedAirValidated:tunedValid,
            separateRemotePlayers: active ? studio.remotePlayerMIDIPlan != nil : (physical && separateRemotePlayers)))
    }

    private var gamepadOutputPanel: some View {
        VStack(alignment:.leading,spacing:6) {
            if splitGamepadAvailable {
                Toggle("Separate outputs for each controller",isOn:$splitGamepadOutputs)
                    .disabled(studio.patchRunning)
                    .onChange(of:splitGamepadOutputs) { enabled in
                        if !enabled && !studio.patchRunning { sendMIDI = false; sendHaptics = false }
                    }
            }
            if splitGamepadOutputs && splitGamepadAvailable {
                ForEach(GamepadFrame.orderedSources.filter { source in
                    draft.routes.contains(where:{ $0.source == source })
                },id:\.self) { source in
                    Picker(GamepadFrame.slotLabel(source)+" output",selection:Binding(
                        get:{ gamepadOutputSelection.output(for:source) ?? .midi },
                        set:{ gamepadOutputSelection.setOutput($0,for:source) }
                    )) {
                        ForEach(MusicalOutput.allCases) { Text($0.rawValue).tag($0) }
                    }.disabled(studio.patchRunning)
                }
                if !splitGamepadValid {
                    Text("Different outputs cannot share a MIDI channel. Change one controller's channel in its mapping editor.")
                        .font(.caption).foregroundStyle(.orange)
                }
                Text("Output selection is frozen at Start. A controller's effects and sustain use its assigned MIDI channels.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                Toggle("Send to a DAW instrument (MIDI)",isOn:$sendMIDI)
                    .disabled(studio.patchRunning)
                if gamepadHapticAvailable {
                    Toggle("Play notes on Force Touch Trackpad",isOn:$sendHaptics)
                        .disabled(studio.patchRunning)
                    Text(sendHaptics ? (sendMIDI ? "Both · dedicated DAW MIDI + Trackpad" : "Trackpad only · no outgoing MIDI") : (sendMIDI ? "MIDI only" : "Monitor only · no sound output"))
                        .font(.caption.weight(.semibold))
                }
            }
            if !studio.patchRunning { gamepadKeyboardOutputChoice }
            if gamepadHapticAvailable {
                SharedNoteOutputSetting().disabled(studio.patchRunning)
                Text("Trackpad renders up to six folded tones in total; sustain, pitch bend (±2 semitones), CC7 and CC11 are supported. Other CCs are DAW controls, not local effects. Shared mode allows Chord Pads and Touch Bar; other haptic engines remain exclusive.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private var expressionPresetPanel: some View {
        GroupBox("Mobile Expression · note zones") {
            VStack(alignment: .leading, spacing: 8) {
                Picker(text("Device"), selection: $remoteSource) {
                    Text(text("Phone")).tag(SensorSource.phone)
                    Text(text("Tablet")).tag(SensorSource.tablet)
                }
                Picker("Notes", selection: $expressionPreset) {
                    ForEach(MobileExpressionPreset.allCases) { preset in
                        Text(preset.title).tag(preset)
                    }
                }
                if expressionPreset == .custom {
                    TextField("1–25 MIDI notes, 0–127", text: $expressionCustom)
                    Text("Enter notes in your preferred left-to-right order. Repeated notes are allowed.")
                        .font(.caption).foregroundStyle(.secondary)
                } else {
                    Stepper("Root MIDI note \(expressionRoot)", value: $expressionRoot, in: 0...115)
                }
                Stepper("MIDI channel \(expressionChannel + 1)", value: $expressionChannel, in: 0...15)
                let notes = expressionPreset.notes(root: expressionRoot, custom: expressionCustom)
                let hasExisting = draft.routes.contains {
                    $0.source == remoteSource && RemotePiano.signals.contains($0.signal)
                }
                if let notes {
                    Text("Notes: " + notes.map { String($0) }.joined(separator: ", "))
                        .font(.caption.monospacedDigit())
                } else {
                    Text("Invalid note list. Use 1–25 MIDI notes between 0 and 127.")
                        .font(.caption).foregroundStyle(.orange)
                }
                if hasExisting {
                    Text("This device already has piano or note-zone mappings. Edit them in Routes, or use another device or a new draft.")
                        .font(.caption).foregroundStyle(.orange)
                }
                Button("Add note zones + sustain") {
                    do {
                        draft = try expressionPreset.appending(to: draft, source: remoteSource,
                            channel: expressionChannel, root: expressionRoot, custom: expressionCustom)
                        routeSource = remoteSource
                        routeSearch = ""
                        physical = true
                        message = "Note zones added. Pair in Play Setup; choose Note strips on the mobile page."
                    } catch {
                        message = "Cannot add note zones: check existing mappings and route capacity."
                    }
                }.disabled(hasExisting || !draft.isValid || notes == nil ||
                            (notes?.count ?? 0) + 1 > SensorRouter.maxMappings - draft.routes.count)
                Text("Discrete MIDI notes, fixed velocity. The paired browser can use piano or note strips. Independent pitch bend, microtonal tuning and MPE are not available in this mode.")
                    .font(.caption).foregroundStyle(.secondary)
            }.padding(8)
        }
    }

    private var sharedOutputPanel: some View {
        DisclosureGroup("Shared device routing") {
            VStack(alignment: .leading, spacing: 8) {
                Text("For one instrument, assign each device a route to the same Builder port and MIDI channel. Use performance groups for separate instruments.")
                let shared = BuilderRouteTools.sharedDestinations(in: draft)
                if shared.isEmpty {
                    Text("No devices share a destination in this draft.").font(.caption)
                }
                ForEach(shared) { row in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(BuilderRouteTools.summary(row.routes[0])).bold()
                        Text(row.routes.map { "\($0.source.rawValue) · \($0.signal.rawValue) (priority \($0.priority))" }.joined(separator: ", "))
                        Text(row.heldUntilLastRelease ? "Releases after the last device lets go."
                             : "First active route in this list controls the value. Releasing it restores the next active route.")
                            .foregroundStyle(.secondary)
                    }.font(.caption)
                }
                Text(text("Connect your devices and check Connections before starting.")).font(.caption)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private var builderSessionBar: some View {
        if studio.patchRunning && studio.nativeStudioRun == nil && !studio.groupGamepadsRunning {
            HStack {
                VStack(alignment: .leading) {
                    Text(studio.instrumentPatch.name).font(.headline)
                    if !studio.disconnectedBuilderGamepads.isEmpty {
                        let players = studio.disconnectedBuilderGamepads.map { GamepadFrame.slotLabel($0) }.joined(separator: ", ")
                        Text("Disconnected: \(players). Stop Builder to bind a replacement.")
                            .font(.callout).foregroundStyle(.orange)
                    }
                }
                Spacer()
                Button("Stop Builder") {
                    guard studio.patchRunning, !studio.groupGamepadsRunning else { return }
                    studio.stopInstrumentPatch()
                }
            }
            .padding(10)
            .background(.regularMaterial)
        } else if let notice = studio.builderDeviceRecoveryNotice {
            HStack {
                Text(notice).font(.callout).foregroundStyle(.orange)
                Spacer()
                Button("Retry Builder output release") { studio.retryStoppedBuilderOutput() }
            }
            .padding(10)
            .background(.regularMaterial)
        }
    }

    private func text(_ key: String) -> String {
        macStudioText(key, language: language)
    }

    private var playSetupHeader: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                if let openStudioLibrary {
                    Button(action: openStudioLibrary) {
                        Label(text("Studios"), systemImage: "chevron.backward")
                    }
                }
                Label(text("Device mappings"), systemImage: setupDevice.symbol)
                    .font(.title3.weight(.semibold))
                Spacer(minLength: 4)
                Picker(text("Device"), selection: Binding(get: { setupDevice }, set: { selected in
                    setupDevice = selected
                    jumpToInstrument(BuilderWorkspaceSection.device.firstAnchor)
                })) {
                    ForEach(BuilderSetupDevice.allCases, id: \.self) { device in
                        Text(text(device.rawValue)).tag(device)
                    }
                }
                .labelsHidden()
                .disabled(studio.nativeStudioRun != nil)
                .accessibilityLabel(text("Device"))
            }
            Picker(text("Mapping workspace"), selection: Binding(get: { section }, set: { selected in
                jumpToInstrument(selected.firstAnchor)
            })) {
                ForEach(BuilderWorkspaceSection.allCases, id: \.self) { destination in
                    Text(text(destination.rawValue)).tag(destination)
                }
            }
            .pickerStyle(.segmented).labelsHidden()
            .disabled(studio.nativeStudioRun != nil)
            .accessibilityLabel(text("Mapping workspace"))
            .background(StudioLayoutMarker("builder-workspace-sections"))
        }
        .padding(.horizontal, 16).padding(.vertical, 9)
    }

    private var connectionWorkspace: some View {
        VStack(alignment: .leading, spacing: 12) {
            sessionPanel
            DisclosureGroup(text("Input monitor and diagnostics"), isExpanded: $monitorExpanded) {
                commandMonitor
            }.id("builder-monitor")
        }
    }

    private var toolsWorkspace: some View {
        VStack(alignment: .leading, spacing: 12) {
            instrumentShortcuts.id("builder-tools")
            keyboardSetupPanel.id("builder-keyboard-setup")
            DisclosureGroup(text("Instrument templates"), isExpanded: $templatesExpanded) {
                quickStartPanel { jumpToInstrument("builder-test") }
            }.id("builder-templates")
            DisclosureGroup(text("Ensemble templates"), isExpanded: $ensembleExpanded) {
                ensembleTemplates
            }
            CustomSurfacePadEditor(expanded: $customPadsExpanded).id("builder-custom-pads")
            PerformanceGroupEditorView(currentPatch: draft, editInBuilder: { patch in
                replaceDraft(with: patch)
            }, starter: $groupStarter, showDepthSetup: $showDepthSetup, setupExpanded: $groupsSetupExpanded,
               prepareNetworkCheck: {
                guard let networkPatch = MusicianQuickStart.webcamSolo.patch() else { return }
                replaceDraft(with: networkPatch, prepareNative: true, anchor: "builder-remote-pairing")
            }).disabled(studio.patchRunning).id("builder-groups")
        }
    }

    private var instrumentShortcuts: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 145), alignment: .leading)],
                  alignment: .leading, spacing: 8) {
            WebcamMusicLauncher(canPrepareInstrument: !studio.patchRunning && !studio.groupGamepadsRunning,
                prepareLogic: { preset in
                    guard let patch = preset.patch() else { return }
                    if preset == .webcamSolo { setupDevice = .phone }
                    let anchor = preset == .webcamSolo ? "builder-remote-pairing" : "builder-webcam-start"
                    replaceDraft(with: patch, prepareNative: true, anchor: anchor, forDAW: true)
                }, showDuoSetup: {
                    quickStart = .webcamDuo
                    jumpToInstrument("builder-templates")
                }, showFourPlayerSetup: {
                    groupStarter = .webcamQuartet
                    showDepthSetup = false
                    jumpToInstrument("builder-groups")
                })
                .background(StudioLayoutMarker("play-setup-camera-menu"))
            Menu("More instruments") {
                Button("Air Drums") { showAirDrumStudio = true }
                    .disabled(studio.patchRunning || studio.groupGamepadsRunning)
                Button("MIDI keyboard") { jumpToInstrument("builder-keyboard-setup") }
                Button("Air & Motion") { jumpToInstrument("builder-air-motion") }
                Button("Design custom pads") { jumpToInstrument("builder-custom-pads") }
                Button("Show chord pads", action: openChordPads)
            }.background(StudioLayoutMarker("play-setup-instruments-menu"))
            Menu("Jam & groups") {
                Button(text("Instrument Groups")) {
                    showDepthSetup = false
                    jumpToInstrument("builder-groups")
                }
                Button("Four camera players") {
                    groupStarter = .webcamQuartet
                    showDepthSetup = false
                    jumpToInstrument("builder-groups")
                }
                Button("Three cameras + Air Drums") {
                    groupStarter = .webcamAirDrums
                    showDepthSetup = false
                    jumpToInstrument("builder-groups")
                }
                Button(text("Ensemble templates")) { jumpToInstrument("builder-jam-setup") }
            }.background(StudioLayoutMarker("play-setup-groups-menu"))
            Menu("Edit & presets") {
                Button("Saved instrument") { jumpToInstrument("builder-saved-instrument") }
                Button(text("Instrument templates")) { jumpToInstrument("builder-templates") }
                Button("Edit routes") { jumpToInstrument("builder-route-editor") }
                Button("Session inputs & outputs") { jumpToInstrument("builder-test") }
                Button("Performance diagnostics") { jumpToInstrument("builder-performance-diagnostics") }
            }.background(StudioLayoutMarker("play-setup-editor-menu"))
        }
        .controlSize(.regular)
    }

    private func jumpToInstrument(_ anchor: String) {
        setupAnchor = anchor
        setupJump &+= 1
    }

    private func revealSetupAnchor(_ anchor: String) {
        section = .containing(anchor)
        if let editor = BuilderAssignmentEditor.containing(anchor) { assignmentEditor = editor }
        switch anchor {
        case "builder-jam-setup": ensembleExpanded = true
        case "builder-groups":
            if !showDepthSetup { groupsSetupExpanded = true }
        case "builder-templates": templatesExpanded = true
        case "builder-keyboard-setup": keyboardSetupExpanded = true
        case "builder-custom-pads": customPadsExpanded = true
        case "builder-gamepad-binding": inputDetailsExpanded = true
        case "builder-monitor": monitorExpanded = true
        case "builder-performance-diagnostics":
            monitorExpanded = true
            performanceDiagnosticsExpanded = true
        default: break
        }
    }

    private var keyboardSetupPanel: some View {
        DisclosureGroup("Set up a MIDI keyboard", isExpanded: $keyboardSetupExpanded) {
            VStack(alignment: .leading, spacing: 8) {
                KeyboardScaleInputPanel(scale: studio.chordBank.keyboardScale,
                                        tonic: studio.chordBank.root, scaleName: studio.chordBank.scaleName)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var deviceConnectionPanel: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(text(setupDevice.connectionHint)).font(.callout.weight(.medium))
                    Text(setupDevice == .lidar ? text("Instrument Groups") :
                        text(studio.patchRunning ? "Running mapping" : "Current draft") + " · " +
                            (studio.patchRunning ? studio.instrumentPatch.name : draft.name))
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                Text(text(deviceConnectionStatus)).font(.caption.weight(.medium))
                    .multilineTextAlignment(.trailing).foregroundStyle(.secondary)
            }
            Divider()
            if studio.groupGamepadsRunning {
                HStack {
                    Text(text("An instrument group is running. Stop it before starting a new mapping.")).font(.callout)
                    Button(text("Open group session")) { jumpToInstrument("builder-groups") }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                switch setupDevice {
                case .gamepad:
                    if let notice = studio.builderDeviceRecoveryNotice {
                        Text(notice).foregroundStyle(.orange)
                        if studio.patchKeyboardGamepadSession != nil {
                            Text("If the original keyboard still shows a release failure, retry Stop there first.")
                                .font(.caption)
                        }
                        Button("Retry Builder output release") { studio.retryStoppedBuilderOutput() }
                            .accessibilityHint(notice)
                    } else {
                        gamepadQuickSetup
                    }
                case .phone, .tablet:
                    mobileQuickSetup
                case .lidar:
                    lidarQuickSetup
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var deviceConnectionStatus: String {
        if studio.builderDeviceRecoveryNotice != nil && setupDevice != .lidar { return "Needs attention" }
        switch setupDevice {
        case .gamepad:
            if studio.patchRunning {
                guard setupDevice.hasRoutes(in: studio.instrumentPatch) else { return "Another mapping is running" }
                if !studio.patchPhysical { return "Simulation running" }
                return studio.disconnectedBuilderGamepads.isEmpty ? "Session running" : "Controller disconnected"
            }
            if studio.gamepadChoices.isEmpty { return "Find a controller to connect" }
            return gamepadBindingsReady && !gamepadRequired.isEmpty ? "Controllers selected" : "Controller selection needed"
        case .phone, .tablet:
            if studio.patchRunning && !setupDevice.hasRoutes(in: studio.instrumentPatch) { return "Another mapping is running" }
            guard studio.patchRunning, let endpoint = studio.patchRemoteEndpoint else { return "No browser connected" }
            if endpoint.isLoopback { return "Mac connection check" }
            guard studio.patchRemoteReady && studio.patchRemotePageReady else { return "Starting listener…" }
            let count = studio.patchRemotePeers.count
            return count == 0 ? "Waiting for a browser" : "\(count) · " + text("paired with this session")
        case .lidar:
            return StudioController.groupRemoteStartEnabled ? "Native companion required" : "Assignment design available"
        }
    }

    @ViewBuilder private var mobileQuickSetup: some View {
        if let source = setupDevice.mobileSource {
            if studio.patchRunning {
                Text(studio.patchStatus).font(.callout)
                if setupDevice.hasRoutes(in: studio.instrumentPatch) && studio.patchPhysical && studio.patchRemoteEndpoint != nil {
                    Button(text("Open connection controls")) {
                        selectPairingSource(source)
                        jumpToInstrument("builder-remote-pairing")
                    }.buttonStyle(.borderedProminent)
                } else {
                    Text(text("Stop the current Builder session to set up this device."))
                        .font(.caption).foregroundStyle(.secondary)
                }
            } else {
                mobileRolePicker(source: source)
            }
            if setupDevice.hasRoutes(in: draft) {
                DisclosureGroup("Current assignment · " + draft.name) {
                    mobileAssignmentMap(source: source)
                }
            }
            DisclosureGroup(text("Using the native companion instead?")) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(StudioController.groupRemoteStartEnabled
                         ? "Native mobile controllers use Instrument Groups and their own invitation."
                         : "This build can design native mobile assignments. Live Group Remote is disabled; use browser pairing for touch and camera controls.")
                        .font(.caption).foregroundStyle(.secondary)
                    Button(text("Open native mobile groups")) { jumpToInstrument("builder-groups") }
                }
            }
        }
    }

    private func mobileRolePicker(source: SensorSource) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker(text("Musical role"), selection: $mobileRole) {
                ForEach(PlaySetupMobileRole.allCases) { role in Text(text(role.title)).tag(role) }
            }
            Text(text(mobileRole.detail)).font(.callout)
            Text(text("Open the private invitation on the same Wi-Fi as this Mac."))
                .font(.caption).foregroundStyle(.secondary)
            if let notice = studio.builderDeviceRecoveryNotice {
                Text(notice).foregroundStyle(.orange)
            }
            HStack {
                BuilderPairingAction(recoveryNotice: studio.builderDeviceRecoveryNotice,
                                     pairTitle: text(setupDevice.hasRoutes(in: draft)
                                         ? "Connect current mapping" : "Prepare role and connect"),
                                     retry: studio.retryStoppedBuilderOutput) {
                    selectPairingSource(source)
                    if setupDevice.hasRoutes(in: draft) {
                        if physical && !tunedAir {
                            jumpToInstrument("builder-remote-pairing")
                        } else {
                            prepareNativeInput(anchor: "builder-remote-pairing")
                        }
                    } else if let patch = mobileRole.patch(source: source) {
                        replaceDraft(with: patch, prepareNative: true, anchor: "builder-remote-pairing")
                    }
                }
                .disabled(studio.groupGamepadsRunning)
                if setupDevice.hasRoutes(in: draft) {
                    Button(text("Replace with selected role")) {
                        guard let patch = mobileRole.patch(source: source) else { return }
                        selectPairingSource(source)
                        replaceDraft(with: patch, prepareNative: true, anchor: "builder-remote-pairing")
                    }
                    .disabled(studio.builderDeviceRecoveryNotice != nil || studio.groupGamepadsRunning)
                }
            }
            if setupDevice.hasRoutes(in: draft) {
                Text(text("Connect the existing controls, or replace them with this role."))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Text(text("Choose MIDI or monitor the input in Connections."))
                .font(.caption).foregroundStyle(.secondary)
            Text(text(mobileRole.firstAction))
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private var lidarQuickSetup: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(text("Move toward or away from a supported depth sensor to play note zones, control an effect, or do both."))
                .font(.callout)
            Label(text("Requires a supported phone or tablet and the native depth companion"), systemImage: "info.circle")
                .font(.caption)
            Text(text("The browser camera uses hand tracking. LiDAR uses calibrated distance from the native companion."))
                .font(.caption).foregroundStyle(.secondary)
            if StudioController.groupRemoteStartEnabled {
                Text(text("Choose a group and what distance controls, save the assignment, then use its mobile invitation. Sound is received by a DAW instrument on that group’s MIDI port."))
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                Text(text("You can design and save the assignment in this build. Live LiDAR pairing needs a build with Group Remote enabled."))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Button(text("Choose what distance controls…")) {
                showDepthSetup = true
                jumpToInstrument("builder-groups")
            }
            .buttonStyle(.borderedProminent)
            .disabled(studio.patchRunning)
            Text(text("On the device, aim the sensor at the playing area, then calibrate a comfortable near and far position."))
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private var gamepadRequired: Set<SensorSource> {
        Set(draft.routes.map(\.source)).intersection(GamepadFrame.sources)
    }

    private var gamepadOnlyDraft: Bool {
        !gamepadRequired.isEmpty && draft.isValid &&
            draft.routes.allSatisfy { GamepadFrame.sources.contains($0.source) }
    }

    private var gamepadBindingsReady: Bool {
        GamepadQuickAssignment.ready(required: gamepadRequired, selected: studio.gamepadBindings,
                                     available: Set(studio.gamepadChoices.map(\.id)))
    }

    private var gamepadQuickHasOutput: Bool {
        sendMIDI || (gamepadHapticAvailable && sendHaptics)
    }

    private var gamepadQuickSetup: some View {
        VStack(alignment: .leading, spacing: 10) {
            if studio.patchRunning && !setupDevice.hasRoutes(in: studio.instrumentPatch) {
                Button(text("Open running session")) { jumpToInstrument("builder-test") }
            } else if studio.patchRunning {
                Text(studio.patchStatus).font(.callout)
                gamepadQuickMap(studio.instrumentPatch)
                if studio.patchKeyboardGamepadSession != nil {
                    gamepadKeyboardSummary(studio.instrumentPatch)
                } else if studio.patchMIDIEnabled {
                    Text("DAW input: TIHULU Instrument Builder").font(.caption).textSelection(.enabled)
                }
                if !studio.patchMessages.isEmpty {
                    Text("Last routed command attempts (not DAW receipt):").font(.caption)
                    ForEach(Array(studio.patchMessages.suffix(4).enumerated()), id: \.offset) { entry in
                        Text(entry.element).font(.caption.monospaced()).lineLimit(1)
                    }
                }
            } else {
                Picker(text("Musical role"), selection: $gamepadQuickStyle) {
                    ForEach([MusicianQuickStart.controllerLead, .controllerDrums, .controllerHelper, .controllerDrumsHelper, .controllerDuo]) { preset in
                        Text(text(preset.title)).tag(preset)
                    }
                }
                Text(text(gamepadQuickStyle.instructions)).font(.caption).foregroundStyle(.secondary)
                if gamepadQuickStyle.usesGamepadHelperChannel {
                    Picker("Helper MIDI channel", selection: $gamepadHelperChannel) {
                        ForEach(0..<16, id: \.self) { channel in
                            Text("Channel " + String(channel + 1)).tag(channel)
                        }
                    }
                    if gamepadQuickStyle == .controllerDrumsHelper && gamepadHelperChannel == 9 {
                        Text("Choose a different Helper channel. Channel 10 is reserved for the drum kit.")
                            .font(.caption).foregroundStyle(.orange)
                    }
                }
                Button(text("Prepare mapping")) {
                    guard let next = gamepadQuickStyle.patch(helperChannel: gamepadHelperChannel) else { return }
                    replaceDraft(with: next, prepareNative: true, anchor: "builder-gamepad-quick")
                }
                .disabled(gamepadQuickStyle.patch(helperChannel: gamepadHelperChannel) == nil)
                .accessibilityHint(text(gamepadQuickStyle.title))
                if let proposed = gamepadQuickStyle.patch(helperChannel: gamepadHelperChannel),
                   !GamepadQuickPerformance.matches(draft, template: gamepadQuickStyle, helperChannel: gamepadHelperChannel) {
                    DisclosureGroup(text("Preview selected role · not applied")) {
                        GamepadPatchMapPreview(patch: proposed)
                    }
                }
                if gamepadOnlyDraft {
                    Text("Prepared mapping: " + draft.name).font(.subheadline.bold())
                    if !GamepadQuickPerformance.matches(draft, template: gamepadQuickStyle, helperChannel: gamepadHelperChannel) {
                        Text("The selected template is not applied. Prepare it to change the mapping; Start current mapping uses the routes shown below.")
                            .font(.caption).foregroundStyle(.orange)
                    }
                    DisclosureGroup(text("Prepared button and stick assignments"), isExpanded: Binding(
                        get: { assignmentsExpanded ?? (interfaceDensity == .pro) },
                        set: { assignmentsExpanded = $0 }
                    )) {
                        gamepadQuickMap(draft)
                    }
                    .onChange(of: interfaceDensity) { _ in assignmentsExpanded = nil }
                    if !physical || syntheticSource != nil || tunedAir || splitGamepadOutputs {
                        Button(text("Use this mapping in simple native mode")) {
                            prepareNativeInput(anchor: "builder-gamepad-quick")
                        }
                    }
                    Text(text("Connect your controller")).font(.headline)
                    Text(text("Pair in macOS Bluetooth settings or connect by USB. Release all controls before Start."))
                        .font(.caption).foregroundStyle(.secondary)
                    Button(text("Find controllers")) {
                        studio.refreshBuilderGamepads()
                        if let suggestion = GamepadQuickAssignment.suggest(
                            required: gamepadRequired, selected: studio.gamepadBindings,
                            available: Set(studio.gamepadChoices.map(\.id))) {
                            for source in gamepadRequired {
                                if studio.gamepadChoice(for: source) != suggestion[source] {
                                    studio.setGamepadChoice(suggestion[source], for: source)
                                }
                            }
                        }
                    }
                    ForEach(GamepadFrame.orderedSources.filter { gamepadRequired.contains($0) }, id: \.self) { source in
                        GamepadBindingPicker(slot: source, required: gamepadRequired)
                    }
                    if !gamepadBindingsReady {
                        Text(text("Each mapped slot needs a different connected controller."))
                            .font(.caption).foregroundStyle(.orange)
                    }
                    Text(text("Choose sound and start")).font(.headline)
                    if splitGamepadOutputs {
                        Text(text("Open Connections to edit separate controller outputs."))
                            .font(.caption)
                    } else {
                        Toggle(text("Sound from a DAW instrument"), isOn: $sendMIDI)
                        if gamepadHapticAvailable {
                            Toggle(text("Sound from the Force Touch trackpad"), isOn: $sendHaptics)
                        }
                    }
                    gamepadKeyboardOutputChoice
                    if !draft.routes.contains(where: { $0.destination.kind == .note }) {
                        Text("Helper mapping sends controls, not notes. Play a separate instrument; choose MIDI to DAW.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    if gamepadKeyboardTarget == nil && draft.routes.contains(where: { $0.destination.kind != .note }) && sendMIDI {
                        Text("Helper controls leave through TIHULU Instrument Builder. Route that port to the intended DAW track and channel. For a track listening to a keyboard port, select that keyboard under Helper output.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    if gamepadKeyboardTarget != nil {
                        gamepadKeyboardSummary(draft)
                    } else if sendMIDI && !splitGamepadOutputs {
                        let projection = DAWSetupProjection(patch: draft, sendMIDI: true)
                        Text("DAW input: " + (projection.port ?? "Unavailable") + " · channel(s) " + projection.channels.map { String($0.number) }.joined(separator: ", "))
                            .font(.caption.weight(.medium)).textSelection(.enabled)
                    }
                    Text(gamepadQuickHasOutput ? "For DAW MIDI, open Connections to inspect the routing assistant." : "Monitor only. Enable MIDI or an available note output to play.")
                        .font(.caption).foregroundStyle(.secondary)
                    Button(text(gamepadQuickHasOutput ? "Start current mapping" : "Start input monitor")) {
                        startPreparedPatch()
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!canStartPreparedPatch || !physical || syntheticSource != nil ||
                              tunedAir || splitGamepadOutputs || !gamepadBindingsReady)
                    if !studio.patchStatus.isEmpty { Text(studio.patchStatus).font(.caption) }
                } else if !draft.routes.isEmpty {
                    Text(text("Prepare a controller role here, or open Connections to play the current multi-device mapping."))
                        .font(.caption).foregroundStyle(.secondary)
                }
                let mappedSlots = GamepadFrame.orderedSources.filter { gamepadRequired.contains($0) }
                if mappedSlots.count > 1 {
                    Menu(text("Customize assignments")) {
                        ForEach(mappedSlots, id: \.self) { source in
                            Button(GamepadFrame.slotLabel(source)) { openGamepadAssignments(for: source) }
                        }
                    }
                } else {
                    Button(text("Customize assignments")) { openGamepadAssignments(for: mappedSlots.first ?? selectedGamepadSlot) }
                }
                Button(text("Connections")) { jumpToInstrument("builder-test") }
            }
        }
        .id("builder-gamepad-quick")
        .disabled(studio.groupGamepadsRunning)
    }

    private var gamepadKeyboardBlocker: String? {
        guard let gamepadKeyboardTarget else { return nil }
        guard physical, sendMIDI, !sendHaptics, syntheticSource == nil, !tunedAir, !splitGamepadOutputs else {
            return "Choose native inputs and MIDI only; turn off Trackpad sound, split output and simulation."
        }
        guard WorldGamepadRouting(patch: draft, target: gamepadKeyboardTarget) != nil else {
            return gamepadKeyboardTarget == .world
                ? "Prepare Gamepad Helper or Drums + Helper with Helper channel 1 for World."
                : "Prepare one Gamepad Helper or Drums + Helper with a single Helper channel."
        }
        guard !studio.ensembleRecordNext else { return "Disarm take recording before attaching the Helper." }
        guard keyboardHost.performanceRoute?.target == gamepadKeyboardTarget else {
            return gamepadKeyboardTarget == .standard
                ? "Start a Standard keyboard in Scales & Tuning."
                : "Start a World keyboard with Logic native sustain or Native MPE + Helpers."
        }
        return nil
    }

    @ViewBuilder private var gamepadKeyboardOutputChoice: some View {
        if gamepadKeyboardTarget != nil || WorldGamepadRouting(patch: draft, target: .standard) != nil {
            Picker("Helper output", selection: $gamepadKeyboardTarget) {
                Text("Instrument Builder").tag(nil as KeyboardPerformanceTarget?)
                Text("Standard keyboard").tag(Optional(KeyboardPerformanceTarget.standard))
                Text("World keyboard").tag(Optional(KeyboardPerformanceTarget.world))
            }
            .disabled(studio.patchRunning)
            .onChange(of: gamepadKeyboardTarget) { target in
                if target != nil && !studio.patchRunning {
                    sendMIDI = true
                    sendHaptics = false
                }
            }
            if let reason = gamepadKeyboardBlocker {
                Text(reason).font(.caption).foregroundStyle(.orange)
            } else if gamepadKeyboardTarget != nil {
                Text("Start current mapping to attach to this keyboard session.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private var attachedGamepadRoute: NativeKeyboardScaleHost.PerformanceRoute? {
        guard let route = keyboardHost.performanceRoute else { return nil }
        if studio.patchRunning { return studio.patchKeyboardGamepadSession == route.session ? route : nil }
        return route.target == gamepadKeyboardTarget ? route : nil
    }

    private func gamepadKeyboardSummary(_ patch: InstrumentPatch) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let route = attachedGamepadRoute {
                Text("DAW input: " + route.dawInputDescription)
                    .font(.caption.weight(.medium)).textSelection(.enabled)
            }
            Text("The keyboard wheel and existing surface Helper retain priority. The pedal remains independently owned.")
                .font(.caption).foregroundStyle(.secondary)
            if patch.routes.contains(where: { $0.destination.kind == .note && $0.destination.channel == 9 }) {
                Text("Drum track → TIHULU Instrument Builder · CH 10")
                    .font(.caption.weight(.medium)).textSelection(.enabled)
            }
            if attachedGamepadRoute?.target == .world {
                Text(keyboardHost.activeFilter?.usesNativeMPEPerformance == true
                     ? "Native MPE uses ±2 master and member bend ranges. Tihulu handles sustain."
                     : "Load the World Scripter on the receiving Logic track.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func openGamepadAssignments(for source: SensorSource) {
        selectedGamepadSlot = source
        jumpToInstrument("builder-gamepad-map")
    }

    private func gamepadQuickMap(_ patch: InstrumentPatch) -> some View {
        GamepadPatchMapPreview(patch: patch, helperChannel: attachedGamepadRoute?.channel)
    }

    private var canStartPreparedPatch: Bool {
        !studio.patchRunning && !studio.groupGamepadsRunning && draft.isValid &&
        !draft.routes.isEmpty && splitGamepadValid && gamepadKeyboardBlocker == nil &&
        (!physical || (syntheticSource.map { PhysicalPatchRuntime.supportsHybrid(draft, synthetic: $0) } ??
                      PhysicalPatchRuntime.supports(draft))) &&
        (!physical || gamepadRequired.isEmpty || gamepadBindingsReady)
    }

    private func startPreparedPatch() {
        guard canStartPreparedPatch else { return }
        studio.updateInstrumentPatch(draft)
        guard studio.savedInstrumentPatch == draft else {
            message = "Could not save this instrument. Start cancelled."
            return
        }
        values = [:]
        airRange = AirRangeCapture(signal: airRange.signal)
        studio.startInstrumentPatch(sendMIDI: sendMIDI, physical: physical,
            synthetic: physical ? syntheticSource : nil, tunedAir: tunedAir,
            sendHaptics: gamepadHapticAvailable && sendHaptics,
            gamepadOutputSelection: splitGamepadOutputs ? gamepadOutputSelection : nil,
            gamepadKeyboardTarget: gamepadKeyboardTarget)
    }

    private func selectPairingSource(_ source: SensorSource) {
        guard source != pairingSource else { return }
        // A running probe owns its own one-shot handshake and already captured its source.
        // Revoke a user invitation before a newly selected mapping can be shown.
        if !studio.patchRemoteProbeRunning { studio.cancelBuilderRemoteInvitation() }
        pairingSource = source
    }

    private func mobileAssignmentMap(source: SensorSource) -> some View {
        let routes = draft.routes.filter { $0.source == source }
        let widgets = draft.performanceLayout?.resolved(for: routes) ?? []
        return VStack(alignment: .leading, spacing: 5) {
            Text("\(setupDevice.rawValue) draft map · \(draft.name)").font(.headline)
            if routes.isEmpty {
                Text("No controls assigned.").font(.callout)
            }
            ForEach(Array(routes.prefix(4))) { route in
                mobileRouteLabel(route, widgets: widgets)
            }
            if routes.count > 4 {
                DisclosureGroup("Show \(routes.count - 4) more routes") {
                    ForEach(Array(routes.dropFirst(4))) { route in
                        mobileRouteLabel(route, widgets: widgets)
                    }
                }
            }
            Button("Edit \(setupDevice.rawValue.lowercased()) routes") {
                remoteSource = source
                routeSource = source
                routeSearch = ""
                setupAnchor = "builder-route-editor"
                setupJump &+= 1
            }
            .disabled(studio.patchRunning)
            Text("Pair the device and check incoming touch in the Mac monitor. Verify MIDI separately at the receiver.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private func mobileRouteLabel(_ route: SensorMapping, widgets: [PerformanceWidget]) -> some View {
        let input = PatchSimulation.Input(source: route.source, signal: route.signal)
        let label = widgets.first { $0.inputs.contains(input) }?.label ?? ""
        let description = BuilderRouteTools.summary(route)
        return Text(label.isEmpty ? description : "\(label) · \(description)")
            .font(.callout)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func quickStartPanel(openSetup: @escaping () -> Void) -> some View {
        GroupBox("Quick start · choose how to play") {
            VStack(alignment: .leading, spacing: 8) {
                if studio.patchRunning {
                    Text(studio.patchStatus).font(.headline)
                } else {
                    Picker("Play style", selection: $quickStart) {
                        ForEach(MusicianQuickStart.allCases) { preset in
                            Text(preset.title).tag(preset)
                        }
                    }
                    Text(quickStart.instructions).foregroundStyle(.secondary)
                    Button("Prepare instrument") {
                        guard let patch = quickStart.patch() else {
                            message = "This template is not available."
                            return
                        }
                        replaceDraft(with: patch, prepareNative: true)
                    }.buttonStyle(.borderedProminent)
                    Text("Prepares a draft for native input. Choose the output in Connections and edit the controls in Assignments.")
                        .font(.caption).foregroundStyle(.secondary)
                    if !message.isEmpty { Text(message).font(.caption) }
                }
                Button("Open Play Setup", action: openSetup)
            }.frame(maxWidth: .infinity, alignment: .leading).padding(8)
        }
    }

    private func routeEditor(_ route: Binding<SensorMapping>) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            if route.wrappedValue.pedalMode != nil {
                Text("\(route.wrappedValue.source.rawValue) · \(GamepadMappingEditor.label(route.wrappedValue.signal))")
                    .font(.headline)
                Picker("Pedal behavior",selection:route.pedalMode) {
                    Text("Hold").tag(Optional(GamepadPedalMode.hold))
                    Text("Toggle").tag(Optional(GamepadPedalMode.toggle))
                }
                Stepper("Channel \(route.wrappedValue.destination.channel+1)",value:route.destination.channel,in:0...15)
                if route.wrappedValue.destination.kind == .controlChange {
                    Stepper("Effect CC \(route.wrappedValue.destination.number)",value:route.destination.number,in:0...119)
                } else {
                    Text("Sustain · CC64").font(.caption)
                }
                parameter("Press threshold",value:route.threshold,range:0.05...1)
                parameter("Hysteresis",value:route.hysteresis,range:0...0.5)
                if !InstrumentPatch.permits(route.wrappedValue) {
                    Text("Invalid pedal target or threshold. Correct the route before saving or starting.")
                        .font(.caption).foregroundStyle(.orange)
                }
                Text("Binary effect switches share ownership. Analog calibration and smoothing do not apply. Use the gamepad map to change the physical control or destination type.")
                    .font(.caption).foregroundStyle(.secondary)
                Button("Convert to ordinary route") { route.wrappedValue.pedalMode = nil }
            } else {
            HStack {
                Picker("Source", selection: route.source) {
                    ForEach(SensorSource.legacyBuilderSources, id: \.self) { Text($0.rawValue).tag($0) }
                }
                Picker("Signal", selection: route.signal) {
                    ForEach(SensorSignal.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                Image(systemName: "arrow.right")
                Picker("Output", selection: Binding(get: { route.wrappedValue.destination.kind }, set: { kind in
                    route.wrappedValue.destination.kind = kind
                    route.wrappedValue.response = nil
                    route.wrappedValue.destination.number = kind == .note ? 60 : (kind == .controlChange ? 74 : 0)
                })) {
                    ForEach(SensorDestinationKind.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
            }
            HStack {
                Stepper("Channel \(route.wrappedValue.destination.channel + 1)", value: route.destination.channel, in: 0...15)
                if route.wrappedValue.destination.kind == .note || route.wrappedValue.destination.kind == .controlChange {
                    Stepper("Number \(route.wrappedValue.destination.number)", value: route.destination.number,
                            in: 0...(route.wrappedValue.destination.kind == .note ? 127 : 119))
                }
                Stepper("Priority \(route.wrappedValue.priority)", value: route.priority, in: -100...100)
            }
            if ContinuousResponse.isContinuous(route.wrappedValue.destination) {
                ContinuousResponsePanel(response: route.response, target: route.wrappedValue.destination,
                    permitsRelativeInput: route.wrappedValue.signal.permitsRelativeDisplacement && route.wrappedValue.pedalMode == nil)
            }
            DisclosureGroup(route.wrappedValue.signal == .airStrike ? "Strike sensitivity & velocity" : "Calibration & gate") {
                VStack(alignment: .leading, spacing: 4) {
                    Toggle("Invert", isOn: route.calibration.inverted)
                    parameter("Minimum", value: route.calibration.minimum, range: 0...1)
                    parameter("Maximum", value: route.calibration.maximum, range: 0...1)
                    parameter("Dead zone", value: route.calibration.deadZone, range: 0...0.45)
                    parameter("Curve exponent", value: route.calibration.exponent, range: 0.25...4)
                    if route.wrappedValue.signal == .airStrike {
                        parameter("Strike threshold", value: route.threshold, range: 0.10...0.95)
                        parameter("Reset gap", value: route.hysteresis, range: 0.05...0.5)
                        Text("Reset threshold: \(max(0, route.wrappedValue.threshold - route.wrappedValue.hysteresis), specifier: "%.2f") · Quiet 80 ms · Retrigger 120 ms")
                            .font(.caption)
                        Stepper("Velocity ceiling \(route.wrappedValue.velocity)", value: route.velocity, in: 1...127)
                        Text("Calibration and curve shape velocity, not onset detection. All strike routes for this source must agree on threshold and reset gap.")
                            .font(.caption).foregroundStyle(.secondary)
                    } else if route.wrappedValue.destination.kind == .note || route.wrappedValue.destination.kind == .sustain {
                        parameter("Threshold", value: route.threshold, range: 0.05...1)
                        parameter("Hysteresis", value: route.hysteresis, range: 0...0.5)
                        Stepper("Note velocity \(route.wrappedValue.velocity)", value: route.velocity, in: 1...127)
                    }
                }.padding(4)
            }
            }
        }
    }

    private func addMobilePreset(_ preset: BuilderRouteTools.MobilePreset) {
        let count = preset.missingCount(in:draft,source:remoteSource)
        do {
            draft = try preset.appending(to:draft,source:remoteSource)
            message = count == 0 ? "All controls already mapped." : "Added \(count) missing routes for \(remoteSource.rawValue)."
            routeSource = remoteSource
            routeSearch = ""
        } catch { message = "Cannot add preset: check route capacity, invalid mappings or shared release values." }
    }

    private func addDrumRoute() {
        var next = draft
        var route = drumPreset.route(source: remoteSource)
        if let existing = next.routes.first(where: { $0.source == remoteSource && $0.signal == .airStrike }) {
            route.threshold = existing.threshold
            route.hysteresis = existing.hysteresis
        }
        guard !next.routes.contains(where: { $0.source == route.source && $0.signal == .airStrike && $0.destination == route.destination }) else {
            message = "That drum is already mapped for this source."; return
        }
        next.routes.append(route)
        guard next.isValid else { message = "Cannot add drum: correct existing routes first."; return }
        draft = next
        message = "Air Drums route added. Enable acceleration on the paired device."
    }

    private func parameter(_ label: String, value: Binding<Double>, range: ClosedRange<Double>) -> some View {
        HStack {
            Text(label).frame(width: 125, alignment: .leading)
            Slider(value: value, in: range, step: 0.01)
            Text(String(format: "%.2f", value.wrappedValue)).monospacedDigit().frame(width: 55)
        }
    }

    private func replaceDraft(with replacement: InstrumentPatch, prepareNative: Bool = false, anchor: String? = nil, forDAW: Bool = false) {
        guard !studio.patchRunning else { return }
        if draft == replacement {
            if prepareNative { prepareNativeInput(anchor: anchor, forDAW: forDAW) }
            return
        }
        if dirty {
            pendingReplacement = replacement
            pendingNativePreparation = prepareNative
            pendingDAWPreparation = forDAW
            pendingSetupAnchor = anchor
            confirmReplacement = true
        } else {
            applyReplacement(replacement)
            if prepareNative { prepareNativeInput(anchor: anchor, forDAW: forDAW) }
        }
    }

    private func prepareNativeInput(anchor: String?, forDAW: Bool = false) {
        physical = true
        syntheticSource = nil
        sendMIDI = forDAW
        sendHaptics = false
        gamepadKeyboardTarget = nil
        splitGamepadOutputs = false
        tunedAir = false
        if forDAW {
            separateRemotePlayers = false
            if BuilderSetupDevice.phone.hasRoutes(in: draft) { selectPairingSource(.phone) }
            message = "MIDI output selected. Start this instrument to create TIHULU Instrument Builder in your DAW."
        } else {
            message = "MIDI and Trackpad outputs are off. Connect the selected device and check its input."
        }
        if let anchor {
            setupAnchor = anchor
        } else if BuilderSetupDevice.phone.hasRoutes(in: draft) || BuilderSetupDevice.tablet.hasRoutes(in: draft) {
            setupAnchor = "builder-remote-pairing"
        } else if BuilderSetupDevice.gamepad.hasRoutes(in: draft) {
            setupAnchor = "builder-gamepad-binding"
        } else {
            setupAnchor = "builder-test"
        }
        setupJump &+= 1
    }

    private func applyReplacement(_ replacement: InstrumentPatch) {
        draft = replacement
        gamepadKeyboardTarget = nil
        tunedAir = false
        expandedRoutes.removeAll()
        routeSource = nil
        routeSearch = ""
        if replacement == studio.savedInstrumentPatch { studio.discardBuilderDraft() }
        message = replacement == studio.savedInstrumentPatch ? "Restored saved instrument." : "Draft ready. Choose Save changes to keep it."
    }

    private func exportPatch() {
        do {
            let data = try draft.archive()
            let panel = NSSavePanel()
            panel.allowedContentTypes = [.json]
            panel.nameFieldStringValue = "TIHULU Instrument.json"
            guard panel.runModal() == .OK, let url = panel.url else { return }
            try data.write(to: url, options: .atomic)
            message = "Exported instrument."
        } catch { message = error.localizedDescription }
    }

    private func importPatch() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let url = panel.url, !studio.patchRunning else { return }
        do {
            replaceDraft(with:try InstrumentPatch.read(WorkspaceArchive.readFile(at:url)))
        } catch { message = error.localizedDescription }
    }
}

private extension View {
    /// Conceal the inspector without unmounting a live invitation or clock.
    func builderPane(visible: Bool) -> some View {
        frame(height: visible ? nil : 0, alignment: .topLeading)
            .clipped()
            .opacity(visible ? 1 : 0)
            .allowsHitTesting(visible)
            .accessibilityHidden(!visible)
            .disabled(!visible)
    }
}
#endif
