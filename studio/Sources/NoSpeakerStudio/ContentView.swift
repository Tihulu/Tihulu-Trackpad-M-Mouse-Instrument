#if os(macOS)
import SwiftUI
import Combine
import AppKit
import CoreGraphics
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac

private struct StudioInterfaceDensityKey: EnvironmentKey {
    static let defaultValue: StudioInterfaceDensity = .basic
}
private struct OpenKeyboardMIDIHelperKey: EnvironmentKey {
    static let defaultValue: (@MainActor @Sendable () -> Void)? = nil
}
private struct OpenKeyboardTouchBarKey: EnvironmentKey {
    static let defaultValue: (@MainActor @Sendable (UUID) -> Void)? = nil
}
extension EnvironmentValues {
    var studioInterfaceDensity: StudioInterfaceDensity {
        get { self[StudioInterfaceDensityKey.self] }
        set { self[StudioInterfaceDensityKey.self] = newValue }
    }
    var openKeyboardTouchBar: (@MainActor @Sendable (UUID) -> Void)? {
        get { self[OpenKeyboardTouchBarKey.self] }
        set { self[OpenKeyboardTouchBarKey.self] = newValue }
    }
    var openKeyboardMIDIHelper: (@MainActor @Sendable () -> Void)? {
        get { self[OpenKeyboardMIDIHelperKey.self] }
        set { self[OpenKeyboardMIDIHelperKey.self] = newValue }
    }
}

private struct VoiceDraft {
    var text: String = StudioController.startupGreeting
    var selectedLanguage: VoiceLanguage = .turkish
    var selectedVoice: String = ""
}

private struct TouchDraft: Codable {
    var root: Int = 67
    var scale: TouchScale = .pentatonic
    var fretless: Bool = false
    var zoneWidth: Double = 1.0
    var pitchSpan: Double = 24.0
    var surfaceSelection: TouchSurfaceSelection = .trackpad
    var triggerMode: TouchTriggerMode = .touch
    var pressThreshold: Double = 0.5
    var velocityFromPressure: Bool = false
    var fixedVelocity: Int = 100
    var pressureToExpression: Bool = true
    var localHapticSound: Bool = true
    var multiTouch: Bool = true
    var midiMode: TouchMIDIMode = .standard
    var midiChannel: Int = 1
    // Optional for backward-compatible workspace decoding; nil means shared.
    var separateMouseMIDIChannel: Int? = nil
    var independentDAWSustain: Bool? = nil
    var trackpadInstrument: SurfaceInstrumentMode = .melodic
    var magicMouseInstrument: SurfaceInstrumentMode = .melodic
    var trackpadOutput: SurfaceOutputRoute = .trackpadHaptic
    var magicMouseOutput: SurfaceOutputRoute = .midiInstrument
    var drumLayout: DrumPadLayout = .standard12
    var stringLayout: StringSurfaceLayout? = nil
    var mouseStringLayout: StringSurfaceLayout? = nil
    var sustainEnabled: Bool = false
    var sustainTrackpadEnabled: Bool = true
    var sustainTrackpadGesture: TrackpadSustainGesture = .contactThreshold
    var sustainTrackpadThreshold: Double = 0.55
    var sustainTrackpadSensor: TrackpadSustainSensor = .contactSize
    var sustainMouseEnabled: Bool = false
    var sustainMouseGesture: MagicMouseSustainGesture = .touchHold
    var sustainMouseTapThreshold: Double? = nil
}

private struct HelperDraft: Codable {
    var surfaceSelection: TouchSurfaceSelection = .trackpad
    var sendToDAW: Bool = true
    var localSound: Bool = false
    var targetChannel: Int = 1
    var pitchBendRange: Int = 12
    var vibratoCC: Int = 1
    var expressionCC: Int = 11
    var vibratoEnabled: Bool = false
    var pitchBendEnabled: Bool = false
    var expressionEnabled: Bool = false
    var sustainEnabled: Bool = true
    var trackpadSustainEnabled: Bool = true
    var trackpadSustainThreshold: Double = 0.55
    var trackpadSustainSensor: TrackpadSustainSensor = .contactSize
    var trackpadSustainGesture: TrackpadSustainGesture = .contactThreshold
    var magicMouseSustainEnabled: Bool = false
    var magicMouseSustainGesture: MagicMouseSustainGesture = .touchHold
    var magicMouseTapThreshold: Double? = nil
    var sharePedalSurface: Bool? = nil
    var configureReceiverBendRange:Bool? = nil
    var worldLogic: Bool? = nil // Older workspaces stored only the World choice.
    var keyboardTarget: KeyboardPerformanceTarget? = nil
    var selectedKeyboardTarget: KeyboardPerformanceTarget? {
        get { keyboardTarget ?? (worldLogic == true ? .world : nil) }
        set {
            keyboardTarget = newValue
            worldLogic = nil
        }
    }
}

private struct NoteDraft: Codable {
    var notes: [Int?] = Array(repeating: nil, count: 16)
    var selectedMIDI: Int = 72
    var velocity: Double = 0.85
    var loop: Bool = false
    var groove: GrooveSettings?
    var output: MusicalOutput?
}

/// A saved workspace is declarative settings, not an executable instrument or a
/// running session. It deliberately excludes voice text, files, permissions,
/// remote addresses and capture shortcuts.
private struct WorkspaceSettings: Codable {
    var touch: TouchDraft
    var helper: HelperDraft
    var notes: NoteDraft
    var drums: DrumDraft
    var bpm: Double
    var orientation: SurfaceOrientation
    var touchTuning: WorkspaceTouchTuning? = nil

    var isValid: Bool {
        (touchTuning?.isValid ?? true) &&
        (24...96).contains(touch.root) &&
        (0.5...2.0).contains(touch.zoneWidth) &&
        (1...96).contains(touch.pitchSpan) &&
        (0.1...1).contains(touch.pressThreshold) &&
        (1...127).contains(touch.fixedVelocity) &&
        (1...16).contains(touch.midiChannel) &&
        (touch.separateMouseMIDIChannel.map { (1...16).contains($0) } ?? true) &&
        (touch.stringLayout?.isValid ?? true) &&
        (touch.mouseStringLayout?.isValid ?? true) &&
        (0.1...1).contains(touch.sustainTrackpadThreshold) &&
        (0...1).contains(touch.sustainMouseTapThreshold ?? 0) &&
        (1...16).contains(helper.targetChannel) &&
        [2, 5, 12, 24].contains(helper.pitchBendRange) &&
        (0...127).contains(helper.vibratoCC) &&
        (0...127).contains(helper.expressionCC) &&
        (!helper.sendToDAW || HelperCCPolicy.permits(vibrato:helper.vibratoEnabled,expression:helper.expressionEnabled,
            vibratoCC:helper.vibratoCC,expressionCC:helper.expressionCC)) &&
        (0.1...1).contains(helper.trackpadSustainThreshold) &&
        (0...1).contains(helper.magicMouseTapThreshold ?? 0) &&
        notes.notes.count == 16 &&
        notes.notes.allSatisfy { $0.map { (0...127).contains($0) } ?? true } &&
        (48...95).contains(notes.selectedMIDI) &&
        (0.1...1).contains(notes.velocity) &&
        (notes.groove?.isValid ?? true) && drums.isValid &&
        (20...300).contains(bpm)
    }

}


struct ContentView: View {
    @EnvironmentObject private var studio: StudioController
    @ScaledMetric(relativeTo: .body) private var sessionStopWidth: CGFloat = 180
    @ObservedObject private var navigation: StudioNavigation
    @ObservedObject private var routes: StudioLiveRoutes

    let openRoutesWindow: () -> Void
    let showMainWindow: () -> Void

    init(navigation: StudioNavigation, routes: StudioLiveRoutes, openRoutesWindow: @escaping () -> Void,
         showMainWindow: @escaping () -> Void) {
        self.routes = routes
        self.navigation = navigation
        self.openRoutesWindow = openRoutesWindow
        self.showMainWindow = showMainWindow
    }

    private var macSection: MacStudioSection { navigation.macSection }
    @State private var hapticsSource: MacHapticsSource = .midi
    @AppStorage("macStudioLanguage") private var studioLanguage = "en"

    private var mode: StudioMode? {
        get { navigation.selection }
        nonmutating set { navigation.selection = newValue }
    }
    private var editor: StudioMode {
        mode == .macStudio ? macSection.editor(for: hapticsSource) : (mode ?? .performance)
    }

    private var touchBarPresentation: TouchBarModeView.Presentation {
        guard mode == .macStudio else { return .combined }
        return macSection == .lidPedal ? .lid : .bar
    }

    @State private var voiceDraft = VoiceDraft()
    @State private var touchDraft = TouchDraft()
    @State private var helperDraft = HelperDraft()
    @State private var noteDraft = NoteDraft()
    @State private var tapTempo = TapTempo()
    @AppStorage("TIHULU.interfaceDensity.v1") private var interfaceDensity: StudioInterfaceDensity = .basic
    @State private var captureControlsOverride: Bool?
    @State private var captureShortcutRecording = false
    private var captureControlsVisible: Bool {
        interfaceDensity.showsCaptureControls(override: captureControlsOverride, armed: studio.captureArmed,
                                              captured: studio.pointerCaptured, recording: captureShortcutRecording)
    }
    @State private var showChordStrip = false
    @State private var workspaceName = "Untitled Workspace"
    @State private var workspaceMessage = ""
    @State private var pendingWorkspace: QuickWorkspace?
    @State private var preparedWorkspace: QuickWorkspace?
    @State private var setupDevice: BuilderSetupDevice?
    @State private var customSetup = false
    @State private var builderSection = BuilderWorkspaceSection.device
    @State private var builderAnchor: String?
    @State private var setupGamepadStyle: MusicianQuickStart?
    @State private var openKeyboardGuide = false

    private var workspaceBlockers: [String] {
        var blockers: [String] = []
        if routes.pocketArmed || routes.gamepadArmed { blockers.append(macStudioText("Live Routes", language: studioLanguage)) }
        if studio.touchRunning { blockers.append("Touch Instrument") }
        if studio.midiHelperRunning { blockers.append("MIDI Helper") }
        if studio.midiRunning { blockers.append("MIDI Bridge") }
        if studio.sequenceRunning { blockers.append("Sequencer MIDI") }
        if studio.patchRunning { blockers.append("Instrument Builder") }
        if studio.nativeHand.run != nil || studio.nativeHand.hasPendingCleanup { blockers.append("Hand Studio") }
        if studio.nativeGamepad.run != nil || studio.nativeGamepad.hasPendingCleanup { blockers.append("Gamepad Studio") }
        if studio.speakerBusy { blockers.append("Trackpad Speaker") }
        if studio.chordArmed { blockers.append("Chord Pads") }
        if studio.touchBarOutputArmed || studio.touchBarSustainOn || studio.touchBarKeyboardSession != nil { blockers.append("Touch Bar output / sustain") }
        if studio.isPlaying { blockers.append("Playback") }
        if studio.liveHingeEnabled || studio.tiltSimulator.armed { blockers.append("Tilt") }
        if studio.captureArmed || studio.pointerCaptured { blockers.append("Global Capture") }
        if studio.groupGamepadsRunning { blockers.append("Instrument Groups") }
        if studio.customPadOrGroupRecoveryBlocked { blockers.append("Custom Pad / group MIDI recovery") }
        if studio.stoppedBuilderKeyboardNeedsRelease { blockers.append("Builder keyboard Helper release") }
        if studio.sequenceCleanupPending { blockers.append("Sequencer MIDI recovery") }
        return blockers
    }
    private var workspaceEditable: Bool { workspaceBlockers.isEmpty }

