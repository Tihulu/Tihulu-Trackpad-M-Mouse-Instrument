#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

@MainActor
struct NativeInputStudio: View {
    let room: PlayStudio
    let back: () -> Void
    let edit: () -> Void
    let hapticRoute: () -> Void
    @EnvironmentObject private var studio: StudioController
    var body: some View {
        NativeInputControls(room: room, session: room == .hand ? studio.nativeHand : studio.nativeGamepad,
                            back: back, edit: edit, hapticRoute: hapticRoute)
    }
}

@MainActor
private struct NativeInputControls: View {
    let room: PlayStudio
    @ObservedObject var session: NativeInputSession
    let back: () -> Void
    let edit: () -> Void
    let hapticRoute: () -> Void
    @EnvironmentObject private var studio: StudioController
    @Environment(\.nativeStudioIsTile) private var isTile
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage("TIHULU.hand.quick.v1") private var handPreset = StudioInstrumentPreset.pinch
    @AppStorage("TIHULU.gamepad.quick.v1") private var padPreset = StudioInstrumentPreset.melody
    @AppStorage("TIHULU.gamepad.drumGenre.v1") private var savedDrumGenre = ""
    @AppStorage("TIHULU.hand.root.v1") private var root = 60
    @AppStorage("TIHULU.hand.channel.v1") private var channel = 1
    @AppStorage("TIHULU.controller.channel.v1") private var controllerChannel = 1
    @AppStorage("TIHULU.hand.output.v1") private var handOutput = StudioNoteDestination.midi
    @AppStorage("TIHULU.gamepad.output.v1") private var padOutput = StudioNoteDestination.midi
    @AppStorage("TIHULU.gamepad.drumVibration.v1") private var drumVibration = false
    @State private var attempted = false
    @State private var panelExpanded = false
    private var camera: Bool { room == .hand }
    private var active: StudioController.NativeStudioRun? { session.run }
    private var selected: StudioInstrumentPreset {
        if let active { return active.preset }
        return camera ? handPreset : padPreset
    }
    private var drumGenre: GamepadDrumGenre? {
        guard selected == .drums else { return nil }
        if let active { return active.drumGenre }
        return GamepadDrumGenre.find(savedDrumGenre)
    }
    private var allowed: [StudioNoteDestination] {
        camera || selected == .controllerHelper ? [.midi,.monitor] : StudioNoteDestination.allCases
    }
    private var destination: StudioNoteDestination {
        if active != nil {
            if session.sendsHaptics { return session.sendsMIDI ? .both : .trackpad }
            return session.sendsMIDI ? .midi : .monitor
        }
        let output = camera ? handOutput : padOutput
        return allowed.contains(output) ? output : .midi
    }
    private var blocker: String? { studio.nativeStartBlockReason(selected) }
    private var settingsLocked: Bool { active != nil || session.hasPendingCleanup }
    private var controllerMissing: Bool { !camera && studio.gamepadChoice(for: .gamepad1) == nil }
    private var canStop: Bool { active != nil || session.hasPendingCleanup }
    private var actionName: String {
        if session.hasPendingCleanup { return "Retry MIDI cleanup" }
        if active != nil { return "Stop instrument" }
        return camera ? "Start camera" : "Start controller"
    }
    private var chosenChannel: Int { camera ? channel : controllerChannel }
    private var patch: InstrumentPatch? {
        active?.patch ?? selected.patch(root: root, channel: chosenChannel - 1, drumGenre: drumGenre)
    }
    var body: some View {
        Group {
            if isTile { tileControls } else { fullControls }
        }
        .onAppear { if !camera { refreshPads() } }
    }

    private var instrumentPicker: some View {
        Picker(t("Instrument"),selection:Binding(get:{ selected },set:{ value in
            if camera { handPreset = value } else { padPreset = value }
            attempted = false
        })) {
            ForEach(camera ? StudioInstrumentPreset.camera : StudioInstrumentPreset.controller,id:\.self) {
                Text(t($0.rawValue)).tag($0)
            }
        }
    }

