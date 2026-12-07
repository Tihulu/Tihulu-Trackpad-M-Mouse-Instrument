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
    @AppStorage("macStudioLanguage") private var language = "en"
    @AppStorage("TIHULU.hand.quick.v1") private var handPreset = StudioInstrumentPreset.pinch
    @AppStorage("TIHULU.gamepad.quick.v1") private var padPreset = StudioInstrumentPreset.melody
    @AppStorage("TIHULU.hand.root.v1") private var root = 60
    @AppStorage("TIHULU.hand.channel.v1") private var channel = 1
    @AppStorage("TIHULU.controller.channel.v1") private var controllerChannel = 1
    @State private var output = StudioNoteDestination.midi
    @State private var attempted = false
    private var camera: Bool { room == .hand }
    private var active: StudioController.NativeStudioRun? {
        guard let run = studio.nativeStudioRun, (camera ? run.preset.isCamera : run.preset.isController) else { return nil }
        return run
    }
    private var selected: StudioInstrumentPreset {
        if let active { return active.preset }
        return camera ? handPreset : padPreset
    }
    private var allowed: [StudioNoteDestination] {
        camera || selected == .controllerHelper ? [.midi,.monitor] : StudioNoteDestination.allCases
    }
    private var destination: StudioNoteDestination {
        if active != nil {
            if studio.patchHapticEnabled { return studio.patchMIDIEnabled ? .both : .trackpad }
            return studio.patchMIDIEnabled ? .midi : .monitor
        }
        return allowed.contains(output) ? output : .midi
    }
    private var blocked: Bool { studio.patchRunning && active == nil || studio.groupGamepadsRunning }
    private var chosenChannel: Int { camera ? channel : controllerChannel }
    private var patch: InstrumentPatch? {
        active?.patch ?? selected.patch(root: root, channel: chosenChannel - 1)
    }
    var body: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:13) {
                StudioRoomHeading(room:room,language:language,goBack:back)
                Picker(t("Instrument"),selection:Binding(get:{ selected },set:{ value in
                    if camera { handPreset = value } else { padPreset = value }
                    attempted = false
                })) {
                    ForEach(camera ? StudioInstrumentPreset.camera : StudioInstrumentPreset.controller,id:\.self) {
                        Text(t($0.rawValue)).tag($0)
                    }
                }.pickerStyle(.segmented).disabled(studio.patchRunning)
                Text(t(playingHint)).font(.callout).foregroundStyle(.secondary)
                VStack(alignment:.leading,spacing:8) {
                    if camera {
                        HStack {
                            Picker(t("Camera"),selection:$studio.patchCameraDeviceID) {
                                Text(t("System camera")).tag("")
                                ForEach(studio.patchCameraChoices) { Text($0.name).tag($0.id) }
                            }
                            Button(t("Refresh cameras")) { studio.refreshBuilderCameras() }
                        }.disabled(studio.patchRunning)
                        if selected != .wah {
                            Stepper(t("Root MIDI note") + " \(active?.root ?? root)", value:$root, in:0...127)
                                .disabled(studio.patchRunning)
                        }
                    } else {
                        HStack {
                            GamepadBindingPicker(slot:.gamepad1,required:[.gamepad1])
                            Button(t("Refresh devices")) { refreshPads() }
                        }.disabled(studio.patchRunning || studio.groupGamepadsRunning)
                    }
                    if camera || selected == .controllerHelper {
                        Stepper(t("Channel") + " \((active?.channel).map { $0 + 1 } ?? chosenChannel)",
                                value:camera ? $channel : $controllerChannel,in:1...16).disabled(studio.patchRunning)
                    }
                    Picker(t("Output"),selection:Binding(get:{ destination },set:{output=$0})) {
                        ForEach(allowed,id:\.self) { Text(t($0.rawValue)).tag($0) }
                    }.pickerStyle(.menu).disabled(studio.patchRunning)
                    if destination.sendsMIDI { Text("TIHULU Instrument Builder").font(.callout.monospaced()).textSelection(.enabled) }
                    if destination.sendsHaptics { Text(t(studio.trackpadOutputName)).font(.callout) }
                    HStack {
                        Button {
                            if active != nil { studio.stopInstrumentPatch() }
                            else {
                                attempted = true
                                studio.startNativeStudio(selected,root:root,channel:chosenChannel - 1,
                                                         sendMIDI:destination.sendsMIDI,haptics:destination.sendsHaptics)
                            }
                        } label: {
                            Label(t(active != nil ? "Stop instrument" : camera ? "Start camera" : "Start controller"),
                                  systemImage:active != nil ? "stop.fill" : "play.fill")
                        }.buttonStyle(.borderedProminent)
                            .background(StudioLayoutMarker("native-input-start"))
                            .disabled(blocked || (!camera && !studio.patchRunning && studio.gamepadChoice(for:.gamepad1) == nil))
                        if blocked { Text(t("Another mapping session is running.")).font(.callout) }
                        else if !camera && !studio.patchRunning && studio.gamepadChoice(for:.gamepad1) == nil {
                            Text(t("Connect a controller, then refresh devices.")).font(.callout)
                        }
                    }
                    if attempted || active != nil {
                        Text(t(studio.patchStatus)).font(.callout).textSelection(.enabled)
                        if active != nil, let last = studio.patchMessages.first { Text(last).font(.caption.monospaced()).textSelection(.enabled) }
                    }
                }.padding(12).frame(maxWidth:.infinity,alignment:.leading)
                    .background(.quaternary.opacity(0.5),in:RoundedRectangle(cornerRadius:9))
                if camera { handSurface } else if let patch {
                    GamepadPatchMapPreview(patch:patch)
                }
                HStack {
                    Button(t("Open full instrument")) { PerformanceStudioWindow.open(camera ? .camera : .gamepad) }
                    Button(t("Custom mappings"),action:edit)
                    if !camera { Button(t("Open Xbox Live Route"),action:hapticRoute) }
                }
            }.padding(16)
        }.onAppear { if !camera { refreshPads() } }
    }

    private var playingHint: String {
        switch selected {
        case .pinch: "Pinch thumb and index to play. Open your fingers to release."
        case .theremin: "Pinch to hold the note. Move sideways for pitch and up or down for expression."
        case .wah: "Open and close your fingers to send CC4 to your instrument’s wah pedal."
        case .melody: "Play A, B, X and Y on channel 4. The left stick bends pitch."
        case .drums: "Play the face buttons, shoulders and D-pad on drum channel 10."
        case .controllerHelper: "Move the sticks and press the pedals while playing another instrument."
        default: ""
        }
    }

    private func refreshPads() {
        guard !studio.patchRunning && !studio.groupGamepadsRunning else { return }
        studio.refreshBuilderGamepads()
        if studio.gamepadChoices.count == 1, studio.gamepadChoice(for:.gamepad1) == nil {
            studio.setGamepadChoice(studio.gamepadChoices.first?.id,for:.gamepad1)
        }
    }
    private var handSurface: some View {
        let sample = active == nil ? nil : studio.patchCameraHand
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
            Text(sample != nil ? t("Hand tracked") : active == nil ? t("Camera off") : t(studio.patchCameraStatus))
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