    private var sidebar: some View {
        VStack(spacing: 0) {
            Button { mode = .performance } label: {
                HStack(spacing: 8) {
                    Label(macStudioText("Performance", language: studioLanguage), systemImage: icon(for: .performance))
                        .font(.headline)
                    Spacer(minLength: 0)
                }
                .padding(9)
                .background((mode ?? .performance) == .performance ? Color.accentColor.opacity(0.18) : Color.clear,
                            in: RoundedRectangle(cornerRadius: 6))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits((mode ?? .performance) == .performance ? .isSelected : [])
            .padding(8)
            .background(StudioLayoutMarker("home"))
            Divider()
            List(selection: $navigation.selection) {
                ForEach(StudioMode.navigationSections.indices, id: \.self) { index in
                    let section = StudioMode.navigationSections[index]
                    let items = section.modes.filter { $0 != .performance }
                    if !items.isEmpty {
                        Section(macStudioText(section.title, language: studioLanguage)) {
                            ForEach(items) { item in
                                HStack {
                                    Label(macStudioText(item.navigationTitle, language: studioLanguage), systemImage: icon(for: item))
                                        .lineLimit(1)
                                    Spacer(minLength: 2)
                                    if isSessionActive(item) {
                                        Circle().fill(Color.green).frame(width: 7, height: 7)
                                            .accessibilityLabel(macStudioText("Session active", language: studioLanguage))
                                    }
                                }.tag(item)
                            }
                        }
                    }
                }
            }
            .listStyle(.plain)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .layoutPriority(1)
            Divider()
            VStack(alignment: .leading, spacing: 6) {
                Picker(macStudioText("Language", language: studioLanguage), selection: $studioLanguage) {
                    Text(verbatim: "English").tag("en")
                    Text(verbatim: "T\u{00FC}rk\u{00E7}e").tag("tr")
                }.pickerStyle(.menu)
                Picker(macStudioText("Interface", language: studioLanguage), selection: $interfaceDensity) {
                    ForEach(StudioInterfaceDensity.allCases) { Text(macStudioText($0.rawValue, language: studioLanguage)).tag($0) }
                }
                .pickerStyle(.segmented)
                .accessibilityLabel(macStudioText("Interface detail level", language: studioLanguage))
                attribution
            }
            .padding(8)
            .fixedSize(horizontal: false, vertical: true)
            .background(StudioLayoutMarker("density"))
        }
        .background(.regularMaterial)
        .frame(width: 235)
    }

    var body: some View {
        GeometryReader { windowViewport in
            HStack(spacing: 0) {
                sidebar
                Divider()
                VStack(spacing: 0) {
                    transport(height: windowViewport.size.height)
                        .layoutPriority(2)
                        .background(.regularMaterial)
                        .background(StudioLayoutMarker("transport"))
                if let notice = studio.touchRecoveryNotice {
                    ScrollView {
                    HStack(alignment: .firstTextBaseline) {
                        Label(notice, systemImage: "exclamationmark.triangle")
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer()
                        Button("Diagnostics") { mode = .diagnostics }
                        Button("Dismiss") { studio.touchRecoveryNotice = nil }
                    }.font(.callout).padding(8)
                    }
                    .frame(maxHeight: 68)
                }
                Divider()
                if mode == .macStudio {
                    MacStudioControls(section: $navigation.macSection, haptics: $hapticsSource, language: studioLanguage,
                                      openRoutes: { mode = .liveRoutes })
                    Divider()
                }
                if let preparedWorkspace, editor == .touch || editor == .midiHelper {
                    ScrollView { quickStartNotice(preparedWorkspace) }
                        .frame(maxHeight: 64)
                    Divider()
                }
                if showChordStrip && editor != .chords && !(editor == .touchBar && touchBarPresentation != .lid && studio.touchBarProfile.zones.contains(.chords)) {
                    ScrollView {
                        ChordPadPanel(compact: true).padding(8)
                    }
                    .frame(height: min(150, windowViewport.size.height * 0.20))
                    .background(StudioLayoutMarker("chords"))
                    Divider()
                }
                // A page must not size the window or move the transport above its visible bounds.
                // Its own scroll view receives the remaining finite viewport.
                GeometryReader { pageViewport in
                Group {
                    switch editor {
                    case .performance: PerformanceOverview(
                        nativeHand: studio.nativeHand, nativeGamepad: studio.nativeGamepad,
                        openRoom: { room in allInstruments(); navigation.playRoom = room },
                        open: { mode = $0 },
                        routes: routes,
                        openHardware: { section in navigation.macSection = section; mode = .macStudio },
                        openRoute: { focus in navigation.routeFocus = focus; mode = .liveRoutes },
                        workspaceName: workspaceName,
                        workspaceMessage: workspaceMessage, workspaceBlockers: workspaceBlockers,
                        choose: { pendingWorkspace = $0 }, save: saveWorkspace, load: loadWorkspace
                    )
                    case .liveRoutes:
                        ScrollView {
                            VStack(alignment: .trailing, spacing: 12) {
                                Button(action: openRoutesWindow) {
                                    Label(macStudioText("Open Live Routes Window", language: studioLanguage), systemImage: "macwindow.badge.plus")
                                }
                                LiveRoutesView(openSetup: { mode = .mapping }, openMIDI: { navigation.midiDirection = .receive; mode = .midi },
                                               openDiagnostics: navigation.openMotorDiagnostics, focus: $navigation.routeFocus)
                            }.padding(20)
                        }
                    case .macStudio:
                        PerformanceStageView(openSetup: allInstruments, openMIDI: { mode = .midi }, openKeyboard: keyboardEditor,
                                             drumDraft: $navigation.drumDraft, destination: openNativeDestination)
                    case .mapping: playSetupWorkspace
                    case .xboxStudio: deviceStudio(.gamepad)
                    case .cameraStudio: deviceStudio(.hand)
                    case .chords: ChordPadPanel(compact: false, openTheory: { mode = .theory })
                    case .theory: MusicTheoryView(openKeyboardGuide: openKeyboardGuide)
                    case .voice: VoiceModeView(text: $voiceDraft.text, selectedLanguage: $voiceDraft.selectedLanguage, selectedVoice: $voiceDraft.selectedVoice)
                    case .touch: TouchInstrumentView(openChords: { mode = .chords }, openTheory: { mode = .theory }, root: $touchDraft.root, scale: $touchDraft.scale, fretless: $touchDraft.fretless, zoneWidth: $touchDraft.zoneWidth, pitchSpan: $touchDraft.pitchSpan, surfaceSelection: $touchDraft.surfaceSelection, triggerMode: $touchDraft.triggerMode, pressThreshold: $touchDraft.pressThreshold, velocityFromPressure: $touchDraft.velocityFromPressure, fixedVelocity: $touchDraft.fixedVelocity, pressureToExpression: $touchDraft.pressureToExpression, localHapticSound: $touchDraft.localHapticSound, multiTouch: $touchDraft.multiTouch, midiMode: $touchDraft.midiMode, midiChannel: $touchDraft.midiChannel, separateMouseMIDIChannel: $touchDraft.separateMouseMIDIChannel, independentDAWSustain: $touchDraft.independentDAWSustain, trackpadInstrument: $touchDraft.trackpadInstrument, magicMouseInstrument: $touchDraft.magicMouseInstrument, trackpadOutput: $touchDraft.trackpadOutput, magicMouseOutput: $touchDraft.magicMouseOutput, drumLayout: $touchDraft.drumLayout, stringLayout: $touchDraft.stringLayout, mouseStringLayout: $touchDraft.mouseStringLayout, sustainEnabled: $touchDraft.sustainEnabled, sustainTrackpadEnabled: $touchDraft.sustainTrackpadEnabled, sustainTrackpadGesture: $touchDraft.sustainTrackpadGesture, sustainTrackpadThreshold: $touchDraft.sustainTrackpadThreshold, sustainTrackpadSensor: $touchDraft.sustainTrackpadSensor, sustainMouseEnabled: $touchDraft.sustainMouseEnabled, sustainMouseGesture: $touchDraft.sustainMouseGesture, sustainMouseTapThreshold: $touchDraft.sustainMouseTapThreshold)
                    case .midiHelper: MIDIHelperView(openDeviceRouting: { setupGamepadStyle = nil; mode = .mapping }, openGamepad: { openGamepad(.controllerHelper) }, surfaceSelection: $helperDraft.surfaceSelection, sendToDAW: $helperDraft.sendToDAW, localSound: $helperDraft.localSound, targetChannel: $helperDraft.targetChannel, pitchBendRange: $helperDraft.pitchBendRange, vibratoCC: $helperDraft.vibratoCC, expressionCC: $helperDraft.expressionCC, vibratoEnabled: $helperDraft.vibratoEnabled, pitchBendEnabled: $helperDraft.pitchBendEnabled, expressionEnabled: $helperDraft.expressionEnabled, sustainEnabled: $helperDraft.sustainEnabled, trackpadSustainEnabled: $helperDraft.trackpadSustainEnabled, trackpadSustainThreshold: $helperDraft.trackpadSustainThreshold, trackpadSustainSensor: $helperDraft.trackpadSustainSensor, trackpadSustainGesture: $helperDraft.trackpadSustainGesture, magicMouseSustainEnabled: $helperDraft.magicMouseSustainEnabled, magicMouseSustainGesture: $helperDraft.magicMouseSustainGesture, magicMouseTapThreshold: $helperDraft.magicMouseTapThreshold, sharePedalSurface:$helperDraft.sharePedalSurface,configureReceiverBendRange:$helperDraft.configureReceiverBendRange, keyboardTarget: $helperDraft.selectedKeyboardTarget)
                    case .touchBar: TouchBarModeView(presentation: touchBarPresentation)
                    case .notes: NoteSequencerView(notes: $noteDraft.notes, selectedMIDI: $noteDraft.selectedMIDI, velocity: $noteDraft.velocity, loop: $noteDraft.loop, groove: $noteDraft.groove, output: $noteDraft.output)
                    case .drums: DrumSequencerView(openGamepad: { openGamepad(.controllerDrums) }, draft: $navigation.drumDraft)
                    case .midi: MIDIModeView(direction: $navigation.midiDirection, open: { mode = $0 })
                    case .audio: AudioFileModeView()
                    case .speaker: SpeakerModeView()
                    case .diagnostics: DiagnosticsView(openRoutes: { mode = .liveRoutes }).id(navigation.motorDiagnosticsRequest)
                    case .about: AboutView()
                    }
                }
                .frame(width: max(0, pageViewport.size.width), height: max(0, pageViewport.size.height), alignment: .topLeading)
                .clipped()
                .background(StudioLayoutMarker("page-" + String(describing: mode ?? .performance)))
                }
                .frame(minHeight: 0)
                .background(StudioLayoutMarker("page"))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .environment(\.studioInterfaceDensity, interfaceDensity)
        .environment(\.openKeyboardMIDIHelper, { mode = .midiHelper })
        .environment(\.openKeyboardTouchBar, { session in
            studio.attachTouchBarToKeyboard(session: session)
            mode = .touchBar
        })
        .task(id: navigation.nativeDestination?.id) {
            guard let request = navigation.nativeDestination else { return }
            navigation.nativeDestination = nil
            openNativeDestination(request.destination)
        }
        .onChange(of:interfaceDensity) { _ in captureControlsOverride = nil }
        .onChange(of: macSection) { section in
            if section == .haptics { navigation.midiDirection = .receive }
        }
        .onChange(of: mode) { destination in
            if destination != .mapping { setupDevice = nil; setupGamepadStyle = nil; customSetup = false; builderSection = .device; builderAnchor = nil; navigation.playRoom = nil }
            if destination != .theory { openKeyboardGuide = false }
        }
        .alert("Tihulu Instrument", isPresented: Binding(
            get: { studio.lastError != nil },
            set: { if !$0 { studio.lastError = nil } }
        )) {
            Button("OK") { studio.lastError = nil }
        } message: { Text(studio.lastError ?? "Unknown error") }
        .confirmationDialog("Replace instrument and helper settings?", isPresented: Binding(
            get: { pendingWorkspace != nil },
            set: { if !$0 { pendingWorkspace = nil } }
        ), titleVisibility: .visible, presenting: pendingWorkspace) { template in
            Button("Prepare " + template.rawValue) {
                prepareWorkspace(template)
                pendingWorkspace = nil
            }
            Button("Cancel", role: .cancel) { pendingWorkspace = nil }
        } message: { _ in
            Text("This replaces the instrument and helper drafts and resets the Touch custom scale to the built-in preset. Your chord-bank scale and sequencer patterns remain unchanged. Nothing starts automatically.")
        }
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.didBecomeKeyNotification)) { _ in
            studio.attachNativeTouchBarToWindow()
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didResignActiveNotification)) { _ in
            studio.releaseChordPads()
            studio.releaseTouchBarPerformance()
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in
            studio.liveRoutes.stopAll()
            PerformanceStudioWindow.closeAll()
            NativeKeyboardScaleHost.shared.stop()
            studio.stopPlayWorkspaceInputs()
            studio.disarmChordPads()
            studio.disarmTouchBarOutput()
        }
        .onDisappear {
            if studio.touchBarKeyboardSession != nil { studio.releaseTouchBarPerformance() }
            if navigation.studioWindows.openRooms.isEmpty {
                studio.stopPlayWorkspaceInputs()
            } else {
                if studio.nativeStudioRun?.preset.mobile == nil { studio.stopInstrumentPatch() }
                if !studio.pocketDrumsPlaying { studio.stopLiveSequence() }
            }
            studio.disarmChordPads()
            studio.disarmTouchBarOutput()
        }
        .onAppear {
            studio.installTouchBar()
            studio.playStartupGreetingOnce()
        }
        .task { await auditWindowLayoutIfRequested() }
    }

    private func allInstruments() {
        customSetup = false
        setupDevice = nil
        setupGamepadStyle = nil
        builderSection = .device
        builderAnchor = nil
        navigation.playRoom = nil
        mode = .mapping
    }

    private func keyboardEditor() { openKeyboardGuide = true; mode = .theory }

    private func openBuilder(_ device: BuilderSetupDevice? = nil, section: BuilderWorkspaceSection = .device, anchor: String? = nil) {
        setupDevice = device
        setupGamepadStyle = nil
        builderSection = section
        builderAnchor = anchor
        customSetup = true
        mode = .mapping
    }

    private func openNativeDestination(_ destination: NativePlayDestination) {
        switch destination {
        case .library: allInstruments()
        case let .instrument(room):
            allInstruments()
            navigation.playRoom = room
        case let .builder(device, section, anchor): openBuilder(device, section: section, anchor: anchor)
        case .keyboard: keyboardEditor()
        case .drums: mode = .drums
        case .xbox: navigation.routeFocus = .xbox; mode = .liveRoutes
        }
    }

    private func deviceStudio(_ room: PlayStudio) -> some View {
        NativePlayStudioRoom(room: room, drumDraft: $navigation.drumDraft, destination: openNativeDestination)
    }

    @ViewBuilder private var playSetupWorkspace: some View {
        if customSetup || setupDevice != nil {
            InstrumentBuilderView(openChordPads: { showChordStrip = true }, initialDevice:setupDevice,
                                  initialGamepadStyle:setupGamepadStyle, openStudioLibrary:allInstruments,
                                  initialSection:builderSection, initialAnchor:builderAnchor)
        } else if let room = navigation.playRoom {
            deviceStudio(room)
        } else {
            PlayStudioLibrary(language:studioLanguage, windows:navigation.studioWindows,
                              select:{ navigation.playRoom = $0 }, openWindow: { room in
                navigation.studioWindows.open(room, studio:studio, navigation:navigation, showMain:showMainWindow)
            }, hardware:{ control in
                switch control {
                case .trackpad, .mouse:
                    if !studio.touchRunning { touchDraft.surfaceSelection = control == .mouse ? .magicMouse : .trackpad }
                    navigation.macSection = .surfaces
                case .bar: navigation.macSection = .touchBar
                case .helper: navigation.macSection = .midiHelper
                case .lid: navigation.macSection = .lidPedal
                }
                mode = .macStudio
            }, routes:{ mode = .liveRoutes }, mappings:{ openBuilder(section:.assignments) },
            groups:{ openBuilder(section:.tools,anchor:"builder-groups") },
            depth:{ openBuilder(.lidar,section:.tools,anchor:"builder-groups") }, phone:{ openBuilder(.phone) },
            stage:{ navigation.macSection = .stage; mode = .macStudio })
        }
    }

    @MainActor private func auditWindowLayoutIfRequested() async {
        #if DEBUG
        guard studio.uiInspection,
              let index = CommandLine.arguments.firstIndex(of: "--tihulu-window-layout-audit"),
              CommandLine.arguments.indices.contains(index + 1) else { return }
        let url = URL(fileURLWithPath: CommandLine.arguments[index + 1])
        var report: [String] = []
        var failures = 0
        var count = 0
        var target: NSWindow?
        for _ in 0..<100 {
            target = StudioWindowRecovery.window
            if target != nil { break }
            try? await Task.sleep(for: .milliseconds(50))
        }
        if let window = target, let screen = window.screen ?? NSScreen.main {
            let pages: [StudioMode] = [.performance, .midiHelper, .mapping, .drums]
            let originalStyle = window.styleMask
            let originalTransparency = window.titlebarAppearsTransparent
            let originalFrame = window.frame
            var underlapSamples = 0
            // Fit to the real runner screen rather than allowing AppKit to
            // silently clamp 760/900-point requests to the same short window.
            // Retain every preferred size that the screen can actually fit.
            for fullSize in [false, true] {
                var style = originalStyle
                if fullSize { style.insert(.fullSizeContentView) }
                else { style.remove(.fullSizeContentView) }
                window.styleMask = style
                window.titlebarAppearsTransparent = fullSize
                let visible = screen.visibleFrame
                let usable = visible.insetBy(dx: 4, dy: 4)
                await Task.yield()
                window.contentView?.layoutSubtreeIfNeeded()
                // A full-size content view extends under the title bar. Measure
                // the unobscured content that the scene's minimum actually needs.
                let safe = window.contentLayoutRect
                let chrome = NSSize(width: window.frame.width - safe.width,
                                    height: window.frame.height - safe.height)
                guard safe.width > 0, safe.height > 0, chrome.width >= 0, chrome.height >= 0 else {
                    failures += 1
                    report.append("FAIL: invalid native frame/content layout measurement")
                    continue
                }
                let preferredFrames = StudioWindowAuditPlan.preferredContentSizes.map { size in
                    StudioWindowAuditSize(width: size.width + Int(ceil(chrome.width)),
                                          height: size.height + Int(ceil(chrome.height)))
                }
                let maximum = StudioWindowAuditSize(width: Int(floor(usable.width)), height: Int(floor(usable.height)))
                let styleName = fullSize ? "full-size" : "titled"
                report.append("SCREEN " + styleName + " visible=" + NSStringFromRect(visible) +
                              " frame minus unobscured content=" + NSStringFromSize(chrome))
                guard let sizes = StudioWindowAuditPlan.frameSizes(preferred: preferredFrames, maximum: maximum) else {
                    failures += 1
                    report.append("FAIL: screen cannot exercise three distinct native window sizes")
                    continue
                }
                for (preferred, planned) in zip(preferredFrames, sizes) {
                    let requested = "\(preferred.width)x\(preferred.height)"
                    let chosen = "\(planned.width)x\(planned.height)"
                    if preferred != planned {
                        report.append("COVERAGE " + styleName + " preferred frame " + requested +
                                      " NOT_RUN on this screen; real substitute frame " + chosen)
                    } else {
                        report.append("COVERAGE " + styleName + " preferred frame " + requested + " planned")
                    }
                }
                for size in sizes {
                    let requestedFrame = NSRect(x: usable.minX, y: usable.maxY - CGFloat(size.height),
                        width: CGFloat(size.width), height: CGFloat(size.height))
                    window.setFrame(requestedFrame, display: true, animate: false)
                    for density in [StudioInterfaceDensity.basic, .pro] {
                        interfaceDensity = density
                        for page in pages {
                            mode = page
                            captureControlsOverride = density == .pro
                            showChordStrip = density == .pro && page == .midiHelper
                            // Audit actual AppKit positions after SwiftUI has settled.
                            try? await Task.sleep(for: .milliseconds(250))
                            window.contentView?.layoutSubtreeIfNeeded()
                            try? await Task.sleep(for: .milliseconds(100))
                            let name = String(describing: page)
                            var issues = StudioLayoutGeometry.issues(window: window, page: name, expectChord: showChordStrip)
                            if page == .mapping {
                                let frames = StudioLayoutGeometry.frames(in: window)
                                for (marker, entry) in [("play-library-pocket", "POCKET_STUDIO_ENTRY"),
                                                        ("play-library-hand", "HAND_STUDIO_ENTRY"),
                                                        ("play-library-gamepad", "GAMEPAD_STUDIO_ENTRY"),
                                                        ("play-library-scale", "SCALE_STUDIO_ENTRY"),
                                                        ("play-library-config", "ADVANCED_SETUP_ENTRY"),
                                                        ("play-library-mac-trackpad", "TRACKPAD_ENTRY"),
                                                        ("play-library-mac-mouse", "MOUSE_ENTRY"),
                                                        ("play-library-mac-bar", "TOUCH_BAR_ENTRY"),
                                                        ("play-library-mac-helper", "HELPER_ENTRY"),
                                                        ("play-library-mac-lid", "LID_PEDAL_ENTRY")] {
                                    if let frame = frames[marker], StudioLayoutGeometry.contains(window.contentLayoutRect, frame) {
                                        report.append("\(entry) \(density.rawValue) " + NSStringFromRect(frame))
                                    } else {
                                        issues.append("\(entry) missing or outside the visible window")
                                    }
                                }
                            }
                            if window.styleMask.contains(.fullSizeContentView) != fullSize {
                                issues.append("requested native window style was not exercised")
                            }
                            let actual = window.frame
                            if abs(actual.width - requestedFrame.width) > 2 || abs(actual.height - requestedFrame.height) > 2 {
                                issues.append("requested native frame size was not exercised")
                            }
                            let content = window.contentLayoutRect
                            if abs(content.width - (requestedFrame.width - chrome.width)) > 2 ||
                                abs(content.height - (requestedFrame.height - chrome.height)) > 2 {
                                issues.append("planned unobscured content size was not exercised")
                            }
                            if !StudioLayoutGeometry.contains(visible, actual) {
                                issues.append("window frame outside actual visible screen")
                            }
                            if fullSize, let outer = StudioLayoutGeometry.frames(in: window)["viewport"],
                               outer.maxY > window.contentLayoutRect.maxY + 1 {
                                underlapSamples += 1
                            }
                            let label = "\(styleName) \(size.width)x\(size.height) \(density.rawValue) \(name)"
                            count += 1
                            if !issues.isEmpty { failures += 1 }
                            report.append(label + (issues.isEmpty ? " PASS" : " FAIL: " + issues.joined(separator: "; ")))
                            report.append("  actual frame: " + NSStringFromRect(actual))
                            report.append("  content: " + NSStringFromRect(window.contentLayoutRect))
                            report += StudioLayoutGeometry.report(window: window).map { "  " + $0 }
                        }
                    }
                }
            }
            report.append("FULL_SIZE_VIEWPORT_TOP_UNDERLAP samples=\(underlapSamples)/24")
            window.styleMask = originalStyle
            window.titlebarAppearsTransparent = originalTransparency
            window.setFrame(originalFrame, display: true, animate: false)
            mode = .theory
            for density in [StudioInterfaceDensity.basic, .pro] {
                interfaceDensity = density
                try? await Task.sleep(for: .milliseconds(350))
                window.contentView?.layoutSubtreeIfNeeded()
                let frames = StudioLayoutGeometry.frames(in: window)
                if let source = frames["keyboard-source"], let channel = frames["keyboard-channel"],
                   let start = frames["keyboard-start"], source.height > 0, channel.height > 0,
                   start.height > 0, source.minY >= channel.maxY, channel.minY >= start.maxY {
                    report.append("KEYBOARD_SETUP_ORDER \(density.rawValue) PASS source=\(source.midY) channel=\(channel.midY) start=\(start.midY)")
                } else {
                    failures += 1
                    report.append("KEYBOARD_SETUP_ORDER \(density.rawValue) FAIL")
                    report += StudioLayoutGeometry.report(window: window)
                }
            }
            do {
                try await auditMacStudioViews(window: window, directory: url.deletingLastPathComponent())
                report.append("MAC_STUDIO_NATIVE_VIEWS PASS")
            } catch {
                failures += 1
                report.append("MAC_STUDIO_NATIVE_VIEWS FAIL: " + error.localizedDescription)
            }
            do {
                try await NativePerformanceWindowAudit.verify(studio: studio, navigation: navigation, main: window)
                report.append("SWIFT_WINDOWS_AND_CONCURRENT_INPUTS PASS")
            } catch {
                failures += 1
                report.append("SWIFT_WINDOWS_AND_CONCURRENT_INPUTS FAIL: " + error.localizedDescription)
            }
        } else {
            failures += 1
            report.append("FAIL: no visible Studio window or screen")
        }
        report.append("LAYOUT_AUDIT scenarios=\(count) failures=\(failures)")
        do { try (report.joined(separator: "\n") + "\n").write(to: url, atomically: true, encoding: .utf8) }
        catch { print("Layout audit report failed: \(error)") }
        NSApp.terminate(nil)
        #endif
    }

    #if DEBUG
    @MainActor private func auditMacStudioViews(window: NSWindow, directory: URL) async throws {
        try NativeStudioPresetAudit.verify(studio)
        interfaceDensity = .basic
        showChordStrip = false
        captureControlsOverride = false
        studioLanguage = "en"
        navigation.routeFocus = .xbox
        navigation.midiDirection = .receive
        let cases: [(StudioMode, MacStudioSection, String)] = [
            (.mapping, .surfaces, "play-setup"),
            (.performance, .surfaces, "performance-home"),
            (.macStudio, .touchBar, "touch-bar"),
            (.midi, .surfaces, "midi-routing"),
            (.macStudio, .surfaces, "mac-studio-surfaces"),
            (.liveRoutes, .surfaces, "live-routes"),
            (.macStudio, .stage, "performance-stage")
        ]
        for (destination, section, filename) in cases {
            mode = destination
            navigation.macSection = section
            try await Task.sleep(for: .milliseconds(350))
            window.contentView?.layoutSubtreeIfNeeded()
            let issues = StudioLayoutGeometry.issues(window: window, page: String(describing: destination), expectChord: false)
            guard issues.isEmpty else { throw MacStudioWindowAudit.Failure(message: issues.joined(separator: ", ")) }
            if section == .stage { try await MacStudioWindowAudit.checkStage(window: window, directory: directory) }
            guard workspaceBlockers.isEmpty, !routes.gamepadArmed, !routes.pocketArmed else {
                throw MacStudioWindowAudit.Failure(message: "Hardware was armed during inspection")
            }
            try MacStudioWindowAudit.capture(window: window, at: directory.appendingPathComponent(filename + ".png"))
        }
        allInstruments()
        for room in PlayStudio.allCases {
            navigation.playRoom = room
            try await Task.sleep(for:.milliseconds(300))
            window.contentView?.layoutSubtreeIfNeeded()
            guard !studio.patchRunning, !studio.patchRemoteReady, !routes.pocketArmed, !routes.gamepadArmed,
                  !studio.touchRunning, !studio.touchBarOutputArmed else {
                throw MacStudioWindowAudit.Failure(message: "Opening a room started an instrument")
            }
            if room == .hand || room == .gamepad {
                let frames = StudioLayoutGeometry.frames(in: window)
                guard let page = frames["page"], let start = frames["native-input-start"],
                      StudioLayoutGeometry.contains(page, start) else {
                    throw MacStudioWindowAudit.Failure(message: "Start is outside the initial " + room.rawValue + " viewport.")
                }
            }
            try MacStudioWindowAudit.capture(window:window,at:directory.appendingPathComponent("studio-" + String(describing:room) + ".png"))
        }
        openBuilder(.gamepad)
        try await Task.sleep(for:.milliseconds(350))
        window.contentView?.layoutSubtreeIfNeeded()
        guard StudioLayoutGeometry.frames(in:window)["builder-workspace-sections"] != nil else {
            throw MacStudioWindowAudit.Failure(message:"Could not navigate to the controller mapping workspace")
        }
        try MacStudioWindowAudit.capture(window:window,at:directory.appendingPathComponent("custom-mappings.png"))
        allInstruments()

    }
    #endif

    private func openGamepad(_ style: MusicianQuickStart) {
        setupGamepadStyle = style
        setupDevice = .gamepad
        mode = .mapping
    }

    private func prepareWorkspace(_ template: QuickWorkspace) {
        guard workspaceEditable else { return }
        var instrument = TouchDraft()
        var helper = HelperDraft()
        if template.usesDAW {
            instrument.surfaceSelection = template.instrumentUsesMouse ? .magicMouse : .trackpad
            instrument.trackpadOutput = .midiInstrument
            instrument.magicMouseOutput = .midiInstrument
        }
        instrument.pressureToExpression = template.touchPressureExpression
        if template.usesExpressionHelper {
            helper.surfaceSelection = template.helperUsesMouse ? .magicMouse : .trackpad
            helper.expressionEnabled = true
            helper.sustainEnabled = false
            helper.trackpadSustainEnabled = false
            helper.magicMouseSustainEnabled = false
        }
        if template.usesDrums {
            instrument.trackpadInstrument = .drums
            instrument.drumLayout = .grid16
        }
        studio.clearTouchCustomScale()
        touchDraft = instrument
        helperDraft = helper
        preparedWorkspace = template
        workspaceName = template.rawValue
        workspaceMessage = template.nextStep
        mode = .touch
    }

    private func quickStartNotice(_ template: QuickWorkspace) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "info.circle").foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 3) {
                Text(template.rawValue + " · Quick start").font(.headline)
                Text(template.nextStep).font(.caption).foregroundStyle(.secondary)
                Text("These are the prepared defaults; changes you make in the editor take precedence.")
                    .font(.caption2).foregroundStyle(.secondary)
            }
            Spacer(minLength: 4)
            if template.usesDAW {
                Button(StudioMode.midi.navigationTitle) { mode = .midi }
            }
            if template.usesExpressionHelper && mode == .touch {
                Button("Open Helper") { mode = .midiHelper }
            }
            Button { preparedWorkspace = nil } label: { Image(systemName: "xmark") }
                .buttonStyle(.plain).accessibilityLabel("Dismiss quick start")
        }.padding(10)
    }

    private func saveWorkspace() {
        guard workspaceEditable else { return }
        let settings = WorkspaceSettings(touch: touchDraft, helper: helperDraft,
            notes: noteDraft, drums: navigation.drumDraft, bpm: TapTempo.safeBPM(studio.bpm),
            orientation: studio.magicMouseOrientation,
            touchTuning: .init(customScale: studio.touchCustomScale))
        guard settings.isValid else {
            workspaceMessage = "Invalid settings. Check the instrument and pattern values."
            return
        }
        do {
            let data = try WorkspaceArchive.encode(name: workspaceName, payload: settings)
            let panel = NSSavePanel()
            panel.allowedContentTypes = [.json]
            panel.nameFieldStringValue = "TIHULU Workspace.json"
            guard panel.runModal() == .OK, let url = panel.url, workspaceEditable else { return }
            try data.write(to: url, options: .atomic)
            workspaceMessage = "Workspace saved with Touch tuning. Voice text, permissions, chord bank, Builder routes and running sessions were not exported."
        } catch {
            workspaceMessage = "Unable to save workspace: " + error.localizedDescription
        }
    }

    private func loadWorkspace() {
        guard workspaceEditable else { return }
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        guard panel.runModal() == .OK, let url = panel.url, workspaceEditable else { return }
        do {
            let data = try WorkspaceArchive.readFile(at: url)
            let archive = try WorkspaceArchive.decode(WorkspaceSettings.self, from: data)
            guard archive.payload.isValid else { throw WorkspaceArchiveError.invalidPayload }
            let prompt = NSAlert()
            prompt.messageText = "Replace the current workspace?"
            let tuning = WorkspaceTouchTuning.resolved(archive.payload.touchTuning)
            let tuningMessage = archive.payload.touchTuning == nil
                ? "Older file: Touch custom tuning was not stored; built-in tuning will be used."
                : tuning.customScale.map { "Touch tuning: " + $0.name } ?? "Touch tuning: built-in scale."
            prompt.informativeText = "This replaces instrument, helper and sequencer drafts. " + tuningMessage + " No playback or capture starts."
            prompt.addButton(withTitle: "Load")
            prompt.addButton(withTitle: "Cancel")
            guard prompt.runModal() == .alertFirstButtonReturn, workspaceEditable else { return }
            let settings = archive.payload
            guard studio.restoreWorkspaceTouchTuning(tuning) else { throw WorkspaceArchiveError.invalidPayload }
            touchDraft = settings.touch
            helperDraft = settings.helper
            noteDraft = settings.notes
            navigation.drumDraft = settings.drums
            studio.bpm = settings.bpm
            studio.setMagicMouseOrientation(settings.orientation)
            preparedWorkspace = nil
            workspaceName = archive.name
            workspaceMessage = "Workspace loaded. " + tuningMessage + " Start each instrument explicitly when ready."
        } catch {
            workspaceMessage = "Unable to load workspace: " + error.localizedDescription
        }
    }

    private func isSessionActive(_ item: StudioMode) -> Bool {
        switch item {
        case .notes, .drums: studio.sequencerDisplay.value.activeEditorPage(running: studio.sequenceRunning) == item
        case .chords: studio.chordArmed
        case .liveRoutes: routes.pocketArmed || routes.gamepadArmed
        case .touch: studio.touchRunning
        case .midiHelper: studio.midiHelperRunning
        case .midi: studio.midiRunning
        case .speaker: studio.systemAudioRunning
        case .touchBar: studio.touchBarKeyboardSession != nil || studio.liveHingeEnabled || studio.touchBarSustainOn || studio.touchBarOutputArmed || studio.tiltSimulator.armed
        case .cameraStudio: studio.nativeHand.run != nil || studio.nativeHand.hasPendingCleanup
        case .xboxStudio: studio.nativeGamepad.run != nil || studio.nativeGamepad.hasPendingCleanup
        case .mapping: studio.patchRunning || studio.groupGamepadsRunning ||
            studio.nativeHand.run != nil || studio.nativeHand.hasPendingCleanup ||
            studio.nativeGamepad.run != nil || studio.nativeGamepad.hasPendingCleanup ||
            studio.customPadOrGroupRecoveryBlocked || studio.builderDeviceRecoveryNotice != nil
        default: false
        }
    }

    private func transport(height: CGFloat) -> some View {
        let expanded = captureControlsVisible || studio.patchRunning || studio.touchRunning ||
            studio.midiHelperRunning || studio.systemAudioRunning
        return VStack(spacing: 6) {
          HStack(spacing: 10) {
            Button {
                mode = .performance
            } label: {
                Label(macStudioText("Performance", language: studioLanguage), systemImage: "music.note.house")
            }
            .help("Return to the live session overview")
            Spacer(minLength: 4)
            Button(macStudioText("Stop Playback", language: studioLanguage)) { studio.stopPlayback() }
                .background(StudioLayoutMarker("stop"))
                .keyboardShortcut(".", modifiers: .command)
                .help("Stop file, voice or sequencer playback; independent live sessions remain active")
            Button {
                studio.panicStop()
            } label: {
                HStack(spacing: 7) {
                    Text(macStudioText("Panic Stop", language: studioLanguage).uppercased(with: Locale(identifier: studioLanguage)))
                    Text("Esc")
                        .font(.caption2.monospaced().weight(.semibold))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(.white.opacity(0.16))
                        .clipShape(RoundedRectangle(cornerRadius: 5))
                }
            }
            .buttonStyle(.borderedProminent).tint(.red)
            .background(StudioLayoutMarker("panic"))
            .keyboardShortcut(.escape, modifiers: [])
          }
          .fixedSize(horizontal: false, vertical: true)
          ScrollView {
          VStack(spacing: 6) {
          HStack(spacing: 8) {
            Text("BPM")
            TextField("BPM", value: $studio.bpm, format: .number.precision(.fractionLength(0)))
                .frame(width: 58).textFieldStyle(.roundedBorder)
                .onSubmit { studio.bpm = TapTempo.safeBPM(studio.bpm) }
            Button("Tap") {
                if let bpm = tapTempo.tap(at: ProcessInfo.processInfo.systemUptime) {
                    studio.bpm = bpm
                }
            }.help("Tap repeatedly to set the pattern tempo")
            Spacer(minLength: 4)
            Slider(value: $studio.masterLevel, in: 0...1) { Text(macStudioText("Haptic level", language: studioLanguage)) }.frame(width: 110)
                .help("Haptic level; restart playback or a capture session if its level is not updated live")
            Text("\(Int(studio.masterLevel * 100))%").monospacedDigit().frame(width: 38, alignment: .trailing)
          }
          HStack(spacing: 8) {
              Circle().fill(studio.engineReady ? Color.green : Color.orange).frame(width: 8, height: 8)
              Text(studio.engineStatus).font(.caption).foregroundStyle(.secondary).lineLimit(1)
              if !studio.engineReady {
                  Button(macStudioText("Stop sessions and reconnect", language: studioLanguage)) { studio.reconnect() }
              }
              Spacer()
              Label(studio.pointerCaptured ? "Pointer Captured" : "Pointer Free",
                    systemImage: studio.pointerCaptured ? "lock.fill" : "lock.open")
                  .font(.caption.weight(.semibold))
              Button { showChordStrip.toggle() } label: {
                  Label(showChordStrip ? "Hide Chord Pads" : "Chord Pads", systemImage: "pianokeys")
              }.help("Open shared chord pads alongside any performance mode")
              Button { captureControlsOverride = !captureControlsVisible } label: {
                  Label("Capture Settings", systemImage: captureControlsVisible ? "chevron.up" : "chevron.down")
                      .labelStyle(.iconOnly)
              }.disabled(studio.captureArmed || studio.pointerCaptured || captureShortcutRecording)
                  .help("Show or hide shared capture and mouse orientation controls")
          }
          if captureControlsVisible {
              VStack(alignment: .leading, spacing: 5) {
                  LazyVGrid(columns: [GridItem(.adaptive(minimum: 180), spacing: 8, alignment: .leading)], spacing: 6) {
                      Toggle("Global Capture", isOn: Binding(
                          get: { studio.captureArmed },
                          set: { studio.configurePerformanceCapture(armed: $0, shortcut: studio.captureShortcut) }
                      ))
                      .toggleStyle(.switch)
                      .disabled(captureShortcutRecording)
                      .help("Use the shortcut to capture or release the desktop pointer in any Studio mode")
                      PerformanceShortcutRecorder(recording: $captureShortcutRecording)
                      Button(studio.pointerCaptured ? "Release" : "Capture Now") { studio.togglePointerCaptureNow() }
                          .disabled(!studio.captureArmed && !studio.pointerCaptured)
                      Picker("Mouse Axis", selection: Binding(
                          get: { studio.magicMouseOrientation },
                          set: { studio.setMagicMouseOrientation($0) }
                      )) {
                          ForEach(SurfaceOrientation.allCases) { orientation in
                              Text(orientation.rawValue).tag(orientation)
                          }
                      }
                      .help("Rotate Magic Mouse gesture axes for all instrument and helper modes")
                      Text("Esc = Kill Switch").foregroundStyle(.red).font(.caption.bold())
                  }
                  Text(studio.captureStatus)
                      .font(.caption.monospaced()).foregroundStyle(.secondary)
              }
          }
          if studio.patchRunning || studio.touchRunning || studio.midiHelperRunning || studio.systemAudioRunning {
              LazyVGrid(columns: [GridItem(.adaptive(minimum: sessionStopWidth), spacing: 10, alignment: .leading)],
                        alignment: .leading, spacing: 6) {
                  if studio.patchRunning {
                      Button("Stop Builder") { studio.stopInstrumentPatch() }
                          .help("Release only the Instrument Builder session")
                  }
                  if studio.touchRunning {
                      Button("Stop Touch Instrument") { studio.stopTouch() }
                  }
                  if studio.midiHelperRunning {
                      Button("Stop MIDI Helper") { studio.stopMIDIHelper() }
                  }
                  if studio.systemAudioRunning {
                      Button("Stop System Audio") { studio.stopSystemAudio() }
                  }
              }
              .buttonStyle(.bordered)
              .accessibilityElement(children: .contain)
              .accessibilityLabel("Active session stops")
          }
          }
          }
          .frame(height: expanded ? min(152, max(88, height * 0.25)) : 64)
          .background(StudioLayoutMarker("transport-details"))
        }
        .padding(10)
    }

    private var attribution: some View {
        VStack(alignment: .leading, spacing: 4) {
            Divider()
            Text("Based on os6/nospeaker").font(.caption).foregroundStyle(.secondary)
            Text("Original project by Cody Collier · MIT").font(.caption2).foregroundStyle(.tertiary)
            Text("Build \(buildLabel)").font(.caption2.monospaced()).foregroundStyle(.tertiary)
        }.padding(12)
    }

    private var buildLabel: String {
        let sha = Bundle.main.object(forInfoDictionaryKey: "NoSpeakerBuildSHA") as? String ?? "unknown"
        return String(sha.prefix(12))
    }

    private func icon(for mode: StudioMode) -> String {
        switch mode {
        case .performance: "music.note.house"
        case .macStudio: "laptopcomputer"
        case .liveRoutes: "point.3.connected.trianglepath.dotted"
        case .mapping: "gamecontroller"
        case .xboxStudio: "gamecontroller.fill"
        case .cameraStudio: "camera.fill"
        case .chords: "pianokeys"
        case .theory: "music.quarternote.3"
        case .voice: "text.bubble"
        case .touch: "hand.point.up.left"
        case .midiHelper: "slider.horizontal.3"
        case .touchBar: "pianokeys"
        case .notes: "pianokeys"
        case .drums: "circle.grid.cross"
        case .midi: "cable.connector"
        case .audio: "waveform"
        case .speaker: "speaker.wave.2"
        case .diagnostics: "waveform.path.ecg"
        case .about: "info.circle"
        }
    }
}