    private var drumGenrePicker: some View {
        Picker(t("Drum layout"), selection: Binding(get: { drumGenre?.id ?? "" }, set: { savedDrumGenre = $0 })) {
            Text(t("Original native layout (8 controls)")).tag("")
            ForEach(GamepadDrumGenre.all) { genre in Text(t(genre.title)).tag(genre.id) }
        }.pickerStyle(.menu).disabled(settingsLocked)
    }

    private var outputPicker: some View {
        Picker(t("Output"),selection:Binding(get:{ destination },set:{ value in
            if camera { handOutput = value } else { padOutput = value }
        })) {
            ForEach(allowed,id:\.self) { Text(t($0.rawValue)).tag($0) }
        }.pickerStyle(.menu).disabled(settingsLocked)
    }

    @ViewBuilder private var controllerFeedback: some View {
        if !camera && selected == .drums {
            Toggle(t("Vibrate the controller on drum hits"), isOn: Binding(
                get: { drumVibration },
                set: { value in drumVibration = value; session.setControllerVibration(value) }
            ))
            if drumVibration {
                Toggle(t("Share drum hits with selected controllers"), isOn: Binding(
                    get: { session.sharesDrumVibration },
                    set: { value in
                        session.setDrumSharing(value, input: studio.gamepadChoice(for: .gamepad1), enabled: drumVibration)
                    }
                ))
                if session.sharesDrumVibration {
                    Menu {
                        ForEach(studio.gamepadChoices) { choice in
                            let selected = session.drumVibrationRecipients.contains(choice.id)
                            Toggle(choice.name, isOn: Binding(
                                get: { session.drumVibrationRecipients.contains(choice.id) },
                                set: { value in session.setDrumRecipient(choice.id, selected: value, enabled: drumVibration) }
                            )).disabled(!selected && session.drumVibrationRecipients.count >= 4)
                        }
                    } label: {
                        Text(t("Vibration recipients") + " · \(session.drumVibrationRecipients.count)/4")
                    }
                    if session.drumVibrationRecipients.isEmpty {
                        Text(t("Select the controllers that should vibrate.")).font(.caption)
                    }
                }
                if !session.unavailableVibrationRecipients.isEmpty {
                    let names = studio.gamepadChoices.filter { session.unavailableVibrationRecipients.contains($0.id) }.map(\.name)
                    Text(t("Vibration unavailable") + " · " + names.joined(separator: ", "))
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }

    private var startButton: some View {
        Button {
            if canStop { studio.stopNativeStudio(selected) }
            else {
                attempted = true
                studio.startNativeStudio(selected,root:root,channel:chosenChannel - 1,
                                         sendMIDI:destination.sendsMIDI,haptics:destination.sendsHaptics,drumGenre:drumGenre,
                                         controllerVibration:!camera && selected == .drums && drumVibration)
            }
        } label: {
            Label(t(actionName),
                  systemImage:canStop ? "stop.fill" : "play.fill")
        }.buttonStyle(.borderedProminent)
            .background(StudioLayoutMarker("native-input-start"))
            .disabled(!canStop && (blocker != nil || controllerMissing))
    }

    private var tileControls: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 6) {
                    startButton
                        .background(StudioLayoutMarker(camera ? "native-stage-start-hand" : "native-stage-start-gamepad"))
                    Spacer(minLength: 0)
                    instrumentPicker.labelsHidden().pickerStyle(.menu).disabled(settingsLocked)
                }
                if selected == .drums { drumGenrePicker }
                outputPicker
                controllerFeedback
                if !camera {
                    HStack {
                        GamepadBindingPicker(slot: .gamepad1, required: [.gamepad1], nativeRoom: true)
                        Button { refreshPads() } label: { Image(systemName: "arrow.clockwise") }
                            .help(t("Refresh devices")).accessibilityLabel(t("Refresh devices"))
                    }.disabled(settingsLocked || blocker != nil)
                }
                if let blocker, !canStop { Text(t(blocker)).font(.caption) }
                else if active != nil || attempted || session.status != "Off" {
                    Text(t(session.status)).font(.caption).textSelection(.enabled)
                }
                if let last = session.lastMessage, active != nil {
                    Text(last).font(.caption.monospacedDigit()).textSelection(.enabled)
                }
                if session.sendsHaptics { hapticDiagnostics }
                if camera { handSurface }
                midiPanel
            }
            .padding(8).frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var fullControls: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:13) {
                StudioRoomHeading(room:room,language:language,goBack:back)
                instrumentPicker.pickerStyle(.segmented).disabled(settingsLocked)
                Text(t(playingHint)).font(.callout).foregroundStyle(.secondary)
                VStack(alignment:.leading,spacing:8) {
                    if camera {
                        HStack {
                            Picker(t("Camera"),selection:$studio.patchCameraDeviceID) {
                                Text(t("System camera")).tag("")
                                ForEach(studio.patchCameraChoices) { Text($0.name).tag($0.id) }
                            }
                            Button(t("Refresh cameras")) { studio.refreshBuilderCameras() }
                        }.disabled(settingsLocked)
                        if selected != .wah {
                            Stepper(t("Root MIDI note") + " \(active?.root ?? root)", value:$root, in:0...127)
                                .disabled(settingsLocked)
                        }
                    } else {
                        HStack {
                            GamepadBindingPicker(slot:.gamepad1, required:[.gamepad1], nativeRoom: true)
                            Button(t("Refresh devices")) { refreshPads() }
                        }.disabled(settingsLocked || blocker != nil)
                    }
                    if camera || selected == .controllerHelper {
                        Stepper(t("Channel") + " \((active?.channel).map { $0 + 1 } ?? chosenChannel)",
                                value:camera ? $channel : $controllerChannel,in:1...16).disabled(settingsLocked)
                    }
                    if selected == .drums { drumGenrePicker }
                    outputPicker
                    controllerFeedback
                    if destination.sendsMIDI { Text(session.midiPortName).font(.callout.monospaced()).textSelection(.enabled) }
                    if destination.sendsHaptics { Text(t(studio.trackpadOutputName)).font(.callout) }
                    HStack {
                        startButton
                        if let blocker, !canStop { Text(t(blocker)).font(.callout) }
                        else if !canStop && controllerMissing {
                            Text(t("Connect a controller, then refresh devices.")).font(.callout)
                        }
                    }
                    if active != nil && session.sendsHaptics { hapticDiagnostics }
                    if attempted || canStop || session.status != "Off" {
                        Text(t(session.status)).font(.callout).textSelection(.enabled)
                        if active != nil, let last = session.lastMessage { Text(last).font(.caption.monospaced()).textSelection(.enabled) }
                    }
                }.padding(12).frame(maxWidth:.infinity,alignment:.leading)
                    .background(.quaternary.opacity(0.5),in:RoundedRectangle(cornerRadius:9))
                if camera { handSurface } else if let patch {
                    GamepadPatchMapPreview(patch:patch)
                }
                midiPanel
                HStack {
                    Button(t("Open full instrument")) { PerformanceStudioWindow.open(camera ? .camera : .gamepad) }
                    Button(t("Custom mappings"),action:edit)
                    if !camera { Button(t("Open Xbox Live Route"),action:hapticRoute) }
                }
            }.padding(16)
        }
    }

    private var midiPanel: some View {
        DisclosureGroup(t("MIDI panel"), isExpanded: $panelExpanded) {
            if panelExpanded, let frozen = session.panelSession {
                NativeMIDIPanel(studio: camera ? "camera" : "gamepad", snapshot: {
                    guard session.panelSession == frozen, let run = session.run else { return nil }
                    let routes = session.panelChannels.map { channel in
                        NativeMIDIPanel.route(id: "channel-\(channel + 1)",
                            label: t(run.preset.rawValue) + " · " + t("Channel") + " \(channel + 1)",
                            channel: channel + 1, mode: session.sendsMIDI ? "midi" : "internal", available: true,
                            range: session.panelNoteRange, rangeAvailable: session.panelRangeAvailable)
                    }
                    return ["routes": routes, "port": session.midiPortName, "language": language,
                            "storageKey": "tihulu-native-" + (camera ? "camera" : "gamepad") + "-panel",
                            "profile": NativeStudioMIDIBridge.pocketInstrumentContext]
                }, control: { command, owner, release in
                    session.sendPanel(command, owner: owner, session: frozen, release: release)
                }, setRange: { range in session.setPanelRange(range, session: frozen) },
                release: { owner in session.releasePanel(owner, session: frozen) })
                    .id(frozen.uuidString + "/" + language).frame(height: isTile ? 360 : 440).padding(.top, 6)
            } else if panelExpanded {
                Text(t("Start the instrument to use its MIDI panel.")).font(.caption).padding(.top, 6)
            }
        }
    }

    private var hapticDiagnostics: some View {
        VStack(alignment: .leading, spacing: 6) {
            Divider()
            HStack {
                Text(t("Master level"))
                Slider(value: $studio.masterLevel, in: 0...1).frame(maxWidth: 180)
                    .accessibilityLabel(t("Master level"))
                Text("\(Int((studio.masterLevel * 100).rounded()))%").monospacedDigit()
            }
            HStack {
                Button { session.testTrackpad() } label: {
                    Label(t("Test trackpad"), systemImage: "waveform.path")
                }
                .disabled(session.testState == .pending)
                if session.testState != .idle {
                    Text(t(session.testState.messageKey)).font(.callout)
                }
            }
            let driver = studio.masterLevel == 0 ? "Master muted" :
                session.driverAccepted ? "Note output accepted this session" : "Waiting for output"
            Text(t("Trackpad driver") + " · " + t(driver)).font(.callout).textSelection(.enabled)
            Text(t("Rest a finger lightly on this trackpad while playing or testing."))
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private var playingHint: String {
        switch selected {
        case .pinch: "Pinch thumb and index to play. Open your fingers to release."
        case .theremin: "Pinch to hold the note. Move sideways for pitch and up or down for expression."
        case .wah: "Open and close your fingers to send CC4 to your instrument’s wah pedal."
        case .melody: "Play A, B, X and Y on channel 4. The left stick bends pitch."
        case .drums: drumGenre == nil ? "Play the face buttons, shoulders and D-pad on drum channel 10." :
            "Play the face buttons, shoulders, triggers, stick clicks and D-pad on MIDI channel 10."
        case .controllerHelper: "Move the sticks and press the pedals while playing another instrument."
        default: ""
        }
    }

    private func refreshPads() {
        guard !settingsLocked, blocker == nil else { return }
        studio.refreshBuilderGamepads()
        if studio.gamepadChoices.count == 1, studio.gamepadChoice(for:.gamepad1) == nil {
            studio.setGamepadChoice(studio.gamepadChoices.first?.id,for:.gamepad1)
        }
    }
    private var handSurface: some View {
        let sample = active == nil ? nil : session.hand
        return ZStack(alignment:.bottomLeading) {
            GeometryReader { box in
                ZStack {
                    Canvas { context,size in
                        var grid = Path()
                        for n in 1..<8 {
                            let x = size.width * CGFloat(n)/8
                            grid.move(to:.init(x:x,y:0)); grid.addLine(to:.init(x:x,y:size.height))
                        }
                        for n in 1..<4 {
                            let y = size.height * CGFloat(n)/4
                            grid.move(to:.init(x:0,y:y)); grid.addLine(to:.init(x:size.width,y:y))
                        }
                        context.stroke(grid,with:.color(.white.opacity(0.15)),lineWidth:1)
                    }
                    if let sample {
                        Circle().fill(room.color).frame(width:17,height:17)
                            .position(x:CGFloat(sample.x)*box.size.width,y:CGFloat(1-sample.y)*box.size.height)
                    }
                }
            }
            Text(sample != nil ? t("Hand tracked") : active == nil ? t("Camera off") : t(session.cameraStatus))
                .font(.callout.monospaced()).foregroundStyle(.white).padding(8)
        }.frame(height:110).background(Color(red:0.09,green:0.14,blue:0.12),in:RoundedRectangle(cornerRadius:8))
        .accessibilityElement(children:.combine)
    }
    private func t(_ key:String)->String { macStudioText(key,language:language) }
}

private enum StudioNoteDestination: String, CaseIterable {
    case midi = "MIDI out", trackpad = "Trackpad haptics", both = "MIDI and trackpad", monitor = "Input monitor"
    var sendsMIDI: Bool { self == .midi || self == .both }
    var sendsHaptics: Bool { self == .trackpad || self == .both }
}
#endif