private struct PerformanceOverview: View {
    @ObservedObject private var keyboard = NativeKeyboardScaleHost.shared
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    @AppStorage("macStudioLanguage") private var studioLanguage = "en"
    @ObservedObject var nativeHand: NativeInputSession
    @ObservedObject var nativeGamepad: NativeInputSession
    let openRoom: (PlayStudio) -> Void
    let open: (StudioMode) -> Void
    @ObservedObject var routes: StudioLiveRoutes
    let openHardware: (MacStudioSection) -> Void
    let openRoute: (LiveRouteFocus) -> Void
    let workspaceName: String
    let workspaceMessage: String
    let workspaceBlockers: [String]
    private var workspaceEditable: Bool { workspaceBlockers.isEmpty }
    let choose: (QuickWorkspace) -> Void
    let save: () -> Void
    let load: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                HStack(alignment: .center, spacing: 16) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(text("Performance")).font(.largeTitle.bold())
                        Text(text("Manage live sessions and saved workspaces."))
                            .foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 8)
                    Button { openHardware(.stage) } label: {
                        Label(text("Open Stage"), systemImage: "rectangle.split.2x2")
                    }
                    .buttonStyle(.borderedProminent)
                    .help(text("Play multiple instruments side by side."))
                }

                Button { open(.mapping) } label: {
                    Label(text("Choose an instrument"), systemImage: "square.grid.2x2")
                }.controlSize(.large)
                GroupBox(text("Live sessions")) {
                    VStack(spacing: 0) {
                        if interfaceDensity == .basic && !hasListedSessions {
                            Text(text("Start a hardware or MIDI input to see its session controls here."))
                                .font(.callout).foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 6)
                        }
                        nativeSession(.hand, input: nativeHand, fallback: .pinch)
                        nativeSession(.gamepad, input: nativeGamepad, fallback: .melody)
                        session("Xbox / Game Controller", detail: routes.gamepadStatus, symbol: "gamecontroller",
                                active: routes.gamepadArmed, page: .liveRoutes,
                                show: { openRoute(.xbox) }, stop: { routes.setGamepadArmed(false) })
                        session("Pocket Studio", detail: routes.pocketStatus, symbol: "iphone",
                                active: routes.pocketArmed, page: .liveRoutes,
                                show: { openRoute(.pocket) }, stop: { routes.setPocketArmed(false) })
                        if let token = keyboard.sessionID {
                            session("USB MIDI keyboard", detail: keyboard.status, symbol: "pianokeys",
                                    active: !keyboard.outputCleanupPending,
                                    recovery: keyboard.outputCleanupPending ? "Cleanup pending" : nil,
                                    page: .theory, stop: { keyboard.stop(session: token) })
                        } else if keyboard.inputUnavailable {
                            session("USB MIDI keyboard", detail: keyboard.status, symbol: "pianokeys",
                                    active: false, recovery: "Input unavailable", page: .theory, stop: nil)
                        }
                        session("Chord Pads", detail: studio.chordBank.effectiveOutput.rawValue + " · shared chord bank", symbol: "pianokeys",
                                active: studio.chordArmed, page: .chords, stop: { studio.disarmChordPads() })
                        session("Touch Instrument", detail: studio.touchSessionSummary, symbol: "hand.point.up.left",
                                active: studio.touchRunning, page: .touch, stop: { studio.stopTouch() })
                        session("MIDI Helper", detail: studio.helperSessionSummary, symbol: "slider.horizontal.3",
                                active: studio.midiHelperRunning, page: .midiHelper, stop: { studio.stopMIDIHelper() })
                        session("MIDI routing", detail: "Virtual MIDI bridge", symbol: "cable.connector",
                                active: studio.midiRunning, recovery: studio.stoppedBridgeAction?.statusLabel,
                                page: .midi, stop: bridgeStopAction)
                        session("Trackpad Speaker", detail: "Live system audio", symbol: "speaker.wave.2",
                                active: studio.systemAudioRunning, page: .speaker, stop: { studio.stopSystemAudio() })
                        session("Touch Bar Output", detail: studio.touchBarOutputStatus, symbol: "pianokeys",
                                active: studio.touchBarOutputArmed, page: .touchBar, stop: { studio.disarmTouchBarOutput() })
                        if let sessionID = studio.touchBarKeyboardSession {
                            session("Touch Bar keyboard controls", detail: keyboard.performanceRoute?.session == sessionID
                                    ? "Following " + (keyboard.performanceRoute?.portName ?? "keyboard") : "Keyboard stopped",
                                    symbol: "slider.horizontal.3", active: true, page: .touchBar,
                                    stop: { _ = studio.disconnectTouchBarKeyboard() })
                        }
                        session("Lid Sensor", detail: studio.hingeSensorStatus, symbol: "laptopcomputer",
                                active: studio.liveHingeEnabled, page: .touchBar, stop: { studio.enableLiveHinge(false) })
                        if studio.tiltSimulator.armed {
                            session("Tilt Simulator", detail: "Output armed · manual angle control", symbol: "slider.horizontal.3",
                                    active: true, page: .touchBar, stop: { studio.stopTiltSimulator() })
                        }
                        let builderRecovery = studio.builderDeviceRecoveryNotice
                        let phone = studio.nativeStudioRun?.preset.mobile != nil
                        session(phone ? "Phone surface" : "Instrument Builder", detail: builderRecovery ?? studio.patchStatus, symbol: "point.3.connected.trianglepath.dotted",
                                active: studio.patchRunning, recovery: builderRecovery == nil ? nil : "Release pending",
                                page: .mapping, show: phone ? { openRoom(.pocket) } : nil,
                                stop: builderRecovery == nil ? studio.stopInstrumentPatch : studio.retryStoppedBuilderOutput)
                        session("Instrument Groups", detail: studio.groupGamepadStatus, symbol: "person.2",
                                active: studio.groupGamepadsRunning, page: .mapping, stop: { studio.stopGroupGamepads() })
                        if studio.sequenceRunning || studio.sequenceCleanupPending {
                            let page = studio.sequencerDisplay.value.editorPage
                            session(page.navigationTitle, detail: studio.sequenceStatus, symbol: "music.note.list",
                                    active: studio.sequenceRunning,
                                    recovery: studio.sequenceCleanupPending ? "Cleanup pending" : nil,
                                    page: page, stop: { studio.stopLiveSequence() })
                        }
                        if studio.customPadOrGroupRecoveryBlocked {
                            Text("Custom Pad or group MIDI requires attention. Open Instrument Builder and finish stopping or recovery before replacing the workspace.")
                                .font(.caption).foregroundStyle(.orange)
                        }
                    }.padding(6)
                }
                GroupBox(text("Workspaces")) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text(workspaceName).font(.headline)
                            Spacer()
                            Button(text("Save Workspace"), action: save)
                            Button(text("Load Workspace"), action: load)
                        }
                        .disabled(!workspaceEditable)
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 200), spacing: 8)], spacing: 8) {
                            ForEach(QuickWorkspace.allCases) { template in
                                Button { choose(template) } label: {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(text(template.rawValue)).font(.headline)
                                        Text(text(template.detail)).font(.caption).foregroundStyle(.secondary)
                                    }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                        .padding(8)
                                        .background(.quaternary.opacity(0.4), in: RoundedRectangle(cornerRadius: 8))
                                }.buttonStyle(.plain)
                            }
                        }.disabled(!workspaceEditable)
                        if !workspaceEditable {
                            Label(text("Workspace changes unavailable"), systemImage: "lock")
                                .font(.caption.weight(.semibold))
                            Text(text("Stop or resolve") + " · " + workspaceBlockers.joined(separator: " · "))
                                .font(.caption).foregroundStyle(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                            Text(text("Open the active session to stop it or finish recovery."))
                                .font(.caption2).foregroundStyle(.secondary)
                        }
                        if !workspaceMessage.isEmpty {
                            Text(workspaceMessage).font(.caption).foregroundStyle(.secondary)
                                .textSelection(.enabled)
                        }
                    }.padding(6)
                }
            }.padding(24)
        }
    }

    private func text(_ key: String) -> String { macStudioText(key, language: studioLanguage) }

    private var hasListedSessions: Bool {
        nativeHand.run != nil || nativeGamepad.run != nil || nativeHand.hasPendingCleanup || nativeGamepad.hasPendingCleanup
            || routes.gamepadArmed || routes.pocketArmed || keyboard.sessionID != nil || keyboard.inputUnavailable
            || studio.chordArmed || studio.touchRunning || studio.midiHelperRunning || studio.midiRunning
            || studio.stoppedBridgeAction != nil || studio.systemAudioRunning || studio.touchBarOutputArmed
            || studio.touchBarKeyboardSession != nil || studio.liveHingeEnabled || studio.tiltSimulator.armed
            || studio.patchRunning || studio.builderDeviceRecoveryNotice != nil || studio.groupGamepadsRunning
            || studio.sequenceRunning || studio.sequenceCleanupPending || studio.customPadOrGroupRecoveryBlocked
    }

    private func nativeSession(_ room: PlayStudio, input: NativeInputSession, fallback: StudioInstrumentPreset) -> some View {
        session(room.rawValue, detail: input.status, symbol: room.symbol, active: input.run != nil,
                recovery: input.hasPendingCleanup ? "Cleanup pending" : nil, page: .mapping,
                show: { openRoom(room) }, stop: { studio.stopNativeStudio(input.run?.preset ?? fallback) })
    }

    private var bridgeStopAction: (() -> Void)? {
        if studio.canRetryStoppedBridgeCleanup { return studio.retryStoppedBridgeCleanup }
        if studio.midiRunning && studio.midiBridgeStopDependencies.isEmpty { return studio.stopMIDI }
        return nil
    }

    @ViewBuilder private func session(_ name: String, detail: String, symbol: String, active: Bool,
                                      recovery: String? = nil, page: StudioMode, show: (() -> Void)? = nil, stop: (() -> Void)?) -> some View {
        if interfaceDensity.showsSession(active: active, needsAttention: recovery != nil) {
            HStack(spacing: 12) {
                Image(systemName: symbol).frame(width: 25).foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 3) {
                    Text(text(name)).font(.headline)
                    Text(text(detail)).font(.caption).foregroundStyle(.secondary).lineLimit(recovery == nil ? 2 : nil)
                }
                Spacer()
                if let recovery {
                    Label(text(recovery), systemImage: "exclamationmark.triangle")
                        .font(.caption.weight(.medium)).foregroundStyle(.orange)
                } else {
                    Label(text(active ? "Active" : "Idle"), systemImage: active ? "circle.fill" : "circle")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(active ? Color.green : Color.secondary)
                }
                Button(text("Open")) {
                    if let show { show() } else { open(page) }
                }
                if let stop, active || recovery != nil {
                    Button(text(recovery == nil ? "Stop" : "Retry Stop"), action: stop).tint(.red)
                        .accessibilityLabel(text(recovery == nil ? "Stop" : "Retry Stop") + " · " + text(name))
                }
            }.padding(.vertical, 9)
            Divider()
        }
    }


}

private struct PageHeader: View {
    let title: String
    let subtitle: String
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.largeTitle.bold())
            Text(subtitle).foregroundStyle(.secondary)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct VoiceModeView: View {
    @EnvironmentObject private var studio: StudioController
    @Binding var text: String
    @Binding var selectedLanguage: VoiceLanguage
    @Binding var selectedVoice: String
    @State private var voices: [VoiceOption] = []
    @State private var languages = VoiceLanguage.allCases
    @State private var piperFound = false
    @State private var piperModels = 0
    @State private var loadingVoices = false
    @State private var importingVoice = false
    @State private var marketInstalling = false
    @State private var voiceSetupStatus = ""
    @State private var reloadToken = UUID()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                PageHeader(title: "Voice", subtitle: "Type anything and render it through the trackpad using the upstream LPC/formant voice method.")
                TextEditor(text: $text).font(.system(.body, design: .monospaced)).frame(minHeight: 180)
                    .padding(8).background(.quaternary.opacity(0.45)).clipShape(RoundedRectangle(cornerRadius: 10))

                HStack(spacing: 16) {
                    Picker("Language", selection: $selectedLanguage) {
                        ForEach(languages.contains(selectedLanguage) ? languages : languages + [selectedLanguage]) { language in
                            Text(language.rawValue).tag(language)
                        }
                    }
                    .frame(width: 190)

                    Picker("Voice", selection: $selectedVoice) {
                        if voices.isEmpty {
                            Text("No installed voice").tag("")
                        } else {
                            ForEach(voices) { option in
                                Text(option.title).tag(option.id)
                            }
                        }
                    }
                    .frame(maxWidth: 440)

                    Button("Speak on Trackpad") {
                        studio.speak(text, voice: selectedVoice.isEmpty ? nil : selectedVoice)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(voices.isEmpty || loadingVoices || importingVoice)

                    Button("Stop") { studio.stopRenderedPlayback() }
                }

                if loadingVoices {
                    ProgressView("Checking installed voices…").controlSize(.small)
                } else if voices.isEmpty {
                    Text("No \(selectedLanguage.rawValue) voice is installed. Open System Settings → Accessibility → Spoken Content (or Read & Speak) → System Voice → Manage Voices to add languages and Enhanced/Premium voices.")
                        .font(.callout)
                        .foregroundStyle(.orange)
                } else {
                    Text("\(selectedLanguage.rawValue) · \(voices.count) available voice option\(voices.count == 1 ? "" : "s") (native macOS + available local Piper)")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                Text("Speech stays on your Mac. All discovered system voice languages are listed. Optional Piper models can be installed separately; native voices work without Piper.")
                    .font(.callout).foregroundStyle(.secondary)
                GroupBox("Additional Voices · Offline") {
                        VStack(alignment: .leading, spacing: 9) {
                            Text("Optional. Native Apple voices work without Piper. Use only trusted models and check their individual licenses.")
                                .font(.caption).foregroundStyle(.secondary)
                            Label(piperFound ? "Optional Piper executable found (not yet synthesis-tested)" : "Optional Piper engine not installed or not found",
                                  systemImage:piperFound ? "checkmark.circle" : "info.circle")
                                .font(.caption)
                            Text("\(piperModels) structurally valid local model pair(s). " +
                                 (piperFound ? "Choose an available voice to test synthesis." : "Install the optional engine or locate an existing executable before selecting these models."))
                                .font(.caption).foregroundStyle(.secondary)
                            HStack {
                                Link("Official Piper setup",destination:URL(string:"https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md")!)
                                Link("Browse voice catalog",destination:URL(string:"https://huggingface.co/rhasspy/piper-voices/tree/main")!)
                            }
                            HStack(spacing:12) {
                                Button("Import Voice Model…") { importVoice() }
                                    .disabled(importingVoice || loadingVoices || marketInstalling)
                                Button("Open Local Voice Folder") {
                                    let url = VoiceHapticService.piperVoiceLibraryDirectory()
                                    do {
                                        try FileManager.default.createDirectory(at:url,withIntermediateDirectories:true)
                                        if !NSWorkspace.shared.open(url) { voiceSetupStatus = "Could not open the voice folder." }
                                    } catch { voiceSetupStatus = error.localizedDescription }
                                }
                                Button("Refresh Profiles") { reloadVoices() }
                                    .disabled(loadingVoices || importingVoice)
                            }
                            HStack {
                                Button("Locate Piper Executable…") { locatePiper() }
                                Button("Use Automatic Detection") {
                                    VoiceHapticService.resetPiperExecutableSelection()
                                    voiceSetupStatus = "Automatic detection restored."
                                    reloadVoices()
                                }
                            }.disabled(loadingVoices || importingVoice)
                            if importingVoice { ProgressView("Importing model…").controlSize(.small) }
                            if !voiceSetupStatus.isEmpty {
                                Text(voiceSetupStatus).font(.caption).foregroundStyle(.secondary)
                            }
                        }.padding(8)
                    }
                VoiceMarketPanel(busy: $marketInstalling, manualImportBusy: importingVoice, onInstalled: { reloadVoices() })
                Button("Refresh Installed Voices") { reloadVoices() }
                    .disabled(loadingVoices || importingVoice)
                    .buttonStyle(.bordered)
                    .font(.callout).foregroundStyle(.secondary)
            }.padding(28)
        }
        .task { reloadVoices() }
        .onChange(of: selectedLanguage) { _ in reloadVoices() }
    }

    private func reloadVoices() {
        let token = UUID()
        reloadToken = token
        let language = selectedLanguage
        loadingVoices = true
        Task { @MainActor in
            let result = await Task.detached(priority:.utility) {
                (VoiceHapticService.allVoiceOptions(),
                 VoiceHapticService.piperIsInstalled(),
                 VoiceHapticService.piperModelCount())
            }.value
            guard reloadToken == token, selectedLanguage == language else { return }
            languages = VoiceLanguage.available(in: result.0)
            voices = result.0.filter { VoiceLanguageCode.matches($0.language, language: language.localePrefix) }
            piperFound = result.1
            piperModels = result.2
            loadingVoices = false
            selectedVoice = VoiceSelectionPolicy.preferredID(
                availableIDs: voices.map(\.id), selectedID: selectedVoice,
                preferYelda: language == .turkish)
        }
    }

    private func locatePiper() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = false
        panel.message = "Choose a trusted installed Piper CLI executable. It will not be launched until you request speech."
        guard panel.runModal() == .OK, let executable = panel.url else { return }
        guard VoiceHapticService.selectPiperExecutable(executable) else {
            voiceSetupStatus = "Not a regular executable file. Existing selection was not changed."
            return
        }
        voiceSetupStatus = "Piper executable selected. Choose a voice and test synthesis."
        reloadVoices()
    }

    private func importVoice() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = false
        panel.message = "Select a trusted .onnx file with its matching .onnx.json. Use a locale-prefixed name such as ja_JP-name-medium.onnx. Unprefixed legacy names are accepted only for Turkish."
        guard panel.runModal() == .OK, let model = panel.url else { return }
        let allowLegacyTurkishName = selectedLanguage == .turkish
        importingVoice = true
        voiceSetupStatus = ""
        Task { @MainActor in
            do {
                try await VoiceMarketInstaller.shared.importManual(model, allowLegacyTurkishName: allowLegacyTurkishName)
                voiceSetupStatus = "Model imported. Install Piper if needed, then choose the voice and test it."
            } catch { voiceSetupStatus = error.localizedDescription }
            importingVoice = false
            reloadVoices()
        }
    }
}

/// Keep passive contact updates local to the maps, rows and meters that draw them.
private struct PerformanceDisplayReader<Value, Content: View>: View {
    @ObservedObject var display: PerformanceDisplayState<Value>
    @ViewBuilder let content: (Value) -> Content

    var body: some View { content(display.value) }
}

private struct TouchInstrumentView: View {
    let openChords: () -> Void
    let openTheory: () -> Void
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    @AppStorage("macStudioLanguage") private var language = "en"
    @State private var monitoringRequested = false
    @State private var actionIssue: String?
    @State private var showAdvanced: Bool?
    @State private var showPlayingDetails: Bool?
    private func word(_ key: String) -> String { macStudioText(key, language: language) }
    private var playingDetailsExpanded: Binding<Bool> {
        Binding(get: { showPlayingDetails ?? interfaceDensity.expandsAdvancedByDefault },
                set: { showPlayingDetails = $0 })
    }
    private var advancedExpanded: Binding<Bool> {
        Binding(get:{ showAdvanced ?? interfaceDensity.expandsAdvancedByDefault },set:{ showAdvanced = $0 })
    }

    @Binding var root: Int
    @Binding var scale: TouchScale
    @Binding var fretless: Bool
    @Binding var zoneWidth: Double
    @Binding var pitchSpan: Double
    @Binding var surfaceSelection: TouchSurfaceSelection
    @Binding var triggerMode: TouchTriggerMode
    @Binding var pressThreshold: Double
    @Binding var velocityFromPressure: Bool
    @Binding var fixedVelocity: Int
    @Binding var pressureToExpression: Bool
    @Binding var localHapticSound: Bool
    @Binding var multiTouch: Bool
    @Binding var midiMode: TouchMIDIMode
    @Binding var midiChannel: Int
    @Binding var separateMouseMIDIChannel: Int?
    @Binding var independentDAWSustain: Bool?

    @Binding var trackpadInstrument: SurfaceInstrumentMode
    @Binding var magicMouseInstrument: SurfaceInstrumentMode
    @Binding var trackpadOutput: SurfaceOutputRoute
    @Binding var magicMouseOutput: SurfaceOutputRoute
    @Binding var drumLayout: DrumPadLayout
    @Binding var stringLayout: StringSurfaceLayout?
    @Binding var mouseStringLayout: StringSurfaceLayout?
    @Binding var sustainEnabled: Bool
    @Binding var sustainTrackpadEnabled: Bool
    @Binding var sustainTrackpadGesture: TrackpadSustainGesture
    @Binding var sustainTrackpadThreshold: Double
    @Binding var sustainTrackpadSensor: TrackpadSustainSensor
    @Binding var sustainMouseEnabled: Bool
    @Binding var sustainMouseGesture: MagicMouseSustainGesture
    @Binding var sustainMouseTapThreshold: Double?

    private var effectivePitchSpan: Double { 24.0 / zoneWidth }

    private var needsFretlessMPE: Bool {
        midiMode == .standard && configuration.requiresPolyphonicFretlessMPE(multiTouch:multiTouch)
    }

    private var separateDAWChannels: DAWSurfaceChannels? {
        guard let mouse = separateMouseMIDIChannel else { return nil }
        return DAWSurfaceChannels(displayTrackpad: midiChannel, displayMagicMouse: mouse)
    }
    private var canSplitDAWChannels: Bool {
        configuration.permitsSeparateDAWSurfaceChannels && midiMode == .standard
    }
    private var hasInvalidDAWSplit: Bool {
        separateMouseMIDIChannel != nil && (!canSplitDAWChannels || separateDAWChannels == nil)
    }

    private var midiSplitRecovery: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("Start is blocked by the separate MIDI channel setting.", systemImage: "exclamationmark.triangle")
                .font(.callout.weight(.medium))
            Text("Separate channels need two pitched MIDI surfaces in Standard mode and different channel numbers.")
                .font(.caption).foregroundStyle(.secondary)
            Button("Use Shared MIDI Channel") { separateMouseMIDIChannel = nil }
        }
    }

    private var mappedMIDINotes: [Int] { configuration.mappedMIDINotes }

    private var hasMelodic: Bool {
        (surfaceSelection.accepts(.trackpad) && trackpadInstrument == .melodic) ||
        (surfaceSelection.accepts(.magicMouse) && magicMouseInstrument == .melodic)
    }

    private var hasGuitar: Bool {
        (surfaceSelection.accepts(.trackpad) && trackpadInstrument.isStringSurface) ||
        (surfaceSelection.accepts(.magicMouse) && magicMouseInstrument.isStringSurface)
    }
    private var effectiveStringLayout: StringSurfaceLayout { stringLayout ?? .init() }

    private var hasChords: Bool {
        (surfaceSelection.accepts(.trackpad) && trackpadInstrument == .chords) ||
        (surfaceSelection.accepts(.magicMouse) && magicMouseInstrument == .chords)
    }

    private var hasDrums: Bool {
        (surfaceSelection.accepts(.trackpad) && trackpadInstrument == .drums) ||
        (surfaceSelection.accepts(.magicMouse) && magicMouseInstrument == .drums)
    }

    private var rootName: String {
        (try? MusicTheory.noteName(midi: root)) ?? "MIDI \(root)"
    }

    private var configuration: TouchInstrumentConfiguration {
        .init(
            baseMIDINote: root,
            scale: scale,
            fretless: fretless,
            zoneWidth: zoneWidth,
            pitchSpanSemitones: effectivePitchSpan,
            surfaceSelection: surfaceSelection,
            triggerMode: triggerMode,
            pressThreshold: pressThreshold,
            velocityFromPressure: velocityFromPressure,
            fixedVelocity: fixedVelocity,
            pressureToExpression: pressureToExpression,
            localHapticSound: localHapticSound,
            masterLevel: studio.masterLevel,
            trackpadInstrument: trackpadInstrument,
            magicMouseInstrument: magicMouseInstrument,
            trackpadOutput: trackpadOutput,
            magicMouseOutput: magicMouseOutput,
            drumLayout: drumLayout,
            customScale: studio.touchCustomScale,
            physicalChordBank: hasChords ? studio.chordBank : nil,
            stringLayout: effectiveStringLayout,
            mouseStringLayout: mouseStringLayout
        )
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(word("Trackpad & Magic Mouse")).font(.largeTitle.bold())
                performanceSetup.background(StudioLayoutMarker("surface-performance-setup"))

                playingMaps.background(StudioLayoutMarker("surface-live-maps"))

                DisclosureGroup(word("Tuning, trigger and gesture preview"), isExpanded: playingDetailsExpanded) {
                    VStack(alignment: .leading, spacing: 14) {
                        playingDetails
                    }.padding(.top, 6)
                }
                DisclosureGroup(word("Velocity, MIDI routing and sustain"), isExpanded: advancedExpanded) {
                    VStack(alignment: .leading, spacing: 14) {
                        advancedSettings
                    }.padding(.top, 6)
                }

                PerformanceDisplayReader(display: studio.touchDisplay) { contacts in
                    if !contacts.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Live Contacts").font(.headline)
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 190))], spacing: 8) {
                                ForEach(Array(contacts.enumerated()), id: \.element.id) { index, state in
                                    let drums = configuration.instrument(for: state.surface) == .drums
                                    VStack(alignment: .leading, spacing: 4) {
                                        HStack {
                                            Text("#\(index + 1) · \(state.surface.rawValue)")
                                                .font(.caption.bold())
                                            Spacer()
                                            Text(drums
                                                 ? (GMDrumPads.name(for: state.quantizedMIDI) ?? "GM Drum")
                                                 : ((try? MusicTheory.noteName(midi: state.quantizedMIDI)) ?? "MIDI \(state.quantizedMIDI)"))
                                                .font(.caption.monospaced())
                                        }
                                        Text("MIDI \(state.quantizedMIDI) · X \(Int(state.x * 100))% · Y \(Int(state.y * 100))%")
                                            .font(.caption2.monospaced())
                                        Text("Velocity \(state.velocity) · Contact \(Int(state.pressure * 100))%")
                                            .font(.caption2.monospaced())
                                            .foregroundStyle(.secondary)
                                    }
                                    .padding(9)
                                    .background(.quaternary.opacity(0.45))
                                    .clipShape(RoundedRectangle(cornerRadius: 9))
                                }
                            }
                        }
                    }
                }

            }
            .padding(28)
        }
        .onChange(of: interfaceDensity) { _ in
            showAdvanced = nil
            showPlayingDetails = nil
        }
        .onChange(of: studio.touchPreviewRunning) { running in
            if !running { monitoringRequested = false }
        }
        .onDisappear {
            if monitoringRequested || studio.touchRunning { studio.stopTouchPreview() }
            monitoringRequested = false
        }
        .onChange(of: root) { _ in syncConfiguration() }
        .onChange(of: scale) { _ in syncConfiguration() }
        .onChange(of: studio.touchCustomScale) { _ in syncConfiguration() }
        .onChange(of: studio.chordBank) { _ in if hasChords && !studio.touchRunning { syncConfiguration() } }
        .onChange(of: fretless) { _ in syncConfiguration() }
        .onChange(of: zoneWidth) { _ in syncConfiguration() }
        .onChange(of: pitchSpan) { _ in syncConfiguration() }
        .onChange(of: surfaceSelection) { _ in syncConfiguration() }
        .onChange(of: triggerMode) { _ in syncConfiguration() }
        .onChange(of: pressThreshold) { _ in syncConfiguration() }
        .onChange(of: velocityFromPressure) { _ in syncConfiguration() }
        .onChange(of: fixedVelocity) { _ in syncConfiguration() }
        .onChange(of: pressureToExpression) { _ in syncConfiguration() }
        .onChange(of: localHapticSound) { _ in syncConfiguration() }
        .onChange(of: trackpadInstrument) { _ in syncConfiguration() }
        .onChange(of: magicMouseInstrument) { _ in syncConfiguration() }
        .onChange(of: trackpadOutput) { _ in syncConfiguration() }
        .onChange(of: magicMouseOutput) { _ in syncConfiguration() }
        .onChange(of: drumLayout) { _ in syncConfiguration() }
        .onChange(of: stringLayout) { _ in syncConfiguration() }
        .onChange(of: mouseStringLayout) { _ in syncConfiguration() }
    }

    @ViewBuilder private var advancedSettings: some View {
        HStack(alignment: .top, spacing: 14) {
            GroupBox("Velocity & Expression") {
                VStack(alignment: .leading, spacing: 10) {
                    Toggle("Velocity from Contact Size", isOn: $velocityFromPressure)
                    if !velocityFromPressure {
                        Stepper("Fixed Velocity \(fixedVelocity)", value: $fixedVelocity, in: 1...127)
                    }
                    Toggle("Contact Size → Expression", isOn: $pressureToExpression)
                }
                .padding(6)
            }

            GroupBox("Haptic Output") {
                VStack(alignment: .leading, spacing: 10) {
                    Toggle("Enable Local Trackpad Haptics", isOn: $localHapticSound)
                    Text("This is a master switch. Each surface's Output selector determines whether it can drive the haptic motor.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .padding(6)
            }
        }

        if hasGuitar {
            if surfaceSelection.accepts(.trackpad) && trackpadInstrument.isStringSurface {
                GroupBox("Trackpad · Strings") {
                    StringLayoutEditor(layout:Binding(
                        get:{ effectiveStringLayout },
                        set:{ stringLayout = $0 }
                    ), localBendAvailable: trackpadOutput == .trackpadHaptic,
                    mpeBendAvailable: trackpadOutput.sendsMIDI && trackpadInstrument.isStringSurface,
                    mpeSelected: midiMode == .mpe)
                }.disabled(studio.touchRunning)
            }
            if surfaceSelection.accepts(.magicMouse) && magicMouseInstrument.isStringSurface {
                GroupBox("Magic Mouse · Strings") {
                    VStack(alignment:.leading,spacing:8) {
                        Toggle("Independent mouse tuning and span",isOn:Binding(
                            get:{ mouseStringLayout != nil },
                            set:{ mouseStringLayout = $0 ? effectiveStringLayout : nil }
                        ))
                        StringLayoutEditor(layout:Binding(
                            get:{ mouseStringLayout ?? effectiveStringLayout },
                            set:{ mouseStringLayout = $0 }
                        ), localBendAvailable: magicMouseOutput == .trackpadHaptic,
                        mpeBendAvailable: magicMouseOutput.sendsMIDI && magicMouseInstrument.isStringSurface,
                        mpeSelected: midiMode == .mpe).disabled(mouseStringLayout == nil)
                        if mouseStringLayout == nil {
                            Text("Using the shared/Trackpad string layout. Enable independent tuning to edit the mouse separately.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }.padding(6)
                }.disabled(studio.touchRunning)
            }
        }
        if hasChords {
            GroupBox("Physical Chord Pads") {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Your physical surface uses the shared eight-pad chord bank with Touch output and velocity. Lift to release. Use Standard MIDI and explicitly allow approximation for microtonal MIDI.")
                        .font(.caption).foregroundStyle(.secondary)
                }.padding(6)
            }
        }
        if configuration.hasMIDIOutput || separateMouseMIDIChannel != nil {
            GroupBox("Logic Pro / DAW MIDI Out") {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 14) {
                        if hasMelodic || hasChords || hasGuitar {
                            Picker("Melodic MIDI Mode", selection: $midiMode) {
                                ForEach(TouchMIDIMode.allCases) { Text($0.rawValue).tag($0) }
                            }
                            .pickerStyle(.segmented)
                            .frame(width: 260)
                            .disabled(studio.touchRunning)

                            Stepper("Melodic Channel \(midiChannel)", value: $midiChannel, in: 1...16)
                                .frame(width: 190)
                                .disabled(studio.touchRunning || midiMode == .mpe)
                        }
                        if hasDrums {
                            Label("Drums: GM Channel 10", systemImage: "drum")
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                    }

                    if canSplitDAWChannels || separateMouseMIDIChannel != nil {
                        Toggle("Separate Trackpad and Magic Mouse MIDI channels",isOn:Binding(
                            get:{ separateMouseMIDIChannel != nil },
                            set:{ enabled in separateMouseMIDIChannel = enabled ? (midiChannel == 3 ? 4 : 3) : nil }
                        )).disabled(studio.touchRunning)
                        if let mouse = separateMouseMIDIChannel {
                            Stepper("Magic Mouse Channel \(mouse)",value:Binding(
                                get:{ separateMouseMIDIChannel ?? 3 },
                                set:{ separateMouseMIDIChannel = $0 }
                            ),in:1...16).disabled(studio.touchRunning)
                            if hasInvalidDAWSplit {
                                Text("Choose two distinct channels, Standard MIDI, and two pitched MIDI surfaces; turn off Fretless. Disable this split to use another mode.")
                                    .font(.caption).foregroundStyle(.orange)
                            } else {
                                Toggle("Independent MIDI sustain for each surface",isOn:Binding(
                                    get:{ independentDAWSustain ?? false },
                                    set:{ independentDAWSustain = $0 }
                                )).disabled(studio.touchRunning)
                                Text("Logic MIDI Input: NoSpeaker Touch MIDI Out · Trackpad Ch \(midiChannel) · Magic Mouse Ch \(mouse). " +
                                    ((independentDAWSustain ?? false) ? "Each enabled surface pedal targets its own MIDI channel." : "Either enabled pedal sustains both MIDI channels.") +
                                    " Local haptic sustain remains shared. Choose the Helper target channel explicitly.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }

                    if hasDrums {
                        Text("Drum pads send actual GM percussion notes, not pitched scale notes. In Logic Pro, use a drum instrument/kit with matching MIDI note assignments. Channel 10 by itself does not select a drum instrument.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    if hasDrums && hasMelodic && midiChannel == 10 && midiMode == .standard {
                        Text("Channel 10 is reserved for drums here. Melodic notes are automatically routed to Channel 1.")
                            .font(.caption)
                            .foregroundStyle(.orange)
                    }
                    if needsFretlessMPE {
                        Text("Start with MPE enables independent fretless MIDI bends. Standard MIDI can play only one fretless melodic finger; turn Multi Touch off to use it.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    if hasMelodic && midiMode == .mpe {
                        Text("MPE member channels 2–16 are allocated per finger, excluding drum Channel 10. Use an MPE-capable DAW instrument with matching per-member pitch-bend ranges.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(6)
            }
        }

        GroupBox("Touch Instrument Sustain") {
            VStack(alignment: .leading, spacing: 10) {
                Toggle("Enable Sustain", isOn: $sustainEnabled)
                    .disabled(studio.touchRunning)
                Text("Sustain holds local haptic notes when the motor is enabled, and emits MIDI CC64 when this instrument is routed to a DAW.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                if sustainEnabled {
                    SustainSettingsPanel(
                        surfaceSelection: surfaceSelection,
                        playing: studio.touchRunning,
                        active: studio.touchInstrumentSustainActive,
                        trackpadEnabled: $sustainTrackpadEnabled,
                        trackpadGesture: $sustainTrackpadGesture,
                        trackpadThreshold: $sustainTrackpadThreshold,
                        trackpadSensor: $sustainTrackpadSensor,
                        magicMouseEnabled: $sustainMouseEnabled,
                        magicMouseGesture: $sustainMouseGesture,
                        magicMouseTapThreshold: $sustainMouseTapThreshold,
                        contactDisplay: studio.touchDisplay,
                        mouseContactSize: { $0.surface == .magicMouse && $0.isTouching ? $0.pressure : nil }
                    )
                    .disabled(studio.touchRunning)
                }
            }
            .padding(6)
        }
    }

    @ViewBuilder private var playingMaps: some View {
        if surfaceSelection == .both {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 14, alignment: .top)],
                      alignment: .leading, spacing: 12) {
                surfaceMap(surface: .trackpad, instrument: trackpadInstrument, route: trackpadOutput)
                surfaceMap(surface: .magicMouse, instrument: magicMouseInstrument, route: magicMouseOutput)
            }
        } else if surfaceSelection == .trackpad {
            surfaceMap(surface: .trackpad, instrument: trackpadInstrument, route: trackpadOutput)
        } else {
            surfaceMap(surface: .magicMouse, instrument: magicMouseInstrument, route: magicMouseOutput)
        }
    }

    @ViewBuilder private var playingDetails: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) { playingOptions }
            VStack(alignment: .leading, spacing: 6) { playingOptions }
        }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 175), spacing: 12, alignment: .leading)], alignment: .leading, spacing: 8) {
            if hasMelodic {
                Picker("Scale", selection: $scale) {
                    ForEach(TouchScale.allCases) { Text($0.rawValue).tag($0) }
                }
                .frame(maxWidth: 215)
                .disabled(studio.touchRunning || (!fretless && studio.touchCustomScale != nil))

                Stepper("Root \(rootName)", value: $root, in: 24...96)
                    .frame(maxWidth: 195)
                    .disabled(studio.touchRunning)

                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(fretless ? "Pitch Size" : "Note Width")
                        Spacer()
                        Text(String(format: "%.2fx", zoneWidth)).monospacedDigit()
                    }
                    Slider(value: $zoneWidth, in: 0.5...2.0, step: 0.05)
                    if fretless {
                        Text(String(format: "%.1f semitones across surface", effectivePitchSpan))
                            .font(.caption2).foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: 230)
                .disabled(studio.touchRunning)
            }

            if hasDrums {
                Picker("GM Drum Pads", selection: $drumLayout) {
                    ForEach(DrumPadLayout.allCases) { Text($0.rawValue).tag($0) }
                }
                .frame(maxWidth: 195)
                .disabled(studio.touchRunning)
            }

        }

        if hasMelodic {
            GroupBox("Shared scale & tuning") {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Button("Use chord-bank scale") { studio.useChordBankScaleForTouch() }
                        if let custom = studio.touchCustomScale {
                            Text(custom.name).font(.headline)
                            Button("Use built-in Touch scale") { studio.clearTouchCustomScale() }
                        }
                    }.disabled(studio.touchRunning || fretless)
                    if fretless {
                        Text("Fretless uses continuous pitch; custom fret tuning is bypassed.")
                            .font(.caption).foregroundStyle(.secondary)
                    } else if let custom = studio.touchCustomScale {
                        Text("Copied from the chord bank; follows the Touch root and note width. Re-copy after editing the bank. " +
                             (custom.isMicrotonal ? "Haptic notes use cent offsets. MPE preserves tuning; Standard MIDI requires explicit approximation." : "Equal-tempered custom degrees."))
                            .font(.caption).foregroundStyle(.secondary)
                    } else {
                        Text("Optional: reuse any built-in or custom chord-bank scale for fretted notes.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    if !configuration.permitsMelodicMIDI(isMPE: midiMode == .mpe) {
                        Text("For custom cent offsets, select MPE in MIDI routing, choose a haptic-only route, or explicitly allow Standard MIDI approximation in the bank's Scale Editor and re-copy.")
                            .font(.caption).foregroundStyle(.orange)
                    }
                }.padding(6)
            }
        }

        GroupBox("Trigger") {
            VStack(alignment: .leading, spacing: 10) {
                Picker("Trigger", selection: $triggerMode) {
                    Text("Play on Touch").tag(TouchTriggerMode.touch)
                    Text("Contact Size").tag(TouchTriggerMode.press)
                }
                .pickerStyle(.segmented)

                if triggerMode == .press {
                    Text("Notes start when the contact-size reading reaches the threshold. Lower it to play with smaller contacts.")
                        .font(.caption).foregroundStyle(.secondary)
                    Slider(value: $pressThreshold, in: 0.1...1.0, step: 0.05) {
                        Text("Contact size threshold")
                    } minimumValueLabel: {
                        Text("10%")
                    } maximumValueLabel: {
                        Text("100%")
                    }
                    .accessibilityValue(pressThreshold.formatted(.percent.precision(.fractionLength(0))))
                    Text("Threshold: \(pressThreshold.formatted(.percent.precision(.fractionLength(0)))) of the sensor scale")
                        .font(.caption).foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                } else {
                    Text("A light touch can trigger notes without a physical click. Recommended for Magic Mouse.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(6)
        }
        SurfaceGesturePreviewPanel(running: studio.touchRunning) { preview, trigger in
            guard !studio.touchRunning else { return }
            switch preview.layout {
            case .strings:
                trackpadInstrument = preview.pitchMode == .fretted ? .guitar : .fretlessStrings
            case .drums: trackpadInstrument = .drums
            case .chords: trackpadInstrument = .chords
            case .piano, .strips:
                trackpadInstrument = .melodic
                fretless = preview.pitchMode == .fretless
            case .custom: return
            }
            if !surfaceSelection.accepts(.trackpad) { surfaceSelection = .trackpad }
            triggerMode = trigger == .touch ? .touch : .press
        }
    }

    @ViewBuilder private var playingOptions: some View {
        Toggle(word("MIDI Multi Touch"), isOn: $multiTouch)
            .toggleStyle(.switch).disabled(studio.touchRunning)
        Button(word("Scales & Tuning"), action: openTheory)
        if hasChords { Button(word("Open shared chord bank"), action: openChords) }
    }

    private var hasHapticRoute: Bool {
        configuration.selectedSurfaces.contains { configuration.output(for: $0).sendsHaptics }
    }

    private var silentRoute: Bool {
        !configuration.hasMIDIOutput && !localHapticSound
    }

    private var performanceSetup: some View {
        VStack(alignment: .leading, spacing: 12) {
            Picker(word("Play with"), selection: $surfaceSelection) {
                ForEach(TouchSurfaceSelection.allCases) { Text(word($0.rawValue)).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize(horizontal: false, vertical: true)
            .disabled(studio.touchRunning)

            ForEach(configuration.selectedSurfaces) { surface in
                routeRow(surface)
            }

            if hasMelodic {
                Picker(word("Pitch"), selection: $fretless) {
                    Text(word("Fretted")).tag(false)
                    Text(word("Fretless")).tag(true)
                }.pickerStyle(.segmented).frame(maxWidth: 285)
                    .disabled(studio.touchRunning)
            }

            Divider()
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) { transport }
                VStack(alignment: .leading, spacing: 8) { transport }
            }
            if !studio.touchRunning && hasInvalidDAWSplit { midiSplitRecovery }
            if hasHapticRoute && !localHapticSound {
                Button(word("Enable local trackpad haptics")) { localHapticSound = true }
            } else if hasHapticRoute && studio.masterLevel == 0 {
                Label(word("Haptic level is zero. Raise it in the transport to feel notes."), systemImage: "speaker.slash")
                    .font(.callout)
            }
            if needsFretlessMPE && !studio.touchRunning {
                Text(word("Enable MPE on the receiving instrument for independent pitch on each finger."))
                    .font(.callout).foregroundStyle(.secondary)
            }
            if let actionIssue {
                Label(actionIssue, systemImage: "exclamationmark.circle")
                    .font(.callout).textSelection(.enabled)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.accentColor.opacity(0.045), in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color.secondary.opacity(0.22)))
    }

    private func routeRow(_ surface: TouchSurfaceKind) -> some View {
        let instrument = surface == .trackpad ? $trackpadInstrument : $magicMouseInstrument
        let output = surface == .trackpad ? $trackpadOutput : $magicMouseOutput
        return VStack(alignment: .leading, spacing: 4) {
            if surfaceSelection == .both {
                Label(word(surface.rawValue), systemImage: surface == .trackpad ? "rectangle" : "computermouse")
                    .font(.subheadline.bold())
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) { routePickers(surface, instrument, output) }
                VStack(alignment: .leading, spacing: 6) { routePickers(surface, instrument, output) }
            }
            if output.wrappedValue.sendsMIDI {
                HStack(spacing: 5) {
                    Text(verbatim: "NoSpeaker Touch MIDI Out")
                    Text("·")
                    if instrument.wrappedValue == .drums { Text(word("Channel") + " 10") }
                    else if midiMode == .mpe || needsFretlessMPE { Text("MPE") }
                    else {
                        Text(word("Channel") + " " + String(surface == .magicMouse ? (separateMouseMIDIChannel ?? midiChannel) : midiChannel))
                    }
                }.font(.caption.monospacedDigit()).foregroundStyle(.secondary).textSelection(.enabled)
            }
            if surface == .magicMouse && output.wrappedValue.sendsHaptics {
                Text(word("Play the mouse surface and feel its notes on the Force Touch trackpad."))
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder
    private func routePickers(_ surface: TouchSurfaceKind, _ instrument: Binding<SurfaceInstrumentMode>,
                              _ output: Binding<SurfaceOutputRoute>) -> some View {
        Picker(word("Instrument"), selection: instrument) {
            ForEach(SurfaceInstrumentMode.allCases) { Text(word($0.rawValue)).tag($0) }
        }
        .accessibilityLabel(word(surface.rawValue) + " · " + word("Instrument"))
        .disabled(studio.touchRunning)
        Picker(word("Output"), selection: output) {
            ForEach(SurfaceOutputRoute.allCases) { Text(word($0.rawValue)).tag($0) }
        }
        .accessibilityLabel(word(surface.rawValue) + " · " + word("Output"))
        .disabled(studio.touchRunning)
    }

    @ViewBuilder private var transport: some View {
        Button(word(studio.touchRunning ? "Stop Touch Instrument" : (needsFretlessMPE ? "Start with MPE" : "Start Touch Instrument")),
               action: changePlayback)
            .buttonStyle(.borderedProminent)
            .disabled(!studio.touchRunning && (hasInvalidDAWSplit || silentRoute || studio.uiInspection))
        if !studio.touchRunning {
            Button(word(monitoringRequested && studio.touchPreviewRunning ? "Stop contact monitor" : "Monitor contacts")) {
                actionIssue = nil
                if monitoringRequested && studio.touchPreviewRunning {
                    studio.stopTouchPreview()
                    monitoringRequested = false
                } else {
                    studio.startTouchPreview(configuration: configuration)
                    monitoringRequested = studio.touchPreviewRunning
                    if !monitoringRequested { actionIssue = studio.lastError ?? word("Contact monitor unavailable") }
                }
            }.disabled(studio.uiInspection)
        }
        if studio.touchRunning {
            Label(word("Playing"), systemImage: "waveform").foregroundStyle(Color.accentColor)
        } else if monitoringRequested && studio.touchPreviewRunning {
            Label(word("Monitoring contacts only"), systemImage: "eye").font(.callout)
        }
    }

    private func changePlayback() {
        actionIssue = nil
        if studio.touchRunning {
            studio.stopTouch()
            if !monitoringRequested { studio.stopTouchPreview() }
            return
        }
        guard !hasInvalidDAWSplit, !silentRoute else { return }
        let selectedMode: TouchMIDIMode = needsFretlessMPE ? .mpe : midiMode
        midiMode = selectedMode
        studio.startTouch(configuration: configuration, midiOut: configuration.hasMIDIOutput,
                          midiMode: selectedMode, multiTouch: multiTouch, midiChannel: midiChannel - 1,
                          separateChannels: separateDAWChannels, independentDAWSustain: independentDAWSustain ?? false,
                          sustainSettings: .init(trackpadEnabled: sustainEnabled && sustainTrackpadEnabled,
                                                 trackpadContactThreshold: sustainTrackpadThreshold,
                                                 magicMouseEnabled: sustainEnabled && sustainMouseEnabled,
                                                 magicMouseGesture: sustainMouseGesture,
                                                 trackpadGesture: sustainTrackpadGesture,
                                                 trackpadSensor: sustainTrackpadSensor,
                                                 magicMouseTapThreshold: sustainMouseTapThreshold ?? 0))
        if !studio.touchRunning {
            actionIssue = studio.lastError ?? word("Could not start the selected surface.")
            if !monitoringRequested && studio.touchPreviewRunning { studio.stopTouchPreview() }
        }
    }

    @ViewBuilder
    private func surfaceMap(
        surface: TouchSurfaceKind,
        instrument: SurfaceInstrumentMode,
        route: SurfaceOutputRoute
    ) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack {
                Text(surface.rawValue)
                    .font(.headline)
                Text(instrument == .drums ? "GM Drum Pads" : (instrument == .chords ? "Physical Chord Pads" : instrument.rawValue))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Spacer()
                Text(word("Output") + " · " + word(route.rawValue))
                    .font(.caption.weight(.semibold))
            }

            DeviceSurfaceFrame(surface: surface, orientation: studio.magicMouseOrientation) {
                PerformanceDisplayReader(display: studio.touchDisplay) { contacts in
                    TouchSurfaceMap(
                        notes: mappedMIDINotes,
                        drumLayout: drumLayout,
                        chordBank: studio.chordBank,
                        stringLayout: configuration.strings(for:surface),
                        instrument: instrument,
                        rootMIDI: root,
                        fretless: fretless,
                        pitchSpan: effectivePitchSpan,
                        states: contacts.filter { $0.surface == surface },
                        active: studio.touchRunning,
                        surfaceSelection: surface == .trackpad ? .trackpad : .magicMouse
                    )
                }
            }
            .frame(maxWidth: 700, maxHeight: surfaceSelection == .both ? 280 : 340)
            .frame(maxWidth: .infinity)
            if instrument == .melodic {
                Label(fretless ? "X: continuous pitch · Y: vibrato" : "X: note zones · Y: vibrato",
                      systemImage: "arrow.left.and.right")
                    .font(.caption).foregroundStyle(.secondary)
            }
            if instrument == .drums {
                if route.sendsHaptics {
                    Text(word("Each finger can strike a drum. Choose Play on Touch for light taps."))
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text(drumLayout.isGrid
                     ? "Physical X/Y pads · lift and touch to strike another pad."
                     : "Legacy horizontal strip · lift and touch to retrigger haptics.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func syncConfiguration() {
        if actionIssue != nil { actionIssue = nil }
        studio.updateTouchConfiguration(configuration)
    }
}

private struct StringLayoutEditor: View {
    @Binding var layout: StringSurfaceLayout
    let localBendAvailable: Bool
    let mpeBendAvailable: Bool
    let mpeSelected: Bool
    @State private var fretText = ""
    @State private var fretError = ""
    var body: some View {
                        VStack(alignment:.leading,spacing:8) {
                            Picker("Tuning",selection:Binding(
                                get:{ layout.tuning },
                                set:{ var next = layout; next.tuning = $0; next.customOpenNotes = nil; layout = next }
                            )) {
                                ForEach(StringTuning.allCases) { Text($0.rawValue).tag($0) }
                            }
                            Stepper("Pitch span: \(layout.frets) semitones",value:Binding(
                                get:{ layout.frets },
                                set:{ var next = layout; next.frets = $0; if next.isValid { layout = next } }
                            ),in:4...24)
                            Picker("Fret division",selection:Binding(
                                get:{ layout.effectiveDivision },
                                set:{ var next = layout; next.fretDivision = $0 == .edo12 ? nil : $0; next.customFretCents = nil; layout = next; fretError = "" }
                            )) {
                                ForEach(StringFretDivision.allCases) { Text($0.title).tag($0) }
                            }
                            HStack {
                                TextField("Custom fret cents, e.g. 0, 200, 350, 500, 700, 1200",text:$fretText)
                                Button("Apply") {
                                    guard let cents = StringSurfaceLayout.parseFretCents(fretText) else {
                                        fretError = "Enter 2–107 increasing integer cent values, starting at 0."
                                        return
                                    }
                                    var next = layout
                                    next.customFretCents = cents
                                    guard next.isValid else {
                                        fretError = "Custom frets must fit inside the selected pitch span."
                                        return
                                    }
                                    layout = next
                                    fretError = ""
                                }
                                Button("Reset to EDO") {
                                    var next = layout
                                    next.customFretCents = nil
                                    layout = next
                                    fretError = ""
                                }.disabled(layout.customFretCents == nil)
                            }
                            if let cents = layout.customFretCents {
                                Text("Custom frets: " + cents.map(String.init).joined(separator:", "))
                                    .font(.caption).textSelection(.enabled)
                            }
                            if !fretError.isEmpty { Text(fretError).font(.caption).foregroundStyle(.orange) }
                            Text("\(layout.columns) discrete positions including open string. 24-EDO gives quarter tones; 53-EDO gives equal commas, not a complete makam. Custom fret cents override the EDO choice. Microtonal MIDI requires MPE. Fretless mode ignores fret divisions.")
                                .font(.caption).foregroundStyle(.secondary)
                            Toggle("Custom open-string tuning",isOn:Binding(
                                get:{ layout.customOpenNotes != nil },
                                set:{ enabled in
                                    var next = layout
                                    next.customOpenNotes = enabled ? next.tuning.openNotes : nil
                                    layout = next
                                }
                            ))
                            if let notes = layout.customOpenNotes {
                                Stepper("Strings: \(notes.count)",value:Binding(
                                    get:{ notes.count },
                                    set:{ count in
                                        guard (3...8).contains(count) else { return }
                                        var next = layout
                                        var pitches = Array(notes.prefix(count))
                                        while pitches.count < count { pitches.append(max(0,(pitches.last ?? 40)-5)) }
                                        next.customOpenNotes = pitches
                                        if next.isValid { layout = next }
                                    }
                                ),in:3...8)
                                ForEach(notes.indices,id:\.self) { row in
                                    Stepper("String \(row+1): \((try? MusicTheory.noteName(midi:notes[row])) ?? String(notes[row])) · MIDI \(notes[row])",
                                        value:Binding(
                                            get:{ notes[row] },
                                            set:{ pitch in
                                                var next = layout
                                                guard var pitches = next.customOpenNotes, pitches.indices.contains(row) else { return }
                                                pitches[row] = pitch
                                                next.customOpenNotes = pitches
                                                if next.isValid { layout = next }
                                            }
                                        ),in:0...(127-layout.frets))
                                }
                            }
                            Toggle("Hold nearest string and bend (local haptics)", isOn: Binding(
                                get: { layout.localStringBend == true },
                                set: { enabled in var next = layout; next.localStringBend = enabled ? true : nil; layout = next }
                            )).disabled(!localBendAvailable)
                            Toggle("Independent string bend (MPE MIDI)", isOn: Binding(
                                get: { layout.mpeStringBend == true },
                                set: { enabled in var next = layout; next.mpeStringBend = enabled ? true : nil; layout = next }
                            )).disabled(layout.mpeStringBend != true && !mpeBendAvailable)
                            if layout.mpeStringBend == true && (!mpeBendAvailable || !mpeSelected) {
                                Label("MPE bend needs a MIDI-capable string output and MPE mode. Select MPE or turn off this setting.", systemImage: "exclamationmark.triangle")
                                    .font(.caption).foregroundStyle(.orange)
                            }
                            if layout.localStringBend == true || layout.mpeStringBend == true {
                                Picker("String movement", selection: Binding(
                                    get: { layout.localStringGlide == true },
                                    set: { enabled in var next = layout; next.localStringGlide = enabled ? true : nil; layout = next }
                                )) {
                                    Text("Lock").tag(false)
                                    Text("Glide + Bend").tag(true)
                                }.pickerStyle(.segmented).disabled(!localBendAvailable && !mpeBendAvailable)
                            }
                            if (layout.localStringBend == true && localBendAvailable) || (layout.mpeStringBend == true && mpeBendAvailable) {
                                LocalStringResponseControls(response: Binding(
                                    get: { layout.effectiveLocalStringResponse },
                                    set: { value in var next = layout; next.localStringResponse = value; layout = next }
                                ), midiResponse: layout.mpeStringBend == true && mpeBendAvailable)
                            }
                            Text("Experimental: X selects frets or slides; Y bends the held string. Lock retains it until release; Glide crosses strings after the configured margin. Local bend uses haptic-only output; MPE bend supports MIDI and Both.")
                                .font(.caption).foregroundStyle(.secondary)
                            Text("Without local bend, X selects pitch and Y selects string. Fretted mode steps between notes; fretless mode slides continuously and requires MPE for MIDI. The haptic motor has a narrower frequency range than MIDI.")
                                .font(.caption).foregroundStyle(.secondary)
                        }.padding(6)
    }
}

private struct TouchSurfaceMap: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let notes: [Int]
    let drumLayout: DrumPadLayout
    private var drumPads: [DrumPad] { drumLayout.pads }
    let chordBank: ChordBank
    let stringLayout: StringSurfaceLayout
    let instrument: SurfaceInstrumentMode
    let rootMIDI: Int
    let fretless: Bool
    let pitchSpan: Double
    let states: [TouchPerformanceState]
    let active: Bool
    let surfaceSelection: TouchSurfaceSelection

    private func mappedStringY(_ state: TouchPerformanceState) -> Double {
        guard let row = state.localStringRow, stringLayout.rows > 0, (0..<stringLayout.rows).contains(row) else { return state.y }
        return 1 - (Double(row) + 0.5) / Double(stringLayout.rows)
    }

    private func drawsLiveCurve(row: Int) -> Bool {
        states.filter { state in
            state.isDown && state.localStringRow == row &&
                LiveStringBendFeedback(row: row, rows: stringLayout.rows, x: state.x,
                                       bend: state.localStringBendSemitones, reduceMotion: reduceMotion,
                                       range: state.localStringBendRange) != nil
        }.count == 1
    }

    var body: some View {
        GeometryReader { proxy in
            let count = max(instrument == .drums ? drumPads.count : notes.count, 1)
            let segmentWidth = proxy.size.width / CGFloat(count)

            ZStack(alignment: .topLeading) {
                if instrument == .guitar && stringLayout.isValid && stringLayout.isMicrotonal {
                    // Dense microtonal layout: one grid path, not hundreds
                    // of individual labels and repeated contact scans.
                    let w = proxy.size.width / CGFloat(stringLayout.columns)
                    let h = proxy.size.height / CGFloat(stringLayout.rows)
                    Path { path in
                        for i in 0...stringLayout.columns {
                            let x = CGFloat(i)*w
                            path.move(to:CGPoint(x:x,y:0))
                            path.addLine(to:CGPoint(x:x,y:proxy.size.height))
                        }
                        for i in 0..<stringLayout.rows where !drawsLiveCurve(row: i) {
                            let y = (CGFloat(i)+0.5)*h
                            path.move(to:CGPoint(x:0,y:y))
                            path.addLine(to:CGPoint(x:proxy.size.width,y:y))
                        }
                    }.stroke(Color.secondary.opacity(0.32),lineWidth:0.6)
                    ForEach(states.filter(\.isDown)) { state in
                        if let cell = stringLayout.cell(x:state.x,y:mappedStringY(state)) {
                            Rectangle().fill(Color.accentColor.opacity(0.45))
                                .frame(width:max(1,w),height:h)
                                .position(x:(CGFloat(cell.fret)+0.5)*w,y:(CGFloat(cell.string)+0.5)*h)
                        }
                    }
                } else if instrument == .fretlessStrings && stringLayout.isValid {
                    let height = proxy.size.height / CGFloat(stringLayout.rows)
                    ForEach(0..<stringLayout.rows,id:\.self) { row in
                        let openNote = stringLayout.openNotes[row]
                        ZStack(alignment:.leading) {
                            Rectangle().fill(states.contains { $0.isDown && stringLayout.continuousCell(x:$0.x,y:mappedStringY($0))?.string == row }
                                ? Color.accentColor.opacity(0.20) : Color.secondary.opacity(0.04))
                            if !drawsLiveCurve(row: row) {
                                Rectangle().fill(Color.secondary.opacity(0.6)).frame(height:1)
                            }
                            Text((try? MusicTheory.noteName(midi:openNote)) ?? String(openNote))
                                .font(.caption2).padding(4).background(.background)
                        }.frame(width:proxy.size.width,height:height)
                        .position(x:proxy.size.width/2,y:(CGFloat(row)+0.5)*height)
                    }
                } else if instrument == .guitar && stringLayout.isValid {
                    let width = proxy.size.width / CGFloat(stringLayout.columns)
                    let height = proxy.size.height / CGFloat(stringLayout.rows)
                    ForEach(0..<stringLayout.rows,id:\.self) { row in
                        let openNote = stringLayout.openNotes[row]
                        ForEach(0..<stringLayout.columns,id:\.self) { fret in
                            let hit = states.contains {
                                $0.isDown && stringLayout.cell(x:$0.x,y:mappedStringY($0))?.string == row &&
                                (instrument == .fretlessStrings || stringLayout.cell(x:$0.x,y:mappedStringY($0))?.fret == fret)
                            }
                            ZStack {
                                Rectangle().fill(hit ? Color.accentColor.opacity(0.55) : Color.secondary.opacity(fret == 0 ? 0.18 : 0.04))
                                Rectangle().strokeBorder(Color.secondary.opacity(instrument == .fretlessStrings ? 0.035 : 0.18))
                                if !drawsLiveCurve(row: row) {
                                Rectangle().fill(Color.secondary.opacity(0.6)).frame(height:1)
                            }
                                if fret == 0 {
                                    Text((try? MusicTheory.noteName(midi:openNote)) ?? String(openNote)).font(.caption2)
                                        .padding(2).background(.background)
                                } else if row == 0 {
                                    Text(String(fret)).font(.system(size:9,design:.monospaced))
                                        .padding(2).background(.background)
                                }
                            }.frame(width:width,height:height)
                            .position(x:(CGFloat(fret)+0.5)*width,y:(CGFloat(row)+0.5)*height)
                        }
                    }
                } else if instrument == .chords {
                    let width = proxy.size.width / 4
                    let height = proxy.size.height / 2
                    ForEach(0..<ChordBank.padCount,id:\.self) { slot in
                        let pad = chordBank.pad(at:slot)
                        let pressed = states.contains { $0.isDown && $0.chordSlot == slot }
                        ZStack {
                            RoundedRectangle(cornerRadius:8)
                                .fill(pressed ? Color.accentColor.opacity(0.4) : Color.secondary.opacity(0.08))
                            RoundedRectangle(cornerRadius:8).strokeBorder(Color.secondary.opacity(0.24))
                            VStack(spacing:4) {
                                Text(pad?.name ?? "Unavailable").font(.headline)
                                    .lineLimit(1).minimumScaleFactor(0.7)
                                Text(pad?.noteNames ?? "").font(.caption2).lineLimit(2)
                            }.padding(3)
                        }
                        .frame(width:max(1,width-4),height:max(1,height-4))
                        .position(x:(CGFloat(slot % 4)+0.5)*width,y:(CGFloat(slot / 4)+0.5)*height)
                    }
                } else if instrument == .drums {
                    let cellWidth = proxy.size.width / CGFloat(drumLayout.columns)
                    let cellHeight = proxy.size.height / CGFloat(drumLayout.rows)
                    ForEach(drumPads.indices, id: \.self) { index in
                        let pad = drumPads[index]
                        let column = index % drumLayout.columns
                        let row = index / drumLayout.columns
                        let pressed = states.contains { $0.isDown && $0.quantizedMIDI == pad.midiNote }
                        ZStack {
                            RoundedRectangle(cornerRadius: 8)
                                .fill(pressed ? Color.accentColor.opacity(0.4) : Color.secondary.opacity(0.08))
                            RoundedRectangle(cornerRadius: 8)
                                .strokeBorder(Color.secondary.opacity(0.24))
                            VStack(spacing: 4) {
                                Text(pad.name).font(.system(size: 12, weight: .semibold))
                                    .lineLimit(2).minimumScaleFactor(0.6)
                                Text("GM \(pad.midiNote)").font(.caption2.monospaced())
                                    .foregroundStyle(.secondary)
                            }
                            .padding(3)
                        }
                        .frame(width: max(1, cellWidth - 4), height: max(1, cellHeight - 4))
                        .position(x: (CGFloat(column) + 0.5) * cellWidth,
                                  y: (CGFloat(row) + 0.5) * cellHeight)
                    }
                } else if fretless {
                    ForEach(notes.indices, id: \.self) { index in
                        let note = notes[index]
                        let offset = Double(note - rootMIDI)
                        if offset >= 0, offset <= pitchSpan {
                            let x = proxy.size.width * CGFloat(offset / max(1, pitchSpan))
                            Rectangle()
                                .fill(.secondary.opacity((note - rootMIDI) % 12 == 0 ? 0.42 : 0.22))
                                .frame(width: (note - rootMIDI) % 12 == 0 ? 2 : 1,
                                       height: max(1, proxy.size.height - 20))
                                .position(x: min(proxy.size.width - 1, max(1, x)),
                                          y: proxy.size.height / 2)
                            Text((try? MusicTheory.noteName(midi: note)) ?? "\(note)")
                                .font(.caption2.monospaced())
                                .position(x: min(proxy.size.width - 22, max(22, x)), y: 18)
                        }
                    }
                } else {
                    ForEach(notes.indices, id: \.self) { index in
                        let note = notes[index]
                        let x = segmentWidth * (CGFloat(index) + 0.5)

                        if index > 0 {
                            Rectangle()
                                .fill(.secondary.opacity(0.22))
                                .frame(width: 1, height: max(1, proxy.size.height - 20))
                                .position(x: segmentWidth * CGFloat(index),
                                          y: proxy.size.height / 2)
                        }
                        let pressed = states.contains { $0.isDown && $0.quantizedMIDI == note }
                        ZStack(alignment: .top) {
                            RoundedRectangle(cornerRadius: 6)
                                .fill(pressed ? Color.accentColor.opacity(0.48) : Color.secondary.opacity(0.09))
                            VStack(spacing: 3) {
                                Text((try? MusicTheory.noteName(midi: note)) ?? "\(note)")
                                    .font(.caption.monospaced().weight(.semibold))
                                    .lineLimit(1).minimumScaleFactor(0.55)
                                if segmentWidth >= 48 {
                                    Text("MIDI \(note)")
                                        .font(.system(size: 8, design: .monospaced))
                                        .foregroundStyle(.secondary)
                                }
                            }.padding(.top, 10)
                        }
                        .frame(width: max(1, segmentWidth - 3), height: max(1, proxy.size.height - 4))
                        .position(x: x, y: proxy.size.height / 2)
                    }
                }

                if instrument.isStringSurface && stringLayout.isValid {
                    LiveStringBendOverlay(states: states, rows: stringLayout.rows, reduceMotion: reduceMotion)
                }

                ForEach(Array(states.enumerated()), id: \.element.id) { index, state in
                    LiveTouchContactMarker(state: state, index: index, size: proxy.size)
                }

                if states.isEmpty && instrument == .melodic {
                    VStack(spacing: 8) {
                        Image(systemName: surfaceSelection == .magicMouse
                              ? "computermouse" : "hand.point.up.left")
                            .font(.system(size: 34))
                        Text(active ? "Touch \(surfaceSelection.rawValue) to play" : "Surface guide · start instrument to play")
                            .font(.callout)
                    }
                    .foregroundStyle(.secondary)
                    .position(x: proxy.size.width / 2, y: proxy.size.height * 0.65)
                }
            }
            .frame(width: proxy.size.width, height: proxy.size.height, alignment: .topLeading)
        }
    }
}

private struct SequencerTakeStatus: View {
    @EnvironmentObject private var studio: StudioController
    @EnvironmentObject private var sequencerDisplay: PerformanceDisplayState<SequencerTakePresentation>
    let kind: FrozenSequencerPattern.Kind

    var body: some View {
        let presentation = sequencerDisplay.value
        let cleanupPending = studio.sequenceCleanupPending || presentation.phase == .cleanupPending
        VStack(alignment: .leading, spacing: 5) {
            if presentation.needsMIDIStopControl(running: studio.sequenceRunning, cleanupPending: cleanupPending) {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        if let take = presentation.take {
                            let name = take.kind == .notes ? "Note" : "Drum"
                            switch presentation.phase {
                            case .idle:
                                EmptyView()
                            case .starting:
                                Text("\(name) MIDI take · starting")
                            case .playing:
                                if let position = presentation.position {
                                    Text("\(name) MIDI take · last confirmed step \(position.gridStep + 1)")
                                } else {
                                    Text("\(name) MIDI take · awaiting confirmed position")
                                }
                            case .stopping:
                                Text("\(name) MIDI take · stopping")
                            case .cleanupPending:
                                Text("\(name) MIDI cleanup pending")
                            }
                            if take.kind == kind {
                                Text("Grid marker shows transport position, not sounding notes. Edits affect the next take.")
                                    .font(.caption).foregroundStyle(.secondary)
                            } else {
                                Text("The other sequencer owns this take. Stop it here before starting another.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        } else {
                            Text(cleanupPending ? "Sequencer MIDI cleanup pending" : "Sequencer MIDI playback active")
                            Text("No confirmed grid position is available for this playback mode.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        if cleanupPending {
                            Text("Retry MIDI Stop before starting another MIDI take.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                    Button(cleanupPending ? "Retry MIDI Stop" : "Stop Pattern") {
                        studio.stopLiveSequence()
                    }
                    .disabled(presentation.phase == .stopping)
                }
            }
            Text(studio.sequenceStatus)
                .font(.caption).foregroundStyle(.secondary)
                .accessibilityLabel("Sequencer MIDI status: \(studio.sequenceStatus)")
        }
        .font(.callout)
    }
}

/// Mark only a scheduler-confirmed subdivision, independently of draft note state.
struct SequencerGridMarker: ViewModifier {
    let current: Bool

    func body(content: Content) -> some View {
        content.overlay {
            if current {
                RoundedRectangle(cornerRadius: 6)
                    .strokeBorder(.primary, lineWidth: 2)
                    .padding(1)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
        }
        .accessibilityHint(current ? "Last confirmed transport step; draft edits may differ from playback." : "")
    }
}

struct SequencerGridDisplay<Grid: View>: View {
    @EnvironmentObject private var display: PerformanceDisplayState<SequencerTakePresentation>
    let kind: FrozenSequencerPattern.Kind
    @ViewBuilder let grid: (Int?) -> Grid

    var body: some View {
        grid(display.value.confirmedGridStep(for: kind))
    }
}

private struct NoteSequencerView: View {
    @EnvironmentObject private var studio: StudioController
    @Binding var notes: [Int?]
    @Binding var selectedMIDI: Int
    @Binding var velocity: Double
    @Binding var loop: Bool
    @Binding var groove: GrooveSettings?
    @Binding var output: MusicalOutput?

    var body: some View {
        let gridIsEmpty = notes.allSatisfy { $0 == nil }
        ScrollView {
        VStack(alignment: .leading, spacing: 20) {
            PageHeader(title: "Note Sequencer", subtitle: "Build or generate a 16-step melody and play it directly through the haptic motor.")
            NoteComposerPanel(notes: $notes)
            MelodicGeneratorPanel(notes: $notes, bpm: studio.bpm)
            ReadySongImportPanel()
            GroovePanel(settings: $groove)
            SequencerOutputPanel(output: $output)
            SequencerTakeStatus(kind: .notes)
            HStack {
                Stepper("Selected note: \((try? MusicTheory.noteName(midi: selectedMIDI)) ?? "-")", value: $selectedMIDI, in: 48...95)
                Slider(value: $velocity, in: 0.1...1) { Text("Velocity") }.frame(width: 180)
                Toggle("Loop", isOn: $loop).toggleStyle(.switch)
                Spacer()
                Button("Play Pattern") { play() }.buttonStyle(.borderedProminent)
                    .disabled(gridIsEmpty || studio.sequenceRunning || ((output ?? .haptic).sendsMIDI &&
                        !studio.sequencerDisplay.value.permitsMIDIStart(running: studio.sequenceRunning, cleanupPending: studio.sequenceCleanupPending)))
                MIDIClipExportButton(filename: "TIHULU Notes",title:studio.chordBank.customScale?.isMicrotonal == true ? "Export MIDI (12-TET)" : "Export MIDI") {
                    try makeClip()
                }.disabled(gridIsEmpty)
                if let scale = studio.chordBank.customScale,scale.isMicrotonal {
                    Button("Play tuned MIDI") {
                        studio.startTunedNoteSequence(output:output ?? .haptic,loop:loop,makeClip:makeClip)
                    }.disabled(gridIsEmpty || !studio.sequencerDisplay.value.permitsMIDIStart(running: studio.sequenceRunning, cleanupPending: studio.sequenceCleanupPending) ||
                        !(output ?? .haptic).sendsMIDI || (output ?? .haptic).sendsHaptics)
                    MIDIClipExportButton(filename:"TIHULU Tuned Notes",title:"Export tuned MPE",makeData:{
                        try TunedMIDIClip(makeClip(),scale:scale,root:studio.chordBank.root).encoded()
                    }).disabled(gridIsEmpty)
                }
                Button("Clear") { notes = Array(repeating: nil, count: 16) }
            }
            if studio.chordBank.customScale?.isMicrotonal == true {
                Text("Play tuned MIDI requires MIDI-only output. Route TIHULU Tuned Sequencer MPE to a dedicated MPE instrument. Normal Play Pattern remains 12-TET; do not merge the two MIDI sources onto the same instrument.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            if gridIsEmpty {
                Text("Choose a note, then select a step below to add it to the pattern.")
                    .font(.callout)
            }
            SequencerGridDisplay(kind: .notes) { currentStep in
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 8), spacing: 8) {
                    ForEach(0..<16, id: \.self) { index in
                        let pitchName = notes[index].flatMap { try? MusicTheory.noteName(midi: $0) }
                        Button {
                            notes[index] = notes[index] == nil ? selectedMIDI : nil
                        } label: {
                            VStack(spacing: 4) {
                                Text("\(index + 1)").font(.caption).foregroundStyle(.secondary)
                                Text(pitchName ?? "—").font(.headline.monospaced())
                            }.frame(maxWidth: .infinity, minHeight: 60)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(notes[index] == nil ? .gray.opacity(0.32) : .accentColor)
                        .accessibilityLabel("Note step \(index + 1)")
                        .accessibilityValue(Text(pitchName ?? "Rest"))
                        .modifier(SequencerGridMarker(current: currentStep == index))
                        .contextMenu {
                            Button("Set selected note") { notes[index] = selectedMIDI }
                            transposeButton("Up one octave", at: index, by: 12)
                            transposeButton("Down one octave", at: index, by: -12)
                            Button("Clear") { notes[index] = nil }
                        }
                    }
                }
            }
            Spacer()
        }.padding(28)
        }
    }

    private func transposeButton(_ title: LocalizedStringKey, at index: Int, by semitones: Int) -> some View {
        let target = notes[index].flatMap { MusicTheory.transposed(midi: $0, by: semitones) }
        return Button(title) {
            if let target { notes[index] = target }
        }
        .disabled(target == nil)
    }

    private var noteSteps: [NoteStep] {
        notes.enumerated().compactMap { index, note -> NoteStep? in
            guard let note else { return nil }
            return NoteStep(index: index, midi: note, velocity: velocity, gate: 0.8)
        }
    }

    private func makeClip() throws -> MIDIClip {
        let clip = try MIDIClip.melody(.init(bpm: studio.bpm, steps: noteSteps))
        return try groove?.apply(to: clip) ?? clip
    }

    private func play() {
        if (output ?? .haptic).sendsMIDI {
            studio.startFrozenSequence(output: output ?? .haptic) {
                try FrozenSequencerPattern(notes: .init(bpm: studio.bpm, steps: noteSteps), loop: loop, groove: groove)
            }
        }
        else if groove != nil { studio.playGrooveClip(loop: loop, makeClip: makeClip) }
        else { studio.playNotes(noteSteps, loop: loop) }
    }
}

private struct DrumSequencerView: View {
    let openGamepad: () -> Void
    @EnvironmentObject private var studio: StudioController
    @Binding var draft: DrumDraft

    var body: some View {
        let gridIsEmpty = draft.active.isEmpty
        ScrollView {
        VStack(alignment: .leading, spacing: 18) {
            PageHeader(title: "Drum Sequencer", subtitle: "Sequence or generate haptic kick, snare, hats, clap and tom voices.")
            Button("Play drums with a gamepad", action: openGamepad)
            DrumComposerPanel(active: $draft.active)
            GroovePanel(settings: $draft.groove)
            SequencerOutputPanel(output: $draft.output)
            SequencerTakeStatus(kind: .drums)
            HStack {
                Toggle("Loop", isOn: $draft.loop)
                Spacer()
                Button("Play Pattern") { studio.playDrumDraft(draft) }.buttonStyle(.borderedProminent)
                    .disabled(gridIsEmpty || studio.sequenceRunning || ((draft.output ?? .haptic).sendsMIDI &&
                        !studio.sequencerDisplay.value.permitsMIDIStart(running: studio.sequenceRunning, cleanupPending: studio.sequenceCleanupPending)))
                MIDIClipExportButton(filename: "TIHULU Drums") {
                    try draft.take(bpm: studio.bpm).clip
                }.disabled(gridIsEmpty)
                Button("Clear") { draft.active.removeAll() }
            }
            if gridIsEmpty {
                Text("Choose a step in a drum row to add the first hit.")
                    .font(.callout)
            }
            StudioDrumStepGrid(active: $draft.active)
            Spacer()
        }.padding(28)
        }
    }

}


private struct MIDIHelperView: View {
    let openDeviceRouting: () -> Void
    let openGamepad: () -> Void
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    @State private var routingDetails: Bool?
    private var routingExpanded: Binding<Bool> {
        Binding(get:{routingDetails ?? interfaceDensity.expandsAdvancedByDefault},set:{routingDetails = $0})
    }

    @Binding var surfaceSelection: TouchSurfaceSelection
    @Binding var sendToDAW: Bool
    @Binding var localSound: Bool
    @Binding var targetChannel: Int
    @Binding var pitchBendRange: Int
    @Binding var vibratoCC: Int
    @Binding var expressionCC: Int

    @Binding var vibratoEnabled: Bool
    @Binding var pitchBendEnabled: Bool
    @Binding var expressionEnabled: Bool
    @Binding var sustainEnabled: Bool

    @Binding var trackpadSustainEnabled: Bool
    @Binding var trackpadSustainThreshold: Double
    @Binding var trackpadSustainSensor: TrackpadSustainSensor
    @Binding var trackpadSustainGesture: TrackpadSustainGesture
    @Binding var magicMouseSustainEnabled: Bool
    @Binding var magicMouseSustainGesture: MagicMouseSustainGesture
    @Binding var magicMouseTapThreshold: Double?
    @Binding var sharePedalSurface:Bool?
    @Binding var configureReceiverBendRange:Bool?
    @Binding var keyboardTarget: KeyboardPerformanceTarget?
    @ObservedObject private var keyboard = NativeKeyboardScaleHost.shared

    private var assignments: MIDIHelperAssignments {
        .init(vibrato: vibratoEnabled, pitchBend: pitchBendEnabled, expression: expressionEnabled)
    }
    private var keyboardConfigurationFrozen: Bool {
        studio.midiHelperRunning && studio.helperTargetsKeyboard
    }
    private var selectedPedals: MIDIHelperSustainSettings {
        MIDIHelperSustainSettings(trackpadEnabled: sustainEnabled && trackpadSustainEnabled,
                                   magicMouseEnabled: sustainEnabled && magicMouseSustainEnabled)
            .restricted(trackpad: surfaceSelection.accepts(.trackpad),
                        magicMouse: surfaceSelection.accepts(.magicMouse))
    }
    private var effectsBlocked: Bool {
        assignments.hasEffects && !HelperPerformancePolicy.hasExpressiveSurface(
            trackpadSelected: surfaceSelection.accepts(.trackpad),
            magicMouseSelected: surfaceSelection.accepts(.magicMouse),
            settings: selectedPedals, sharePedalSurface: sharePedalSurface ?? false)
    }
    private var startBlocker: String? {
        if let keyboardTarget, keyboard.performanceRoute?.target != keyboardTarget {
            return keyboardTarget == .standard
                ? "Start a Standard keyboard in Scales & Tuning before starting this Helper."
                : "Start World with Logic native sustain or Native MPE + Helpers before starting this Helper."
        }
        if keyboardTarget != nil && (!sendToDAW || localSound || configureReceiverBendRange == true) {
            return "Select the keyboard output again to enable MIDI and turn off local sound and automatic bend range."
        }
        if sendToDAW && !HelperCCPolicy.permits(vibrato: vibratoEnabled, expression: expressionEnabled,
                                               vibratoCC: vibratoCC, expressionCC: expressionCC) {
            return "Choose distinct supported expressive MIDI controls."
        }
        if keyboardTarget != nil && ((vibratoEnabled && !WorldLogicControlPolicy.permitsCC(vibratoCC)) ||
                                  (expressionEnabled && !WorldLogicControlPolicy.permitsCC(expressionCC))) {
            return "Keyboard Helper supports CC1, 4, 7, 11 and 74."
        }
        let pedal = selectedPedals.trackpadEnabled || selectedPedals.magicMouseEnabled
        if !localSound && (!sendToDAW || (!pedal && !assignments.hasEffects)) {
            return "Choose at least one active output and control, or use the input preview."
        }
        return nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PageHeader(
                    title: "MIDI Helper",
                    subtitle: "Combine keyboard chords with independent trackpad/Magic Mouse vibrato, pitch bend, expression and sustain controls."
                )

                ViewThatFits(in: .horizontal) {
                    HStack {
                        Button("Set up shared device routing", action: openDeviceRouting)
                        Button("Use a gamepad as Helper", action: openGamepad)
                    }
                    VStack(alignment: .leading) {
                        Button("Set up shared device routing", action: openDeviceRouting)
                        Button("Use a gamepad as Helper", action: openGamepad)
                    }
                }
                VStack(alignment: .leading, spacing: 10) {
                    Picker("Surface", selection: $surfaceSelection) {
                        ForEach(TouchSurfaceSelection.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .frame(maxWidth: 300, alignment: .leading)
                    .disabled(keyboardConfigurationFrozen)

                    if let route = keyboard.performanceRoute {
                        if !studio.midiHelperRunning,
                           keyboardTarget != route.target || !sendToDAW || localSound || configureReceiverBendRange == true {
                            Button(route.target == .standard ? "Use active Standard keyboard" : "Use active World keyboard") {
                                keyboardTarget = route.target
                                configureKeyboardOutput()
                            }.buttonStyle(.bordered)
                        }
                        if route.target == keyboardTarget {
                            Text("DAW input: " + route.dawInputDescription)
                                .font(.subheadline).textSelection(.enabled)
                        }
                    }
                    Button(studio.midiHelperRunning ? "Stop MIDI Helper" : "Start MIDI Helper") {
                        if studio.midiHelperRunning {
                            studio.stopMIDIHelper()
                        } else {
                            startHelper()
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!studio.midiHelperRunning && startBlocker != nil)
                }
                if keyboardConfigurationFrozen {
                    Label("Keyboard Helper is playing. Stop it to edit the surface, controls or routing.", systemImage: "lock")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if let reason = startBlocker, !studio.midiHelperRunning {
                    Label(reason, systemImage: "info.circle")
                        .font(.callout).foregroundStyle(.secondary)
                }
                GroupBox("Expression Mapping") {
                    VStack(alignment: .leading, spacing: 10) {
                      LazyVGrid(columns: [GridItem(.adaptive(minimum: 135), spacing: 12)], alignment: .leading, spacing: 8) {
                        Toggle("Vibrato", isOn: $vibratoEnabled)
                        Toggle("Pitch Bend", isOn: $pitchBendEnabled)
                        Toggle("Expression", isOn: $expressionEnabled)
                        Toggle("Sustain CC64", isOn: $sustainEnabled)
                      }
                      HStack {
                        Button("Keyboard Sustain Only") {
                            vibratoEnabled = false
                            pitchBendEnabled = false
                            expressionEnabled = false
                            sustainEnabled = true
                            trackpadSustainEnabled = surfaceSelection != .magicMouse
                            magicMouseSustainEnabled = surfaceSelection != .trackpad
                            sharePedalSurface = false
                            configureReceiverBendRange = false
                        }
                        Button("Hybrid Preset") {
                            vibratoEnabled = true
                            pitchBendEnabled = true
                            expressionEnabled = true
                            // Hybrid is explicit consent to share the pedal surface.
                            sharePedalSurface = true
                            vibratoCC = 1
                            expressionCC = 11
                        }
                      }
                      if effectsBlocked {
                          Text("The selected surfaces are assigned to sustain only. Enable shared controls to use bend, vibrato or expression.")
                              .font(.caption).foregroundStyle(.orange)
                          Button("Enable shared controls") { sharePedalSurface = true }
                      }
                    }
                    .padding(8)
                    .disabled(keyboardConfigurationFrozen)
                }

                // Keep the preview and route panels within the available width.
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 14) {
                        GroupBox("Device mapping") {
                            VStack(spacing: 12) {
                                PerformanceDisplayReader(display: studio.helperDisplay) { contacts in
                                    ForEach(TouchSurfaceKind.allCases.filter { surfaceSelection.accepts($0) }, id: \.self) { surface in
                                        HelperDevicePreview(
                                            surface: surface, orientation: studio.magicMouseOrientation,
                                            contacts: contacts.filter { $0.surface == surface },
                                            assignments: assignments,
                                            sustain: sustainEnabled && (surface == .trackpad ? trackpadSustainEnabled : magicMouseSustainEnabled),
                                            sharePedal: sharePedalSurface ?? false,
                                            vibratoCC: vibratoCC, expressionCC: expressionCC
                                        )
                                    }
                                }
                            }.padding(6)
                        }

                        if let keyboardTarget {
                            if let route = keyboard.performanceRoute, route.target == keyboardTarget {
                                GroupBox("Held keyboard keys") {
                                    KeyboardHeldNotesView(keyboard: keyboard, session: route.session)
                                }
                            }
                        } else {
                            GroupBox("Incoming Notes / Chord") {
                                IncomingMIDIMonitorView(compact: false)
                            }
                        }
                    }

                    VStack(alignment: .leading, spacing: 14) {
                        GroupBox("Routing") {
                            VStack(alignment: .leading, spacing: 11) {
                                Toggle("Send Helper to DAW (MIDI Out)", isOn: $sendToDAW)
                                    .disabled(keyboardTarget != nil)
                                Picker("Helper output", selection: $keyboardTarget) {
                                    Text("MIDI bridge").tag(nil as KeyboardPerformanceTarget?)
                                    Text("Standard keyboard").tag(Optional(KeyboardPerformanceTarget.standard))
                                    Text("World keyboard").tag(Optional(KeyboardPerformanceTarget.world))
                                }
                                .disabled(studio.midiHelperRunning)
                                .onChange(of: keyboardTarget) { target in
                                    if target != nil && !studio.midiHelperRunning { configureKeyboardOutput() }
                                }
                                if keyboardTarget != nil {
                                    Text("Absolute control · CC1/4/7/11/74 · receiver bend range set in Logic. Settings changes require Stop and Start.")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Toggle("Local Trackpad Sound for Incoming MIDI", isOn: $localSound)
                                    .disabled(keyboardTarget != nil)
                                if keyboardTarget == nil {
                                    Stepper("Target Channel \(targetChannel)", value: $targetChannel, in: 1...16)
                                }
                                if keyboardTarget == nil, let target = studio.activeTouchControlChannel {
                                    Button("Use active Touch MIDI channel \(target + 1)") { targetChannel = target + 1 }
                                        .disabled(studio.midiHelperRunning)
                                } else if keyboardTarget == nil && studio.touchRunning {
                                    Text("No standard melodic MIDI target. MPE, drums and haptic-only output require different routing.")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Button("Wah preset · Y → CC4") {
                                    vibratoEnabled = true
                                    vibratoCC = 4
                                    pitchBendEnabled = false
                                    expressionEnabled = false
                                    if let target = studio.activeTouchControlChannel { targetChannel = target + 1 }
                                }.disabled(studio.midiHelperRunning)
                                Text("Use MIDI Learn in your DAW to assign CC4 to wah. For fretted pitch bend, turn off other bend controls on that channel. The preset keeps your fret, fretless and MPE routing.")
                                    .font(.caption).foregroundStyle(.secondary)
                                    .fixedSize(horizontal: false, vertical: true)
                                Text("Active settings: Y CC \(vibratoCC) · Expression CC \(expressionCC) · " + (keyboardTarget != nil ? "active keyboard channel" : (configureReceiverBendRange == true && pitchBendEnabled ? "receiver bend range ±\(pitchBendRange)" : "receiver bend range unchanged")))
                                    .font(.caption).foregroundStyle(.secondary)
                                if configureReceiverBendRange == true && pitchBendEnabled {
                                    Text("RPN is enabled and changes the receiving MIDI channel's bend sensitivity.")
                                        .font(.caption).foregroundStyle(.orange)
                                }
                                if assignments.hasEffects && (vibratoEnabled && [7,11].contains(vibratoCC) || expressionEnabled && [7,11].contains(expressionCC)) {
                                    Text("Gain control affects all notes on the selected DAW channel. Use sustain-only to preserve keyboard dynamics.")
                                        .font(.caption).foregroundStyle(.orange)
                                }
                                DisclosureGroup("Advanced MIDI routing",isExpanded:routingExpanded) {
                                    VStack(alignment:.leading,spacing:8) {
                                Toggle("Configure DAW bend range (RPN · advanced)",isOn:Binding(get:{configureReceiverBendRange ?? false},set:{configureReceiverBendRange = $0}))
                                    .disabled(!pitchBendEnabled || keyboardTarget != nil)
                                if configureReceiverBendRange == true && pitchBendEnabled {
                                Picker("Pitch Bend Range", selection: $pitchBendRange) {
                                    Text("±2 semitones").tag(2)
                                    Text("±5 semitones").tag(5)
                                    Text("±12 semitones").tag(12)
                                    Text("±24 semitones").tag(24)
                                }
                                    Text("RPN changes the receiving MIDI channel's bend sensitivity, including the physical keyboard. Configure only if intended.")
                                        .font(.caption).foregroundStyle(.orange)
                                } else {
                                    Text("Pitch bend uses the receiving DAW's existing range. No RPN is sent by the Helper.")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Picker("Y / Vertical CC", selection: $vibratoCC) {
                                    if !HelperCCPolicy.permits(vibratoCC) || (keyboardTarget != nil && !WorldLogicControlPolicy.permitsCC(vibratoCC)) {
                                        Text("CC \(vibratoCC) · Reserved").tag(vibratoCC)
                                    }
                                    ForEach(keyboardTarget != nil ? WorldLogicControlPolicy.controlChanges : HelperCCPolicy.choices,id:\.self) { cc in Text("CC \(cc)").tag(cc) }
                                }
                                Picker("Expression CC", selection: $expressionCC) {
                                    if !HelperCCPolicy.permits(expressionCC) || (keyboardTarget != nil && !WorldLogicControlPolicy.permitsCC(expressionCC)) {
                                        Text("CC \(expressionCC) · Reserved").tag(expressionCC)
                                    }
                                    ForEach(keyboardTarget != nil ? WorldLogicControlPolicy.controlChanges : HelperCCPolicy.choices,id:\.self) { cc in Text("CC \(cc)").tag(cc) }
                                }
                                    }.padding(.top,4)
                                }
                                if !HelperCCPolicy.permits(vibrato:vibratoEnabled,expression:expressionEnabled,
                                                           vibratoCC:vibratoCC,expressionCC:expressionCC) {
                                    Text("Choose distinct expressive CCs. Reserved controls cannot be sent from the Helper.")
                                        .font(.caption).foregroundStyle(.orange)
                                }
                            }
                            .padding(6)
                        }
                        .disabled(keyboardConfigurationFrozen)

                        if sustainEnabled {
                            Toggle("Also use pedal surfaces for expressive controls (advanced)",isOn:Binding(get:{sharePedalSurface ?? false},set:{sharePedalSurface = $0}))
                                .disabled(!assignments.hasEffects || keyboardConfigurationFrozen)
                            Text(keyboardTarget != nil ? "Pedal surfaces send only CC64 by default. Gain holds its value on Helper lift; use the keyboard gain control or Stop the keyboard to reset." : "Pedal surfaces send only CC64 by default. Explicit gain controls (CC7/11) hold their last value on lift, disable and Stop; reset levels in the DAW if needed.")
                                .font(.caption).foregroundStyle(.secondary)
                            SustainSettingsPanel(
                                surfaceSelection: surfaceSelection,
                                playing: studio.midiHelperRunning,
                                active: studio.midiHelperSustainActive,
                                trackpadEnabled: $trackpadSustainEnabled,
                                trackpadGesture: $trackpadSustainGesture,
                                trackpadThreshold: $trackpadSustainThreshold,
                                trackpadSensor: $trackpadSustainSensor,
                                magicMouseEnabled: $magicMouseSustainEnabled,
                                magicMouseGesture: $magicMouseSustainGesture,
                                magicMouseTapThreshold: $magicMouseTapThreshold,
                                contactDisplay: studio.helperDisplay,
                                mouseContactSize: { $0.surface == .magicMouse ? $0.pressure : nil }
                            )
                            .disabled(keyboardConfigurationFrozen)
                        }

                        if keyboardTarget == nil {
                        GroupBox("Keyboard accompaniment · output audit") {
                            VStack(alignment:.leading,spacing:6) {
                                Text("Test the shared legacy MIDI output. Stop other local instruments, start audit, play the keyboard and pedal, then stop Helper and finish audit. No incoming keyboard note data is recorded.")
                                    .font(.caption).foregroundStyle(.secondary)
                                Button(studio.keyboardAuditRunning ? "Finish output audit" : "Start output audit") {
                                    if studio.keyboardAuditRunning { studio.finishKeyboardAudit() }
                                    else { studio.startKeyboardAudit() }
                                }
                                if let audit = studio.keyboardAuditResult {
                                    Text("Attempts: \(audit.attempts) · CC64: \(audit.pedal) · Notes: \(audit.notes)")
                                    Text("CC7: \(audit.volume) · CC11: \(audit.expression) · Bend: \(audit.pitch) · Pressure: \(audit.pressure)")
                                    Text("Other: \(audit.other) · Failed: \(audit.failed) · Channels: \(audit.channels.map(String.init).joined(separator:", "))")
                                    Text(audit.saturated ? "Counter limit reached · partial report" : audit.onlyPedal ? "CC64 only · host submissions accepted" : audit.attempts == 0 ? "No MIDI submissions" : "Non-pedal traffic or delivery failure")
                                        .foregroundStyle(.secondary)
                                }
                                Text("Host output only; verify physical keyboard velocity and receiver volume in the DAW MIDI monitor. Other legacy producers share this port.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }.padding(6)
                        }
                        } else {
                            Text("Use the DAW MIDI monitor on the selected keyboard port. The World Scripter receiver also provides a routing trace.")
                                .font(.caption).foregroundStyle(.secondary)
                        }

                        RelativeUIFragment(
                            pitchBendEnabled: pitchBendEnabled,
                            vibratoEnabled: vibratoEnabled,
                            expressionEnabled: expressionEnabled,
                            vibratoCC: vibratoCC,
                            expressionCC: expressionCC,
                            sendToDAW: sendToDAW,
                            surfaceSelection: surfaceSelection,
                            targetChannel: targetChannel,
                            trackpadSustainEnabled: sustainEnabled && trackpadSustainEnabled,
                            magicMouseSustainEnabled: sustainEnabled && magicMouseSustainEnabled,
                            sharePedalSurface: sharePedalSurface ?? false,
                            configureReceiverBendRange: configureReceiverBendRange ?? false
                        )

                        GroupBox("Gesture Mapping") {
                            VStack(alignment: .leading, spacing: 10) {
                                if pitchBendEnabled {
                                    Label("X / Horizontal → Pitch Bend", systemImage: "arrow.left.and.right")
                                }
                                if vibratoEnabled {
                                    Label("Y / Vertical → CC \(vibratoCC)" + (vibratoCC == 4 ? " · Wah" : ""), systemImage: "arrow.up.and.down")
                                }
                                if expressionEnabled {
                                    Label("Contact Size → CC \(expressionCC) Expression", systemImage: "circle.dotted")
                                }
                                if sustainEnabled {
                                    Label("Gesture / Contact / Click → CC64 Sustain", systemImage: "hand.tap")
                                }
                                Text("Multiple fingers combine: mean X bend, highest Y vibrato, strongest contact expression. Sustain is configured independently for each surface.")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            .padding(6)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                Text("Preview never sends MIDI. Start the Helper before playing. Esc is the emergency stop while Studio has keyboard access; a global Esc requires macOS Accessibility permission.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(28)
        }
        .task {
            if !studio.uiInspection { studio.startMIDIHelperPreview(surfaceSelection: surfaceSelection) }
        }
        .onChange(of:interfaceDensity) { _ in routingDetails = nil }
        .onDisappear {
            studio.stopMIDIHelperPreview()
        }
        .onChange(of: surfaceSelection) { _ in
            if studio.midiHelperRunning { syncIfRunning() }
            else { studio.updateMIDIHelperSurface(surfaceSelection) }
        }
        .onChange(of: sendToDAW) { _ in syncIfRunning() }
        .onChange(of: localSound) { _ in syncIfRunning() }
        .onChange(of: targetChannel) { _ in syncIfRunning() }
        .onChange(of: pitchBendRange) { _ in syncIfRunning() }
        .onChange(of: vibratoCC) { _ in syncIfRunning() }
        .onChange(of: expressionCC) { _ in syncIfRunning() }
        .onChange(of: vibratoEnabled) { _ in syncIfRunning() }
        .onChange(of: pitchBendEnabled) { _ in syncIfRunning() }
        .onChange(of: expressionEnabled) { _ in syncIfRunning() }
        .onChange(of: sustainEnabled) { _ in syncIfRunning() }
        .onChange(of: trackpadSustainEnabled) { _ in syncIfRunning() }
        .onChange(of: trackpadSustainThreshold) { _ in syncIfRunning() }
        .onChange(of: trackpadSustainSensor) { _ in syncIfRunning() }
        .onChange(of: trackpadSustainGesture) { _ in syncIfRunning() }
        .onChange(of: magicMouseSustainEnabled) { _ in syncIfRunning() }
        .onChange(of: magicMouseSustainGesture) { _ in syncIfRunning() }
        .onChange(of: magicMouseTapThreshold) { _ in syncIfRunning() }
        .onChange(of: sharePedalSurface) { _ in syncIfRunning() }
        .onChange(of: configureReceiverBendRange) { _ in syncIfRunning() }
    }

    private func configureKeyboardOutput() {
        sendToDAW = true
        localSound = false
        configureReceiverBendRange = false
    }

    private func startHelper() {
        studio.startMIDIHelper(
            assignments: assignments,
            surfaceSelection: surfaceSelection,
            sendToDAW: sendToDAW,
            localSound: localSound,
            targetChannel: targetChannel - 1,
            pitchBendRange: pitchBendRange,
            vibratoCC: vibratoCC,
            expressionCC: expressionCC,
            trackpadSustainEnabled: sustainEnabled && trackpadSustainEnabled,
            trackpadSustainThreshold: trackpadSustainThreshold,
            magicMouseSustainEnabled: sustainEnabled && magicMouseSustainEnabled,
            magicMouseSustainGesture: magicMouseSustainGesture,
            trackpadSustainGesture: trackpadSustainGesture,
            trackpadSustainSensor: trackpadSustainSensor,
            magicMouseTapThreshold: magicMouseTapThreshold ?? 0,
            sharePedalSurface:sharePedalSurface ?? false,
            configureReceiverBendRange:configureReceiverBendRange ?? false,
            keyboardTarget: keyboardTarget
        )
    }

    private func syncIfRunning() {
        if studio.midiHelperRunning { startHelper() }
    }

}

private struct RelativeUIFragment: View {
    @EnvironmentObject private var studio: StudioController
    @State private var relativeDraft = NativeHelperRelativeManualSettings()
    @State private var relativeArmRefused = false
    let pitchBendEnabled: Bool
    let vibratoEnabled: Bool
    let expressionEnabled: Bool
    let vibratoCC: Int
    let expressionCC: Int
    let sendToDAW: Bool
    let surfaceSelection: TouchSurfaceSelection
    let targetChannel: Int
    let trackpadSustainEnabled: Bool
    let magicMouseSustainEnabled: Bool
    let sharePedalSurface: Bool
    let configureReceiverBendRange: Bool

    private var preflightFailure: NativeHelperRelativeStartRequest.Failure? {
        let source: NativeHelperRelativeClutch.Surface?
        let usesSustain: Bool
        switch surfaceSelection {
        case .trackpad: source = .trackpad; usesSustain = trackpadSustainEnabled
        case .magicMouse: source = .magicMouse; usesSustain = magicMouseSustainEnabled
        case .both: source = nil; usesSustain = false
        }
        var axes: Set<NativeHelperRelativeClutch.Axis> = []
        if pitchBendEnabled { axes.insert(.x) }
        if vibratoEnabled { axes.insert(.y) }
        if expressionEnabled { axes.insert(.contactSize) }
        let result = NativeHelperRelativeStartRequest.resolve(selectedSurface: source,
            orientation: studio.magicMouseOrientation, sendToDAW: sendToDAW, enabled: axes,
            selectedSurfaceUsesSustain: usesSustain, sharePedalSurface: sharePedalSurface,
            configureReceiverBendRange: configureReceiverBendRange, oneBasedChannel: targetChannel,
            vibratoCC: vibratoCC, expressionCC: expressionCC, settings: relativeDraft)
        if case .failure(let failure) = result { return failure }
        return nil
    }

    private func preflightMessage(_ failure: NativeHelperRelativeStartRequest.Failure) -> String {
        switch failure {
        case .singleSurfaceRequired: return "Choose one surface, not Both."
        case .midiOutputRequired: return "Enable MIDI Out."
        case .expressiveAxisRequired: return "Enable at least one expressive axis."
        case .pedalSharingRequired: return "Disable sustain on the selected surface or explicitly enable pedal sharing."
        case .automaticBendRangeUnsupported: return "Disable automatic receiver bend range (RPN) for Relative pitch bend."
        case .channelOutOfRange: return "Choose a MIDI channel from 1 to 16."
        case .invalidManualSettings: return "Reset or correct the manual reference, sensitivity and smoothing settings."
        case .invalidExpressiveTargets: return "Choose valid, distinct expressive MIDI targets."
        }
    }

    var body: some View { relativeManualPanel }

    private var relativeManualPanel: some View {
        GroupBox("Relative control · experimental") {
            VStack(alignment: .leading, spacing: 10) {
                Text(studio.relativeHelperStatus)
                    .font(.headline)
                Text("Configure one surface and start MIDI Helper first. Lift all fingers before enabling Relative. The first new touch anchors silently; movement is measured from that touch. Stop, then start Helper explicitly to return to Absolute.")
                    .font(.caption).foregroundStyle(.secondary)
                DisclosureGroup("Manual reference and sensitivity (next arm)") {
                    VStack(alignment: .leading, spacing: 12) {
                        relativeLaneEditor("X / Pitch Bend", settings: $relativeDraft.x, upper: 16383)
                            .disabled(!pitchBendEnabled)
                        relativeLaneEditor("Y / CC \(vibratoCC)", settings: $relativeDraft.y, upper: 127)
                            .disabled(!vibratoEnabled)
                        relativeLaneEditor("Contact size / CC \(expressionCC)", settings: $relativeDraft.contactSize, upper: 127)
                            .disabled(!expressionEnabled)
                        Stepper("Smoothing: \(relativeDraft.smoothingMS) ms", value: $relativeDraft.smoothingMS, in: 0...250, step: 5)
                        Button("Reset manual draft") { relativeDraft = NativeHelperRelativeManualSettings() }
                        Text("Manual values are not DAW feedback. Edits are local to this view and apply only to the next explicit arm.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    .disabled(studio.relativeHelperArmed)
                    .padding(.top, 6)
                }
                if studio.helperTargetsKeyboard {
                    Text("The attached keyboard uses Absolute control.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if let failure = preflightFailure {
                    Text(preflightMessage(failure))
                        .font(.caption).foregroundStyle(.orange)
                }
                if relativeArmRefused && !studio.relativeHelperArmed {
                    Text("Last Relative enable attempt was refused. Check the running Helper, device connection and MIDI cleanup status.")
                        .font(.caption).foregroundStyle(.orange)
                }
                HStack {
                    Button("Enable Relative") {
                        relativeArmRefused = !studio.enableRelativeMIDIHelper(settings: relativeDraft)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!studio.midiHelperRunning || studio.helperTargetsKeyboard || studio.relativeHelperArmed || preflightFailure != nil)
                    Button(studio.relativeHelperArmed ? "Stop Relative / Helper" : "Stop Helper / retry scoped closure") {
                        relativeArmRefused = false
                        studio.stopMIDIHelper()
                    }
                }
                Text("If MIDI cleanup remains unconfirmed, stop other instruments using the shared MIDI bridge before using Stop MIDI. If disconnected, use Reconnect. If manual recovery is required, reset DAW controllers and relaunch the app.")
                    .font(.caption).foregroundStyle(.secondary)
                Text("Receiver bend range must already be configured. Gain CC7/11 may retain their last value. Other start restrictions are checked by the Controller.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding(6)
        }
    }

    private func relativeLaneEditor(_ name: String, settings: Binding<RelativeControlSettings>, upper: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(name).font(.subheadline.weight(.medium))
            HStack {
                Text("Reference")
                Slider(value: settings.reference, in: 0...1, step: 1.0 / Double(upper))
                    .accessibilityLabel("\(name) manual reference")
                Text("\(Int((settings.wrappedValue.reference * Double(upper)).rounded())) / \(upper)")
                    .monospacedDigit()
            }
            HStack {
                Text("Sensitivity")
                Slider(value: settings.gain, in: 0.25...4, step: 0.25)
                    .accessibilityLabel("\(name) sensitivity")
                Text(settings.wrappedValue.gain, format: .number.precision(.fractionLength(2)))
                    .monospacedDigit()
            }
        }
    }
}

private struct SustainSettingsPanel<Contact>: View {
    let surfaceSelection: TouchSurfaceSelection
    let playing: Bool
    let active: Bool
    @Binding var trackpadEnabled: Bool
    @Binding var trackpadGesture: TrackpadSustainGesture
    @Binding var trackpadThreshold: Double
    @Binding var trackpadSensor: TrackpadSustainSensor
    @Binding var magicMouseEnabled: Bool
    @Binding var magicMouseGesture: MagicMouseSustainGesture
    @Binding var magicMouseTapThreshold: Double?
    let contactDisplay: PerformanceDisplayState<[Contact]>
    let mouseContactSize: (Contact) -> Double?

    var body: some View {
        GroupBox("Sustain Pedal / MIDI CC64") {
            VStack(alignment: .leading, spacing: 12) {
                Toggle("Trackpad Sustain", isOn: $trackpadEnabled)
                    .disabled(!surfaceSelection.accepts(.trackpad))
                if trackpadEnabled {
                    Picker("Trackpad Trigger", selection: $trackpadGesture) {
                        ForEach(TrackpadSustainGesture.allCases) {
                            Text($0.rawValue).tag($0)
                        }
                    }
                    .disabled(!surfaceSelection.accepts(.trackpad))
                    if trackpadGesture == .contactThreshold {
                        Picker("Sensor Source", selection: $trackpadSensor) {
                            ForEach(TrackpadSustainSensor.allCases) {
                                Text($0.rawValue).tag($0)
                            }
                        }
                        HStack {
                            Text("Sensor threshold")
                                .font(.caption)
                            Slider(value: $trackpadThreshold, in: 0.05...1, step: 0.05)
                            Text("\(Int(trackpadThreshold * 100))%")
                                .font(.caption.monospaced())
                                .frame(width: 44)
                        }
                    }
                }
                Text(trackpadSensor == .contactSize
                     ? "Contact Size uses the available touch-size estimate, not calibrated Force Touch pressure."
                     : "Experimental Click Pressure reads macOS mouse-button pressure while physically clicking. A nonzero calibrated Force Touch value is not guaranteed; missing readings never activate sustain.")
                    .font(.caption)
                    .foregroundStyle(.secondary)

                Divider()

                Toggle("Magic Mouse Sustain", isOn: $magicMouseEnabled)
                    .disabled(!surfaceSelection.accepts(.magicMouse))
                if magicMouseEnabled {
                    Picker("Mouse Trigger", selection: $magicMouseGesture) {
                        ForEach(MagicMouseSustainGesture.allCases) {
                            Text($0.rawValue).tag($0)
                        }
                    }
                    .disabled(!surfaceSelection.accepts(.magicMouse))
                    if magicMouseGesture == .tapToggle {
                        HStack {
                            Text("Tap contact threshold").font(.caption)
                            Slider(value: Binding(
                                get: { magicMouseTapThreshold ?? 0 },
                                set: { magicMouseTapThreshold = $0 }
                            ), in: 0...1, step: 0.05)
                            Text("\(Int((magicMouseTapThreshold ?? 0) * 100))%")
                                .font(.caption.monospacedDigit())
                        }
                        .disabled(playing || !surfaceSelection.accepts(.magicMouse))
                        PerformanceDisplayReader(display: contactDisplay) { contacts in
                            if let size = contacts.compactMap(mouseContactSize).max(), size.isFinite, (0...1).contains(size) {
                                ProgressView(value: size) {
                                    Text("Live contact size: \(Int(size * 100))%").font(.caption)
                                }
                            } else {
                                Text("Live contact size: no contact").font(.caption)
                            }
                        }
                        Text("0% accepts any new contact. Higher thresholds require a larger first contact; lifting is required before another toggle. Contact size is not pressure.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }

                HStack {
                    Image(systemName: active ? "checkmark.circle.fill" : "circle.dashed")
                    Text(active ? "CC64 ON · Sustain Active" : "CC64 OFF · Sustain Released")
                        .font(.callout.weight(.semibold))
                    Spacer()
                }
                .foregroundStyle(active ? Color.green : Color.secondary)

                Text("Physical Click requires macOS Accessibility event monitoring. Because macOS does not identify the source of a global click, click sustain activates only when exactly one selected surface has an active touch. Both surfaces combine without premature CC64 release.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(6)
        }
    }
}

private struct PerformanceShortcutRecorder: View {
    @EnvironmentObject private var studio: StudioController
    @Binding var recording: Bool
    @State private var previouslyArmed = false
    @State private var eventMonitor: Any?
    @State private var panicRevisionAtStart: UInt64?

    var body: some View {
        HStack(spacing: 6) {
            Button(recording ? "Press your key or key combination…" :
                "Shortcut: \(studio.captureShortcut.displayName)") {
                if recording { stopRecording() }
                else { beginRecording() }
            }
            .buttonStyle(.bordered)
            if recording { Button("Cancel") { stopRecording() } }
        }
        .onDisappear { stopRecording() }
        .onChange(of: studio.capturePanicRevision) { _ in stopRecording(restoreCapture: false) }
    }

    private func beginRecording() {
        previouslyArmed = studio.captureArmed
        panicRevisionAtStart = studio.capturePanicRevision
        recording = true
        studio.configurePerformanceCapture(armed: false, shortcut: studio.captureShortcut)
        eventMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            guard panicRevisionAtStart == studio.capturePanicRevision else {
                stopRecording(restoreCapture: false)
                return event
            }
            if event.isARepeat { return nil }
            if event.keyCode == 53 {
                stopRecording(restoreCapture: false)
                studio.panicStop()
                return nil
            }
            let flags = event.modifierFlags
            var mask: UInt64 = 0
            var prefix = ""
            if flags.contains(.control) { mask |= CGEventFlags.maskControl.rawValue; prefix += "⌃" }
            if flags.contains(.option) { mask |= CGEventFlags.maskAlternate.rawValue; prefix += "⌥" }
            if flags.contains(.shift) { mask |= CGEventFlags.maskShift.rawValue; prefix += "⇧" }
            if flags.contains(.command) { mask |= CGEventFlags.maskCommand.rawValue; prefix += "⌘" }
            let namedKeys: [UInt16: String] = [
                36:"Return",48:"Tab",49:"Space",51:"Delete",
                123:"←",124:"→",125:"↓",126:"↑",
                122:"F1",120:"F2",99:"F3",118:"F4",
                96:"F5",97:"F6",98:"F7",100:"F8",
                101:"F9",109:"F10",103:"F11",111:"F12"
            ]
            guard PerformanceCaptureShortcut.acceptsKeyCode(Int64(event.keyCode)) else { return nil }
            let candidateName = namedKeys[event.keyCode] ?? event.charactersIgnoringModifiers?.uppercased()
            let name=PerformanceCaptureShortcut.displayLabel(keyCode:Int64(event.keyCode),prefix:prefix,candidate:candidateName)
            let shortcut=PerformanceCaptureShortcut(keyCode:Int64(event.keyCode),modifiers:mask,displayName:name)
            // Do not terminate recording or forget the previous armed
            // state if a key cannot be represented by a valid shortcut.
            guard shortcut.isValid else { return nil }
            studio.configurePerformanceCapture(armed:previouslyArmed,shortcut:shortcut)
            stopRecording(restoreCapture: false)
            return nil
        }
    }

    private func stopRecording(restoreCapture: Bool = true) {
        guard recording else { return }
        if let eventMonitor {
            NSEvent.removeMonitor(eventMonitor)
            self.eventMonitor = nil
        }
        recording = false
        // Ordinary cancellation retains an armed shortcut. A Panic Stop
        // revokes that intent even if it arrives before the view updates.
        if restoreCapture && previouslyArmed && panicRevisionAtStart == studio.capturePanicRevision {
            studio.configurePerformanceCapture(armed: true, shortcut: studio.captureShortcut)
        }
        previouslyArmed = false
        panicRevisionAtStart = nil
    }
}

enum MIDIRouteDirection: String, CaseIterable {
    case receive = "MIDI to trackpad"
    case send = "Mac to DAW"
}

private struct MIDIModeView: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"
    @Binding var direction: MIDIRouteDirection
    let open: (StudioMode) -> Void
    @State private var importing = false

    private let midiType = UTType(filenameExtension: "mid") ?? .data
    private let hapticPort = "NoSpeaker Haptic MIDI In"
    private let touchPort = "NoSpeaker Touch MIDI Out"

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                PageHeader(title: text("MIDI routing"), subtitle: text("Choose where the notes should go."))
                Picker(text("Signal direction"), selection: $direction) {
                    ForEach(MIDIRouteDirection.allCases, id: \.self) { Text(text($0.rawValue)).tag($0) }
                }
                .pickerStyle(.segmented)
                bridge
                if direction == .receive { receiveControls } else { sendControls }
                GroupBox(text("MIDI file")) {
                    HStack {
                        Text(studio.currentFileName).lineLimit(1).truncationMode(.middle)
                        Spacer()
                        Button(text("Open MIDI file…")) { importing = true }
                    }.padding(6)
                }
            }
            .padding(24)
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [midiType]) { result in
            if case .success(let url) = result { studio.playMIDIFile(url) }
        }
    }

    private var bridge: some View {
        let dependencies = (studio.midiRunning || studio.stoppedBridgeAction == .retryStop)
            ? studio.midiBridgeStopDependencies : []
        return GroupBox {
            VStack(alignment: .leading, spacing: 8) {
                if let recovery = studio.stoppedBridgeAction {
                    switch recovery {
                    case .retryStop:
                        Label(text("Bridge stopped · MIDI releases pending"), systemImage: "exclamationmark.triangle")
                        Button(text("Retry MIDI Bridge Stop")) { studio.retryStoppedBridgeCleanup() }
                            .disabled(!studio.canRetryStoppedBridgeCleanup)
                    case .reconnect:
                        Text(text("MIDI releases are pending. Keep the receiver available and use Reconnect to retry cleanup."))
                    case .manualReset:
                        Text(text("Reset the receiving DAW’s controllers, then quit and reopen Tihulu Instrument."))
                    }
                } else {
                    HStack(spacing: 12) {
                        Button(text(studio.midiRunning ? "Stop MIDI bridge" : direction == .receive ? "Enable MIDI to trackpad" : "Enable touch MIDI output")) {
                            if studio.midiRunning {
                                studio.stopMIDI()
                            } else {
                                studio.startMIDI()
                                if direction == .receive && studio.midiRunning { studio.setBridgeInputHaptics(true) }
                            }
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(!dependencies.isEmpty || (!studio.midiRunning && studio.liveRoutes.ownsHaptics))
                        Label(text(studio.midiRunning ? "Bridge active" : "Bridge off"),
                              systemImage: studio.midiRunning ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(studio.midiRunning ? Color.green : Color.secondary)
                    }
                    if !studio.midiRunning && studio.liveRoutes.ownsHaptics {
                        Text(text("A Live Routes input is using the trackpad. Stop that input to start the MIDI bridge."))
                        Button(text("Open Live Routes")) { open(.liveRoutes) }
                    }
                }
                if !dependencies.isEmpty {
                    Text(text("Stop these sessions before stopping the bridge") + " · " + dependencies.map(text).joined(separator: ", "))
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(6)
        } label: {
            Label(text("Touch MIDI bridge"), systemImage: "cable.connector")
        }
    }

    private var receiveControls: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 12) {
                port(hapticPort)
                Text(text("In your DAW or MIDI router, choose this destination as the output of a MIDI track. Play a held note with a finger resting lightly on the Force Touch trackpad."))
                Text(text("Only see channels 1–16? Look for the track’s MIDI port or destination setting. The channel picker sets the channel within that port."))
                    .font(.callout).foregroundStyle(.secondary)
                Toggle(text("Play incoming notes on the trackpad"), isOn: Binding(
                    get: { studio.bridgeInputHaptics }, set: { studio.setBridgeInputHaptics($0) }
                )).disabled(!studio.midiRunning)
                if studio.helperInputHaptics {
                    Text(text("MIDI Helper also has local haptics enabled.")).font(.caption)
                }
                IncomingMIDIMonitorView(compact: true)
                Divider()
                DisclosureGroup(text("Hand Studio or Gamepad Studio as the source")) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(text("Enable MIDI output in the studio. In your DAW or MIDI router, select its named output as the source and send the notes to the destination above."))
                        port(PerformanceStudio.camera.midiName)
                        port(PerformanceStudio.gamepad.midiName)
                        Text(text("To keep playing after switching pages, enable Keep playing in background in that studio."))
                    }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 4)
                }
                DisclosureGroup(text("Keyboard input and expression")) {
                    Text(text("Connect a MIDI keyboard before starting the bridge. It also listens to available external MIDI sources. Held notes end on note-off. CC64 sustains, CC1 adds vibrato, and pitch bend follows RPN 0,0. CC7, CC11 and channel pressure control dynamics."))
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 4)
                }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
        } label: {
            Label(text("Trackpad destination"), systemImage: "hand.tap")
        }
    }

    private var sendControls: some View {
        VStack(alignment: .leading, spacing: 16) {
            GroupBox {
                VStack(alignment: .leading, spacing: 10) {
                    port(touchPort)
                    Text(text("Select this MIDI input on a software-instrument track. In Touch Instrument, choose MIDI Instrument or Both for the surface you play, then start it."))
                    Button(text("Choose touch instrument output")) { open(.touch) }
                    DisclosureGroup(text("Drums, expression and Logic add-ons")) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(text("Choose a kit on the receiving instrument for GM percussion on channel 10. Match its note assignments to the pads. Melodic and MPE modes use the output selected for each surface."))
                            Text(text("Send the track to its instrument output. Routing the same notes back to the haptic input can cause feedback."))
                            Link(text("Chimera vocals setup"), destination: URL(string: "https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/84e454ce565ca42ef1e4bf433885d8eef0a7c726/studio/docs/UNIVERSAL_INSTRUMENT_MASTER_PLAN.md#19-vocal-instruments--chimera-and-openutau")!)
                            Link(text("Acid Bass / DW-303 setup"), destination: URL(string: "https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/a8b120231e8d233ed3f444d4a48c0dd1737693d9/studio/docs/GUIDED_HARDWARE_SESSION.md#dw-303-receiver-rehearsal")!)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 4)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
            } label: {
                Label(text("Trackpad and Magic Mouse output"), systemImage: "hand.point.up.left")
            }

            GroupBox(text("Studio instrument outputs")) {
                VStack(alignment: .leading, spacing: 10) {
                    Text(text("Enable MIDI inside the studio you play. Select its output as your DAW track’s input. These ports work independently of the touch MIDI bridge."))
                    studioPort(.camera, page: .cameraStudio)
                    studioPort(.gamepad, page: .xboxStudio)
                }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
            }
        }
    }

    private func studioPort(_ instrument: PerformanceStudio, page: StudioMode) -> some View {
        HStack {
            port(instrument.midiName)
            Spacer(minLength: 8)
            Button(text(instrument == .camera ? "Open Hand Studio" : "Open Gamepad Studio")) { open(page) }
        }
    }

    private func port(_ name: String) -> some View {
        Text(verbatim: name).font(.system(.body, design: .monospaced).weight(.semibold)).textSelection(.enabled)
    }

    private func text(_ key: String) -> String { macStudioText(key, language: language) }
}

private struct AudioFileModeView: View {
    @EnvironmentObject private var studio: StudioController
    @State private var importing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            PageHeader(title: "Audio File", subtitle: "Drop a song or recording and reinterpret it as haptic sound.")
            Picker("Conversion Profile", selection: $studio.activeProfile) { ForEach(AudioHapticProfile.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
            DropFileView(title: "Drop audio or MIDI here", subtitle: "WAV · AIFF · MP3 · M4A · MIDI") { studio.handleDroppedFile($0) }
            HStack { Text(studio.currentFileName).foregroundStyle(.secondary); Spacer(); Button("Open Audio or MIDI File…") { importing = true }; Button("Stop") { studio.stopRenderedPlayback() } }
            Spacer()
        }.padding(28)
        .fileImporter(isPresented: $importing, allowedContentTypes: [.audio]) { result in if case .success(let url) = result { studio.handleDroppedFile(url) } }
    }
}

private struct SpeakerModeView: View {
    @EnvironmentObject private var studio: StudioController
    @State private var importing = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                PageHeader(title: "Trackpad Speaker", subtitle: "Experimental speech-aware live audio. The Force Touch motor is not a conventional speaker.")
                Picker("Live profile", selection: $studio.speakerProfile) {
                    Text("Speech Clarity").tag(AudioHapticProfile.voice)
                    Text("Melody").tag(AudioHapticProfile.melody)
                    Text("Rhythm").tag(AudioHapticProfile.rhythm)
                    Text("Full Mix").tag(AudioHapticProfile.fullMix)
                }.pickerStyle(.segmented).disabled(studio.speakerBusy)
                GroupBox("Live audio processing") {
                    VStack(alignment: .leading, spacing: 10) {
                        if studio.speakerProfile == .voice {
                            Toggle("Speech formants (off = legacy spectral comparison)", isOn: $studio.speakerOptimized)
                        }
                        Toggle("Automatic gain control", isOn: $studio.speakerAutomaticGain)
                        Toggle("Silence / low-level noise gate", isOn: $studio.speakerNoiseGate)
                        HStack {
                            Text("Playback buffer")
                            Slider(value: $studio.speakerBufferMS, in: 50...350, step: 25)
                            Text("\(Int(studio.speakerBufferMS)) ms").monospacedDigit().frame(width: 70)
                        }
                        Text("Changes apply on the next Start. Lower buffer reduces latency; higher buffer tolerates more capture jitter.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.padding(6).disabled(studio.speakerBusy)
                }
                GroupBox("Play a file as haptic audio") {
                    HStack { Text(studio.currentFileName); Spacer(); Button("Choose Audio…") { importing = true } }.padding(6)
                        .disabled(studio.speakerBusy)
                }
                GroupBox("Live system audio") {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Capture macOS system audio with ScreenCaptureKit and convert it to haptic output in real time.")
                        Text("macOS will request Screen Recording permission. This mode does not install a virtual audio driver and does not appear as a selectable physical output device in Sound Settings.")
                            .font(.callout).foregroundStyle(.secondary)
                        HStack {
                            Button(studio.systemAudioStopping ? "Stopping…" : (studio.speakerBusy ? "Stop System Audio" : "Start System Audio → Trackpad")) {
                                studio.speakerBusy ? studio.stopSystemAudio() : studio.startSystemAudio()
                            }.buttonStyle(.borderedProminent).disabled(studio.systemAudioStopping)
                            Text(studio.systemAudioStarting ? "Requesting capture…" : (studio.systemAudioRunning ? "Live · buffered" : "Idle"))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }.padding(6)
                }
                Text("The trackpad actuator is not a hi-fi loudspeaker. Studio keeps the original project's normal motor level ceiling and prioritizes safety over loudness.")
                    .font(.callout).foregroundStyle(.secondary)
            }.padding(28)
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.audio]) { result in if case .success(let url) = result { studio.playAudioFile(url) } }
    }
}

private struct TouchBarOutputSettings: View {
    let forLid: Bool
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"

    private func word(_ key: String) -> String { macStudioText(key, language: language) }

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Picker(word(forLid ? "Pedal output" : "Piano and controller output"), selection: Binding(
                get: { studio.touchBarProfile.effectiveOutput },
                set: { output in
                    var profile = studio.touchBarProfile
                    profile.musicalOutput = output
                    studio.setTouchBarProfile(profile)
                }
            )) {
                ForEach(MusicalOutput.allCases) { Text(word($0.rawValue)).tag($0) }
            }.pickerStyle(.segmented).disabled(studio.touchBarOutputArmed)
            if studio.touchBarProfile.effectiveOutput.sendsHaptics {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { hapticTransport }
                    VStack(alignment: .leading, spacing: 6) { hapticTransport }
                }
                if studio.touchBarOutputArmed && studio.masterLevel == 0 {
                    Text(word("Haptic level is zero. Raise it in the transport to feel notes.")).font(.callout)
                }
            } else {
                Text("NoSpeaker Touch MIDI Out · " + word("Channel") + " " + String(studio.touchBarProfile.channel + 1))
                    .font(.callout.monospacedDigit()).textSelection(.enabled)
                if studio.midiRunning {
                    Label(word("MIDI bridge active"), systemImage: "cable.connector").font(.callout)
                } else {
                    Button(word("Enable MIDI output")) { studio.startMIDI() }
                        .disabled(studio.uiInspection || studio.liveRoutes.ownsHaptics)
                    if studio.liveRoutes.ownsHaptics {
                        Text(word("Stop the active Xbox or Pocket inputs in Live Routes to use the MIDI bridge."))
                            .font(.callout)
                    }
                }
            }
            if !forLid {
                Button(word("Release Touch Bar notes and controls")) { studio.releaseTouchBarPerformance() }
                    .buttonStyle(.link)
            }
            DisclosureGroup(word("Output settings")) {
                VStack(alignment: .leading, spacing: 6) {
                    if studio.touchBarProfile.effectiveOutput.sendsHaptics {
                        SharedNoteOutputSetting()
                        Text(word("Trackpad plays notes, bend, expression and sustain. Both also sends MIDI through TIHULU Touch Bar."))
                    } else {
                        Text(word(studio.bridgeInputHaptics || studio.helperInputHaptics ? "Incoming MIDI also drives the trackpad." : "Incoming MIDI haptics are off."))
                    }
                    if !forLid {
                        Text(word("Chord pads use the output selected in the chord bank."))
                    }
                }.font(.caption).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 5)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.accentColor.opacity(0.045), in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color.secondary.opacity(0.22)))
    }

    @ViewBuilder private var hapticTransport: some View {
        Button(word(studio.touchBarOutputArmed ? "Disarm Touch Bar output" : "Arm Touch Bar output")) {
            if studio.touchBarOutputArmed { studio.disarmTouchBarOutput() }
            else { studio.armTouchBarOutput() }
        }.buttonStyle(.borderedProminent).disabled(studio.uiInspection)
        Text(word(studio.touchBarOutputStatus)).font(.callout)
    }
}

private struct TouchBarKeyboardTarget: View {
    @EnvironmentObject private var studio: StudioController
    @ObservedObject private var keyboard = NativeKeyboardScaleHost.shared

    var body: some View {
        GroupBox("Keyboard controls") {
            VStack(alignment: .leading, spacing: 8) {
                if let route = keyboard.performanceRoute {
                    Text(route.dawInputDescription).font(.subheadline).textSelection(.enabled)
                    if studio.touchBarKeyboardSession != route.session {
                        Button(route.target == .world ? "Use active World keyboard" : "Use active Standard keyboard") {
                            studio.attachTouchBarToKeyboard(session: route.session)
                        }
                        .disabled(studio.touchBarKeyboardBlocker != nil || studio.uiInspection)
                        if let blocker = studio.touchBarKeyboardBlocker {
                            Text(blocker).font(.caption)
                        }
                    }
                } else {
                    Text(studio.touchBarKeyboardSession == nil
                         ? "To play a USB keyboard with these strips, start Standard, World Logic or Native MPE + Helpers in Play Setup."
                         : "Keyboard stopped. Start a keyboard and select it again to play these strips.")
                        .font(.callout)
                }
                if studio.touchBarKeyboardSession != nil {
                    Text("Play notes on the keyboard. Use the five strips for bend, vibrato, expression, filter and wah. The sustain strip shares the pedal with the keyboard.")
                        .font(.caption)
                    ViewThatFits(in: .horizontal) {
                        HStack { actions }
                        VStack(alignment: .leading) { actions }
                    }
                }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
        }
    }

    @ViewBuilder private var actions: some View {
        Button("Release Touch Bar controls") { studio.releaseTouchBarPerformance() }
        Button("Disconnect keyboard") { _ = studio.disconnectTouchBarKeyboard() }
    }
}

private struct TouchBarModeView: View {
    enum Presentation: Equatable { case combined, bar, lid }

    let presentation: Presentation

    init(presentation: Presentation) {
        self.presentation = presentation
    }

    @AppStorage("macStudioLanguage") private var studioLanguage = "en"
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    private enum Inspector: String, CaseIterable {
        case play = "On-screen instrument"
        case hardware = "Physical Touch Bar"
        case layout = "Edit layout"
    }

    @State private var inspector = Inspector.play
    private func word(_ key: String) -> String { macStudioText(key, language: studioLanguage) }
    @State private var hingeExpanded: Bool?
    @AppStorage("screenPracticeMode.v1") private var pianoScaleMode: PracticeKeyMode = .free
    @AppStorage("screenPracticeOverrides.v1") private var pianoOverrides = ""

    private var pianoPractice: PracticeKeyPolicy? {
        PracticeKeyPolicy(intervals: studio.chordBank.customScale?.intervals ?? studio.chordBank.scale.intervals,
                          root: studio.chordBank.root, mode: pianoScaleMode, overrideToken: pianoOverrides)
    }

    private func setProfile(_ update: (inout TouchBarProfile) -> Void) {
        var profile = studio.touchBarProfile
        update(&profile)
        studio.setTouchBarProfile(profile)
    }

    private var showsHinge: Binding<Bool> {
        Binding(get: { hingeExpanded ?? interfaceDensity.expandsAdvancedByDefault }, set: { hingeExpanded = $0 })
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if presentation == .lid {
                    PageHeader(title: macStudioText("Lid Pedal", language: studioLanguage),
                               subtitle: macStudioText("Calibrate the lid sensor or play its MIDI mapping with the simulator.", language: studioLanguage))
                    if studio.touchBarKeyboardSession == nil {
                        TouchBarOutputSettings(forLid: true)
                        if studio.touchBarProfile.effectiveOutput.sendsMIDI {
                            midiChannelPicker
                                .disabled(studio.liveHingeEnabled || studio.tiltSimulator.armed || studio.touchBarOutputArmed)
                        }
                        tiltControls
                    } else {
                        TouchBarKeyboardTarget()
                        Text("Disconnect the Touch Bar keyboard above to use the independent lid pedal.")
                            .foregroundStyle(.secondary)
                    }
                } else {
                    touchBarEditor
                }
            }.padding(28)
        }
        .onChange(of: interfaceDensity) { _ in
            hingeExpanded = nil
        }
        .onChange(of: presentation) { next in
            if next == .bar { studio.stopTiltSimulator() }
        }
        .onDisappear { studio.stopTiltSimulator() }
    }

    @ViewBuilder private var touchBarEditor: some View {
        Text(word(presentation == .combined ? "Touch Bar & Tilt" : "Touch Bar")).font(.largeTitle.bold())
        Picker(word("Touch Bar workspace"), selection: $inspector) {
            ForEach(Inspector.allCases, id: \.self) { Text(word($0.rawValue)).tag($0) }
        }.pickerStyle(.segmented)
            .background(StudioLayoutMarker("touchbar-workspace-tabs"))
        if studio.touchBarKeyboardSession != nil {
            TouchBarKeyboardTarget()
        } else if inspector != .layout {
            TouchBarOutputSettings(forLid: false)
        }
        switch inspector {
        case .play:
            performanceStrip.disabled(!studio.touchBarAcceptsGestures)
            if studio.touchBarKeyboardSession == nil {
                TouchBarSynthPerformancePanel()
                keyboardAttachment
            }
        case .hardware:
            hardwareConnection
            TouchBarLayoutPreview(profile: studio.displayedTouchBarProfile, builderRibbon: studio.builderBarToken != nil)
            if studio.touchBarKeyboardSession == nil { keyboardAttachment }
        case .layout:
            TouchBarLayoutPreview(profile: studio.displayedTouchBarProfile, builderRibbon: studio.builderBarToken != nil)
            if studio.touchBarKeyboardSession == nil { setupDetails }
            else {
                Text(word("Disconnect the attached keyboard to edit the saved Touch Bar layout."))
                    .font(.callout).foregroundStyle(.secondary)
            }
        }
        if presentation == .combined && studio.touchBarKeyboardSession == nil {
            DisclosureGroup(word("Hinge pedal and simulator"), isExpanded: showsHinge) {
                tiltControls.padding(.top, 8)
            }
        }
        if (presentation == .bar || !showsHinge.wrappedValue) && (studio.liveHingeEnabled || studio.tiltSimulator.armed) {
            Button("Stop hinge pedal and return to neutral") { studio.returnTiltToNeutral() }
        }
    }

    private var keyboardAttachment: some View {
        DisclosureGroup(word("Use the Touch Bar with a MIDI keyboard")) {
            TouchBarKeyboardTarget().padding(.top, 5)
        }
    }

    private var hardwareConnection: some View {
        GroupBox(word("MacBook Touch Bar")) {
            VStack(alignment: .leading, spacing: 9) {
                Text(word("Bring the Studio window to the front. Select App Controls in macOS Keyboard settings to show the physical strip."))
                Button(word(studio.groupGamepadsRunning && studio.builderBarToken != nil
                            ? "Stop group and reconnect physical bar" : "Show or reconnect physical bar")) {
                    studio.reconnectNativeTouchBar()
                }.buttonStyle(.borderedProminent).disabled(studio.uiInspection)
                Text(word("Reconnecting releases Touch Bar notes and controls. Play a physical control to check incoming events."))
                    .font(.caption).foregroundStyle(.secondary)
                NativeTouchBarCounterReadout(activity: studio.nativeTouchBarActivity)
            }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
        }
    }

    private var setupDetails: some View {
        VStack(alignment: .leading, spacing: 14) {
                GroupBox("Touch Bar layout · Customize simultaneous zones") {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Choose the zones in your preferred order. Native piano segments send bounded taps; on-screen piano pads support press and hold. At least one built-in or custom synth control is required.")
                            .font(.callout).foregroundStyle(.secondary)
                        Text("Layout presets").font(.caption.bold())
                        ViewThatFits(in:.horizontal) {
                            HStack {
                                ForEach(TouchBarLayoutPreset.allCases) { preset in
                                    Button(preset.rawValue) {setProfile{$0.zones=preset.zones}}
                                        .disabled(studio.touchBarProfile.zones==preset.zones)
                                }
                            }
                            Menu("Choose layout preset") {
                                ForEach(TouchBarLayoutPreset.allCases) { preset in
                                    Button(preset.rawValue) {setProfile{$0.zones=preset.zones}}
                                }
                            }
                        }
                        Text("Enabled zones in left-to-right order, followed by available zones. Native macOS customization may override the displayed default order.").font(.caption).foregroundStyle(.secondary)
                        ForEach(studio.touchBarProfile.zones + TouchBarZone.allCases.filter{!studio.touchBarProfile.zones.contains($0)}) { zone in
                            HStack {
                                Toggle(zone.rawValue, isOn: Binding(
                                    get: { studio.touchBarProfile.zones.contains(zone) },
                                    set: { enabled in
                                        setProfile { profile in
                                            if !enabled && profile.zones.count == 1 && profile.zones.contains(zone) && profile.effectiveSynthBank.controls.isEmpty {return}
                                            profile.zones.removeAll { $0 == zone }
                                            if enabled { profile.zones.append(zone) }
                                        }
                                    }
                                ))
                                Spacer()
                                if studio.touchBarProfile.zones.contains(zone) {
                                    Button {setProfile { profile in
                                        guard let index=profile.zones.firstIndex(of:zone),index>0 else{return}
                                        profile.zones.swapAt(index,index-1)
                                    }} label:{Image(systemName:"arrow.left")}
                                    .disabled(studio.touchBarProfile.zones.first==zone)
                                    .accessibilityLabel("Move \(zone.rawValue) left")
                                    .help("Move zone left")
                                    Button {setProfile { profile in
                                        guard let index=profile.zones.firstIndex(of:zone),index<profile.zones.count-1 else{return}
                                        profile.zones.swapAt(index,index+1)
                                    }} label:{Image(systemName:"arrow.right")}
                                    .disabled(studio.touchBarProfile.zones.last==zone)
                                    .accessibilityLabel("Move \(zone.rawValue) right")
                                    .help("Move zone right")
                                }
                            }
                        }
                        HStack {
                            Picker("Sustain behavior", selection: Binding(
                                get: { studio.touchBarProfile.sustainMode },
                                set: { value in setProfile { $0.sustainMode = value } }
                            )) {
                                ForEach(TouchBarSustainMode.allCases) { mode in
                                    Text(mode.rawValue).tag(mode)
                                }
                            }.frame(width: 220)
                            midiChannelPicker
                            Stepper("Base Note \(studio.touchBarProfile.baseNote)",
                                    value: Binding(
                                        get: { studio.touchBarProfile.baseNote },
                                        set: { value in setProfile { $0.baseNote = value } }
                                    ), in: 0...115)
                            Spacer()
                        }
                        if studio.touchBarProfile.zones.contains(.keys) {
                            Stepper("Visible piano keys \(studio.touchBarProfile.effectiveKeyCount)",
                                value:Binding(get:{studio.touchBarProfile.effectiveKeyCount},
                                              set:{value in setProfile{$0.visibleKeyCount=value}}),in:2...13)
                            Text("Fewer keys leave more space for helpers. Physical Touch Bar space depends on the Mac and enabled zones.").font(.caption).foregroundStyle(.secondary)
                        }
                        if studio.touchBarProfile.zones.contains(.fretless) {
                            fretlessLengthControl
                        }
                        Stepper("Piano note velocity \(studio.touchBarProfile.noteVelocity)",
                            value:Binding(get:{studio.touchBarProfile.noteVelocity},
                                          set:{value in setProfile{$0.noteVelocity=value}}),in:1...127)
                    }.padding(8)
                }

                GroupBox("Controller behavior on lift") {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(TouchBarProfile.liftConfigurableZones) { zone in
                            Picker(zone.rawValue, selection: Binding(
                                get: { studio.touchBarProfile.liftBehavior(for: zone) },
                                set: { behavior in setProfile { $0.setLiftBehavior(behavior, for: zone) } }
                            )) {
                                ForEach(TouchBarLiftBehavior.allCases) { behavior in
                                    Text(behavior.rawValue).tag(behavior)
                                }
                            }
                        }
                        Text("Applies to the native and on-screen controls. Stop and Panic still reset the controllers.")
                            .font(.caption).foregroundStyle(.secondary)
                        Text("Fretless Glide releases its note on lift. Keep Last Value retains its pitch position, and sustain follows the selected pedal behavior.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.padding(8)
                }

                DisclosureGroup(word("Saved Touch Bar profiles")) {
                    TouchBarSavedProfilesPanel().padding(.top, 5)
                }
                DisclosureGroup(word("Share a surface MIDI channel")) {
                    GroupBox("Shared MIDI target") {
                        VStack(alignment: .leading, spacing: 6) {
                            if let target = studio.activeTouchControlChannel {
                                Button("Use active Touch MIDI channel \(target + 1)") {
                                    setProfile { profile in
                                        profile.channel = target
                                        profile.musicalOutput = .midi
                                    }
                                }.disabled(studio.touchBarOutputArmed)
                            } else {
                                Text("Start a standard melodic Touch MIDI instrument to copy its actual channel.")
                            }
                            Text("Uses the existing shared MIDI source. Route it to the same DAW instrument. Wah CC4 requires MIDI Learn; haptic-only Wah and independent MPE bend mixing are not implemented. Channel is copied, not followed automatically.")
                                .font(.caption).foregroundStyle(.secondary)
                        }.padding(8)
                    }
                }
                TouchBarSynthPanel()
        }
    }

    private var midiChannelPicker: some View {
        Picker("MIDI channel", selection: Binding(
            get: { studio.touchBarProfile.channel },
            set: { value in setProfile { $0.channel = value } }
        )) {
            ForEach(0..<16, id: \.self) { channel in
                Text("Channel \(channel + 1)").tag(channel)
            }
        }.frame(width: 220)
    }

    private var fretlessLengthControl: some View {
        let length = studio.touchBarProfile.effectiveFretlessLengthScale
        let label = "Horizontal glide length " + String(format: "%.2f", length) + "×"
        return VStack(alignment: .leading, spacing: 5) {
            Stepper(label, value: Binding(
                get: { studio.touchBarProfile.effectiveFretlessLengthScale },
                set: { value in setProfile { $0.fretlessLengthScale = value == 1 ? nil : value } }
            ), in: 1...4, step: 0.25)
            Text("Choose 1× to 4× the original travel distance. Longer native strips use more Touch Bar space. Longer on-screen strips scroll horizontally.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder private var performanceStrip: some View {
        if !studio.displayedTouchBarProfile.zones.isEmpty {
                GroupBox(word("On-screen Touch Bar")) {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(studio.displayedTouchBarProfile.zones) { zone in
                            playableZone(zone)
                                .disabled(studio.touchBarKeyboardSession == nil && zone != .chords &&
                                          (studio.groupGamepadsRunning ||
                                           (studio.touchBarProfile.effectiveOutput.sendsHaptics && !studio.touchBarOutputArmed)))
                        }
                        if studio.touchBarKeyboardSession == nil {
                            Text(word("Hold a piano key or drag a controller with the pointer. Sustain follows the selected profile."))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }.padding(8)
                }
        }
    }

    @ViewBuilder private func playableZone(_ zone: TouchBarZone) -> some View {
        switch zone {
        case .keys:
            VStack(alignment: .leading, spacing: 5) {
                Picker("Screen piano scale", selection: $pianoScaleMode) {
                    ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented)
                if pianoScaleMode != .free {
                    Text("Selected chord-bank scale: \(studio.chordBank.scaleName). Manual pitch-class and individual-key exceptions: Scale & tuning editor. Screen piano only; physical Touch Bar, ribbon and external MIDI are unchanged.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text("Piano · hold").font(.caption)
                if let first = studio.touchBarProfile.pianoKeys.first,
                   let layout = PianoRangeLayout(low: first.note, count: studio.touchBarProfile.pianoKeys.count) {
                    GeometryReader { geo in
                        ZStack(alignment: .topLeading) {
                            ForEach(layout.keys) { position in
                                if let key = studio.touchBarProfile.pianoKeys.first(where: { $0.note == position.note }) {
                                    TouchBarNotePad(note: key.note, label: key.label,
                                        permitted: pianoScaleMode != .locked || pianoPractice?.permits(key.note) == true,
                                        scaleMember: pianoScaleMode == .free ? nil : pianoPractice?.contains(key.note),
                                        manuallyUnlocked: pianoScaleMode == .locked && pianoPractice?.isException(key.note) == true,
                                        isBlack: position.isBlack)
                                        .frame(width: max(1, geo.size.width * CGFloat(position.width)),
                                               height: geo.size.height * CGFloat(position.height))
                                        .offset(x: geo.size.width * CGFloat(position.x))
                                        .zIndex(position.isBlack ? 1 : 0)
                                }
                            }
                        }
                    }.frame(height: 120)
                    .id(first.note * 32 + studio.touchBarProfile.pianoKeys.count)
                }
            }
        case .chords:
            ChordPadPanel(compact: true)
        case .sustain:
            HStack {
                Text("Sustain").frame(width: 115, alignment: .leading)
                if studio.touchBarProfile.sustainMode == .slideLock {
                    TouchBarSlideSustainPad()
                } else if studio.touchBarProfile.sustainMode == .hold {
                    TouchBarHoldSustainPad()
                } else {
                    Button(studio.touchBarSustainOn ? "Sustain ON" : "Sustain OFF") {
                        studio.toggleTouchBarSustain()
                    }
                }
            }
        case .fretless, .pitchBend, .vibrato, .expression, .filter, .wah:
            TouchBarSliderPad(zone: zone)
        }
    }

    private var tiltControls: some View {
        VStack(alignment: .leading, spacing: 10) {
                GroupBox("Screen hinge as an instrument · Calibration simulator") {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Map screen opening to wah (CC4), filter, expression, vibrato or pitch bend. Live hardware detection is experimental, manual-only and may be unsupported on Touch Bar MacBooks; use the simulator if no compatible sensor is available.")
                            .font(.callout).foregroundStyle(.secondary)
                        Button("Guitar Wah · MIDI CC4 preset") {
                            studio.setTouchBarProfile(studio.touchBarProfile.guitarWahPreset())
                        }.disabled(studio.liveHingeEnabled || studio.touchBarOutputArmed || studio.groupGamepadsRunning)
                        Text("For an audio track in Logic Pro, insert Pedalboard/Wah and learn its pedal-position parameter from NoSpeaker Touch MIDI Out. CC4 alone does not create an audio effect. Configure the MIDI channel first; this preset never arms the sensor.")
                            .font(.caption).foregroundStyle(.secondary)
                        Link("Logic Pro · Controller Assignments", destination: URL(string: "https://support.apple.com/en-mt/guide/logicpro/ctls71c31855/mac")!)
                            .font(.caption)
                        Toggle("Enable Live Hinge Angle Sensor (Experimental)", isOn: Binding(
                            get: { studio.liveHingeEnabled },
                            set: { studio.enableLiveHinge($0) }
                        )).disabled(studio.uiInspection)
                        Button("Probe Lid Sensor (Read Only)") { studio.probeLidSensor() }
                            .disabled(studio.uiInspection)
                        if studio.hingeProbeStatus != "Not probed" {
                            Text(studio.hingeProbeStatus).font(.caption).textSelection(.enabled)
                        }
                        if studio.hingeProbeStatus == "Not probed" || !studio.hingeProbeStatus.hasSuffix(studio.hingeSensorStatus) {
                            Text(studio.hingeSensorStatus).font(.caption).foregroundStyle(.secondary)
                        }
                        Picker("MIDI mapping", selection: Binding(
                            get: { studio.touchBarProfile.tiltTarget },
                            set: { value in setProfile { $0.tiltTarget = value } }
                        )) {
                            ForEach(TiltMIDITarget.allCases) { target in
                                Text(target.rawValue).tag(target)
                            }
                        }.frame(width: 240)
                        Toggle("Send simulator movement to MIDI / selected output", isOn: Binding(
                            get: { studio.tiltSimulator.armed },
                            set: { studio.setTiltSimulatorOutput($0) }
                        )).disabled(!studio.tiltSimulator.armed && !studio.tiltSimulatorReady)
                        Text(studio.tiltSimulator.armed
                             ? "Simulator output armed. Move the slider to send a value; Stop or leave this page to disarm."
                             : "Preview only. Start the MIDI bridge or arm the selected output, then enable this switch. No automatic restart.")
                            .font(.caption).foregroundStyle(.secondary)
                        HStack {
                            Text("Lid angle")
                            Slider(value: Binding(
                                get: { studio.simulatedHingeAngle },
                                set: { studio.applySimulatedHingeAngle($0) }
                            ), in: 5...175)
                            .disabled(studio.liveHingeEnabled)
                            Text("\(Int(studio.simulatedHingeAngle))°")
                                .monospacedDigit().frame(width: 60)
                        }
                        HStack {
                            Stepper("Closed / Min \(Int(studio.touchBarProfile.tiltMinDegrees))°",
                                    value: Binding(
                                        get: { studio.touchBarProfile.tiltMinDegrees },
                                        set: { value in setProfile { $0.tiltMinDegrees = value } }
                                    ), in: 5...170, step: 5)
                            Stepper("Open / Max \(Int(studio.touchBarProfile.tiltMaxDegrees))°",
                                    value: Binding(
                                        get: { studio.touchBarProfile.tiltMaxDegrees },
                                        set: { value in setProfile { $0.tiltMaxDegrees = value } }
                                    ), in: 10...175, step: 5)
                        }
                        Toggle("Reverse pedal direction", isOn: Binding(
                            get: { studio.touchBarProfile.tiltInverted == true },
                            set: { value in setProfile { $0.tiltInverted = value } }
                        )).disabled(studio.liveHingeEnabled)
                        Picker("Pedal response", selection: Binding(
                            get: { studio.touchBarProfile.effectiveTiltCurve },
                            set: { value in setProfile { $0.tiltCurve = value } }
                        )) {
                            ForEach(TiltResponseCurve.allCases) { Text($0.rawValue).tag($0) }
                        }.disabled(studio.liveHingeEnabled)
                        Picker("Live smoothing", selection: Binding(
                            get: { studio.touchBarProfile.effectiveTiltSmoothing },
                            set: { value in setProfile { $0.tiltSmoothing = value } }
                        )) {
                            ForEach(TiltSmoothing.allCases) { Text($0.label).tag($0) }
                        }.disabled(studio.liveHingeEnabled)
                        if studio.touchBarProfile.tiltTarget == .wah,
                           let position = studio.liveTiltIntendedPosition ?? studio.touchBarProfile.normalizedTilt(studio.simulatedHingeAngle) {
                            Text("Wah position preview · Ch \(studio.touchBarProfile.channel + 1) · CC4 = \(Int((position * 127).rounded())) / 127")
                                .font(.caption.monospacedDigit())
                            ProgressView(value: position)
                            Text("Preview of intended value, not confirmation of MIDI receipt. Hardware is experimental, polled at approximately 10 Hz.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Button("Stop Tilt & Return to Neutral") {
                            studio.returnTiltToNeutral()
                        }
                        .disabled(studio.touchBarProfile.tiltTarget == .disabled)
                    }.padding(8)
                }
                Text("Safety: Hinge sensor is explicitly opt-in and uses a read-only, undocumented HID report on compatible MacBooks. An unavailable sensor never starts monitoring. The app does not move the display, modify sleep settings, or send any telemetry.")
                    .font(.caption).foregroundStyle(.secondary)
        }
    }
}

private struct TouchBarSlideSustainPad:View {
    @EnvironmentObject private var studio:StudioController
    @State private var revision:UInt64?
    @State private var gestureID: UUID?
    @State private var lockTarget=false
    @GestureState private var tracking=false
    private var locked:Bool {studio.touchBarSustainOwners.phase(.screen) == .locked}
    var body:some View {
        HStack {
            slidePad
            Button(locked ? "Release sustain" : "Lock sustain") {
                studio.touchBarSustainGesture(.toggleLock, owner: .screen,
                                          revision: studio.touchBarGestureEpoch.revision)
            }
            .disabled(revision != nil)
        }
        .onDisappear(perform: cancel)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willResignActiveNotification)) { _ in
            cancel()
        }
    }

    private var slidePad: some View {
        GeometryReader { geo in
            HStack(spacing:0) {
                Text("Sustain")
                    .frame(maxWidth:.infinity)
                Image(systemName:locked ? "lock.fill":"lock.open")
                    .frame(width:36)
                    .background(lockTarget || locked ? Color.accentColor.opacity(0.45):Color.secondary.opacity(0.15))
            }
            .frame(height:34)
            .background(studio.touchBarSustainOn ? Color.accentColor.opacity(0.30):Color.secondary.opacity(0.12))
            .clipShape(RoundedRectangle(cornerRadius:6))
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance:0)
                .updating($tracking){_,state,_ in state=true}
                .onChanged{value in
                    if revision == nil {
                        revision=studio.touchBarGestureEpoch.revision
                        gestureID = UUID()
                        if let revision {studio.touchBarSustainGesture(.begin,owner:.screen,revision:revision)}
                    }
                    lockTarget = SustainSlideGeometry.shouldLock(startX: Double(value.startLocation.x),
                        endX: Double(value.location.x), endY: Double(value.location.y),
                        width: Double(geo.size.width), height: Double(geo.size.height))
                }
                .onEnded{value in
                    if let revision {
                        let latch = SustainSlideGeometry.shouldLock(startX: Double(value.startLocation.x),
                            endX: Double(value.location.x), endY: Double(value.location.y),
                            width: Double(geo.size.width), height: Double(geo.size.height))
                        studio.touchBarSustainGesture(.end(lock:latch),owner:.screen,revision:revision)
                    }
                    revision=nil;gestureID=nil;lockTarget=false
                })
        }.frame(width:146,height:34)
        .accessibilityLabel("Sustain")
        .accessibilityValue(locked ? "Locked":studio.touchBarSustainOn ? "Active":"Released")
        .accessibilityHint("Hold to sustain; slide right into the lock and lift to latch. Press again to unlock.")
        .accessibilityAction(named:Text("Release sustain")){
            studio.touchBarSustainGesture(.cancel,owner:.screen,revision:studio.touchBarGestureEpoch.revision)
            revision=nil;gestureID=nil;lockTarget=false
        }
        .onChange(of:tracking){active in
            // GestureState may reset before onEnded. Delay cancellation and
            // fence it with the gesture ID, not just the performance epoch.
            guard !active, let revision, let capturedID = gestureID else { return }
            Task { @MainActor in
                await Task.yield()
                guard gestureID == capturedID, self.revision == revision, !tracking else { return }
                studio.touchBarSustainGesture(.cancel,owner:.screen,revision:revision)
                self.revision=nil;gestureID=nil;lockTarget=false
            }
        }
    }

    private func cancel() {
        studio.touchBarSustainGesture(.cancel, owner: .screen, revision: studio.touchBarGestureEpoch.revision)
        revision = nil
        gestureID = nil
        lockTarget = false
    }
}

private struct TouchBarHoldSustainPad: View {
    @EnvironmentObject private var studio: StudioController
    @State private var gesture: UInt64?
    private var held: Bool { studio.touchBarSustainOwners.phase(.screen) == .held }

    var body: some View {
        Text(held ? "Holding" : "Press & hold")
            .padding(.horizontal, 12)
            .frame(height: 34)
            .background(held ? Color.accentColor.opacity(0.30) : Color.secondary.opacity(0.12),
                        in: RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
            .accessibilityLabel("Sustain hold")
            .accessibilityValue(held ? "Held" : "Released")
            .accessibilityHint("Choose Hold / Slide to Lock for a keyboard-operable sustain control.")
            .onLongPressGesture(minimumDuration: 0, pressing: { pressed in
                if pressed {
                    guard gesture == nil else { return }
                    let revision = studio.touchBarGestureEpoch.revision
                    gesture = revision
                    studio.touchBarSustainGesture(.begin, owner: .screen, revision: revision)
                } else if let captured = gesture {
                    gesture = nil
                    studio.touchBarSustainGesture(.end(lock: false), owner: .screen, revision: captured)
                }
            }, perform: {})
            .onDisappear {
                if let captured = gesture {
                    studio.touchBarSustainGesture(.cancel, owner: .screen, revision: captured)
                }
                gesture = nil
            }
    }
}

private struct TouchBarSliderPad: View {
    @EnvironmentObject private var studio: StudioController
    let zone: TouchBarZone
    @State private var value: Double
    @State private var gesture: UInt64?

    init(zone:TouchBarZone) {
        self.zone = zone
        _value = State(initialValue:zone.initialPosition)
    }

    var body: some View {
        HStack {
            Text(zone.rawValue).frame(width: 115, alignment: .leading)
            if zone == .fretless && studio.touchBarProfile.effectiveFretlessLengthScale > 1 {
                extendedGlide
            } else {
                controlSlider
            }
            Text("\(Int(value * 100))%").monospacedDigit().frame(width: 60)
        }
        .onChange(of: studio.touchBarGestureEpoch.revision) { _ in
            // Keep a held edit's revision so its remaining events stay fenced.
            value = zone.initialPosition
        }
        .onDisappear { finishGesture() }
    }

    private var controlSlider: some View {
        Slider(value: Binding(get: { value }, set: { next in
            guard studio.touchBarGestureEpoch.permitsSample(captured:gesture) else { return }
            value = next
            studio.touchBarValue(zone, normalized: next)
        }), in: 0...1, onEditingChanged: { editing in
            if editing {
                guard gesture == nil else { return }
                gesture = studio.touchBarGestureEpoch.revision
                if zone == .fretless {
                    studio.touchBarKey(studio.touchBarProfile.baseNote, pressed: true, owner: .screenRibbon)
                }
            } else {
                finishGesture()
            }
        })
        .accessibilityLabel(zone.rawValue)
    }

    private var extendedGlide: some View {
        GeometryReader { geometry in
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: true) {
                    controlSlider
                        .frame(width: max(1, geometry.size.width) * CGFloat(studio.touchBarProfile.effectiveFretlessLengthScale), height: 26)
                        .padding(.bottom, 10)
                        .id("extended-fretless-glide")
                }
                .onAppear { proxy.scrollTo("extended-fretless-glide", anchor: .center) }
                .onChange(of: studio.touchBarGestureEpoch.revision) { _ in
                    proxy.scrollTo("extended-fretless-glide", anchor: .center)
                }
            }
        }.frame(height: 38)
    }

    private func finishGesture() {
        guard let captured = gesture else { return }
        gesture = nil
        guard studio.touchBarGestureEpoch.accepts(captured) else { return }
        if zone == .fretless {
            studio.touchBarKey(studio.touchBarProfile.baseNote, pressed: false, owner: .screenRibbon)
        }
        if let neutral = studio.finishTouchBarControlGesture(zone, revision: captured) {
            value = neutral
        }
    }
}

private struct TouchBarNotePad: View {
    @EnvironmentObject private var studio: StudioController
    let note: Int
    let label: String
    let permitted: Bool
    let scaleMember: Bool?
    let manuallyUnlocked: Bool
    let isBlack: Bool
    @State private var isDown = false
    @State private var contactActive = false
    @State private var gesture: UInt64?
    @GestureState private var tracking = false
    @FocusState private var focused: Bool

    var body: some View {
        let state: BasicPianoOctaveView.State = scaleMember == true ? .member : manuallyUnlocked ? .unlocked : permitted ? .free : .muted
        Button {
            if permitted { studio.touchBarScreenTap(note) }
        } label: {
            ZStack(alignment: .bottom) {
                RoundedRectangle(cornerRadius: 4).fill(isDown ? Color.accentColor : state.color(black: isBlack))
                RoundedRectangle(cornerRadius: 4).strokeBorder(
                    focused ? Color.accentColor : Color(white: 0.18), lineWidth: focused ? 3 : 1
                )
                VStack(spacing: 2) {
                    Text(label).font(.caption.bold()).lineLimit(1).minimumScaleFactor(0.5)
                    if !permitted { Image(systemName: "lock").font(.caption2) }
                }.foregroundStyle(isBlack ? Color.white : Color.black).padding(.bottom, 8)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .buttonStyle(.plain)
        .focused($focused)
        .disabled(!permitted)
        .accessibilityLabel(label)
        .accessibilityValue(scaleMember == nil && permitted ? "Playable" : state.description)
        .accessibilityHint(permitted ? "Plays a short note" : "")
        .overlay {
            // Pointer presses have their own hold lifetime. Keyboard and VoiceOver
            // invoke the button, without also sending a press from this layer.
            Color.clear
                .contentShape(Rectangle())
                .accessibilityHidden(true)
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .updating($tracking) { _, active, _ in active = true }
                        .onChanged { _ in
                            if !contactActive {
                                contactActive = true
                                guard permitted else { return }
                                isDown = true
                                gesture = studio.touchBarGestureEpoch.revision
                                studio.touchBarKey(note, pressed: true)
                            }
                        }
                        .onEnded { _ in
                            contactActive = false
                            if isDown { release() }
                        }
                )
        }
        .onChange(of: tracking) { active in
            if !active { contactActive = false; release() }
        }
        .onChange(of: studio.touchBarGestureEpoch.revision) { _ in
            // A retired epoch cannot stay pressed or retrigger during the same contact.
            release()
        }
        .onChange(of: permitted) { allowed in
            if !allowed {
                release()
                studio.releaseTouchBarScreenTap(note)
            }
        }
        .onDisappear {
            contactActive = false
            release()
            studio.releaseTouchBarScreenTap(note)
        }
    }

    private func release() {
        let captured = gesture
        gesture = nil
        isDown = false
        if let captured, studio.touchBarGestureEpoch.accepts(captured) {
            studio.touchBarKey(note, pressed: false)
        }
    }
}

private struct DiagnosticsView: View {
    let openRoutes: () -> Void
    @AppStorage("macStudioLanguage") private var language = "en"
    private func text(_ key: String) -> String { macStudioText(key, language: language) }
    @EnvironmentObject private var studio: StudioController
    @State private var frequency = 1_000.0
    @State private var captureReport = ""
    @State private var touchTimingReport = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PageHeader(
                    title: "Diagnostics",
                    subtitle: "Inspect the haptic engine and diagnose global performance capture without recording typed content."
                )
                GroupBox(text("Haptic motor diagnostics")) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(text("Rest a finger lightly on the Force Touch trackpad, then play a test tone."))
                        if studio.liveRoutes.ownsHaptics {
                            Text(text("Stop the active Xbox or Pocket inputs in Live Routes before running a motor test."))
                            Button(text("Open Live Routes"), action: openRoutes)
                        }
                        HStack {
                            Slider(value: $frequency, in: 98...3_951) { Text(text("Test frequency")) }
                            Text("\(Int(frequency)) Hz").monospacedDigit().frame(width: 75)
                            Button(text("Test tone")) { studio.testTone(frequency: frequency) }
                        }.disabled(studio.liveRoutes.ownsHaptics)
                        HStack {
                            Button(text("100 Hz to 4 kHz sweep")) { studio.sweep() }
                                .disabled(studio.liveRoutes.ownsHaptics)
                            Button(text("Stop sessions and reconnect")) { studio.reconnect() }
                        }
                        Text(text("Reconnect stops playback and live sessions, then reopens the trackpad. Restart the inputs you want to play."))
                            .font(.callout).foregroundStyle(.secondary)
                        Text(text("Resonance and loudness vary between trackpads."))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(8)
                }
                GroupBox("Window layout · recovery") {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("If the title bar overlaps controls or the page is clipped, fit the window to the current screen. This does not start or stop MIDI.")
                            .font(.caption)
                        HStack {
                            Button("Fit window to screen") { StudioWindowRecovery.fit() }
                            Button("Copy window diagnostics") { StudioWindowRecovery.copyDiagnostics() }
                        }
                    }.padding(8)
                }
                GroupBox("Global Capture · Read-only diagnostics") {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Test procedure: (1) Record a shortcut and turn on Global Capture in the top bar. (2) Refresh below. (3) Switch to another app, press your shortcut twice, and move the pointer. (4) Return and refresh. The key-down and shortcut-match counters should increase. A captured pointer should stop moving until released.")
                            .font(.callout)
                        HStack(spacing: 10) {
                            Button("Refresh Snapshot") {
                                captureReport = studio.globalCaptureDiagnosticReport()
                            }
                            .buttonStyle(.borderedProminent)
                            Button("Copy Report") {
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(captureReport, forType: .string)
                            }
                            .disabled(captureReport.isEmpty)
                            Spacer()
                            Label("No keystroke logging", systemImage: "lock.shield")
                                .foregroundStyle(.secondary)
                                .font(.caption)
                        }
                        Text(captureReport.isEmpty ? "Press Refresh Snapshot to inspect capture." : captureReport)
                            .font(.system(size: 11, design: .monospaced))
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(.quaternary.opacity(0.35))
                            .clipShape(RoundedRectangle(cornerRadius: 9))
                    }
                    .padding(8)
                }
                GroupBox("Touch performance · native timing") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Reset before each pass, then refresh and copy the result after idle navigation, local playing or Logic MIDI. Live playback may continue on this page.")
                            .font(.callout)
                        HStack {
                            Button("Reset timing") {
                                studio.resetTouchDispatchMetrics()
                                touchTimingReport = studio.touchDispatchDiagnosticReport()
                            }
                            Button("Refresh timing") { touchTimingReport = studio.touchDispatchDiagnosticReport() }
                                .buttonStyle(.borderedProminent)
                            Button("Copy timing") {
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(touchTimingReport, forType: .string)
                            }.disabled(touchTimingReport.isEmpty)
                        }
                        Text(touchTimingReport.isEmpty ? "No timing snapshot requested." : touchTimingReport)
                            .font(.system(size: 11, design: .monospaced))
                            .textSelection(.enabled)
                        Text("Aggregate timing only. No touch positions or MIDI content stored. Queue timing is not DAW/audio latency.")
                            .font(.caption).foregroundStyle(.secondary)
                    }.padding(8)
                }

            }
            .padding(28)
        }
        .onAppear { captureReport = studio.globalCaptureDiagnosticReport() }
    }
}

private struct AboutView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                PageHeader(title: "About Tihulu Instrument", subtitle: "A native macOS expressive musical instrument and MIDI workstation.")
                GroupBox("Upstream credit") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Tihulu Instrument is based on nospeaker by Cody Collier (os6).").font(.headline)
                        Text("Upstream: https://github.com/os6/nospeaker")
                        Text("Initial compatibility baseline: nospeaker v1.0 · 64c5fbf493fab0a79382c8e101de8d80083b0d5c")
                        Text("License: MIT")
                        Text("The original trackpad-audio technique, private MultitouchSupport actuator path, touch record interpretation and LPC/formant voice approach are credited to the upstream project. Downstream Studio features do not imply endorsement by the original author.")
                            .foregroundStyle(.secondary)
                    }.padding(6)
                }
                GroupBox("Studio additions") {
                    Text("Independent Voice, Touch Instrument, Note Sequencer, Drum Sequencer, CoreMIDI / Logic Pro bridge, MIDI-file import, audio drag-and-drop, live system-audio haptic speaker mode, safety controls and a native SwiftUI interface.")
                        .padding(6)
                }
                Spacer()
            }.padding(28)
        }
    }
}
#endif
