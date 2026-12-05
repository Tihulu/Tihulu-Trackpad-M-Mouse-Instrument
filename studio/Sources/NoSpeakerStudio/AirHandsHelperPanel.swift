#if os(macOS)
import SwiftUI
import AppKit
import NoSpeakerMac
import NoSpeakerCore

struct AirHandsHelperPanel: View {
    @Binding var patch: InstrumentPatch
    @Binding var physical: Bool
    @State private var hand = AirHandsHelper.Hand.left
    @State private var axis = AirHandsHelper.Axis.y
    @State private var effect = AirHandsHelper.Effect.expression
    @State private var channel = 0
    @State private var excursion = 1.0
    @State private var smoothingMS = 25
    @State private var customCC = 12
    @State private var preset = AirHandsHelper.Preset.guitarEffects
    @State private var message = ""
    var body: some View {
        GroupBox("Camera MIDI Helper · independent hands") {
            VStack(alignment:.leading,spacing:8) {
                Text("These assignments use the camera selected on this Mac. For a mobile camera, choose Play Setup → Webcam Music → Connect one phone or tablet…")
                    .font(.caption).foregroundStyle(.secondary)
                Text("No chord or note mode needed. Use either or both hands for MIDI controls alongside other Builder sources and your DAW.")
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    Picker("Hand",selection:$hand) {
                        ForEach(AirHandsHelper.Hand.allCases) { Text($0.rawValue.capitalized).tag($0) }
                    }
                    Picker("Motion",selection:$axis) {
                        ForEach(AirHandsHelper.Axis.allCases) { Text($0 == .toggle ? "Pinch toggle" : $0 == .pinch ? "Pinch hold" : $0.rawValue.capitalized).tag($0) }
                    }
                    Picker("Effect",selection:$effect) {
                        ForEach(AirHandsHelper.Effect.allCases) { Text($0.title).tag($0) }
                    }
                    Picker("MIDI channel",selection:$channel) {
                        ForEach(0..<16,id:\.self) { Text(String($0+1)).tag($0) }
                    }
                }
                if !effect.isSwitch {
                    HStack {
                        Text(effect == .pitchBend ? "Pitch bend sensitivity" : "Output excursion")
                        Slider(value:$excursion,in:0.05...1,step:0.05)
                        Text("\(Int((excursion*100).rounded()))%").font(.caption.monospacedDigit())
                    }
                    Stepper("Smoothing: \(smoothingMS) ms",value:$smoothingMS,in:0...250,step:5)
                }
                if effect == .customCC {
                    Stepper("CC number: \(customCC)",value:$customCC,in:0...119)
                }
                Button("Add helper assignment") {
                    guard let route = AirHandsHelper.configuredRoute(hand:hand,axis:axis,effect:effect,channel:channel,
                                                                    excursion:excursion,smoothingMS:smoothingMS,customCC:customCC) else {
                        message = "Invalid assignment. Check pedal motion, reserved CC numbers and output settings."; return
                    }
                    var next = patch
                    guard !next.routes.contains(where: { $0.source == route.source && $0.signal == route.signal && $0.destination == route.destination }) else {
                        message = "Assignment already exists. Edit it in Routes."; return
                    }
                    next.routes.append(route)
                    guard next.isValid else { message = "Check route capacity, release conflicts or incompatible camera mode."; return }
                    patch = next; physical = true
                    message = "Added. Customize range, inversion, smoothing and MIDI destination in Routes."
                }.disabled(patch.routes.count >= SensorRouter.maxMappings ||
                           !AirHandsHelper.canAdd(to:patch.routes))
                HStack {
                    Picker("Quick setup",selection:$preset) {
                        ForEach(AirHandsHelper.Preset.allCases) { Text($0.title).tag($0) }
                    }
                    Button("Add preset") {
                        var next = patch
                        let routes = preset.routes(channel:channel).filter { route in
                            !next.routes.contains { $0.source == route.source && $0.signal == route.signal && $0.destination == route.destination }
                        }
                        next.routes += routes
                        guard next.isValid else { message = "Preset conflicts with current routes or capacity."; return }
                        patch = next; physical = true
                        message = routes.isEmpty ? "Preset already mapped." : "Added \(routes.count) assignments."
                    }.disabled(!AirHandsHelper.canAdd(to:patch.routes))
                }
                Text("Pitch bend range is set by the receiving instrument. CC77 vibrato depth, CC76 vibrato rate and CC1 modulation require DAW support. Hold pedals release on opening; toggle pedals change only on a new pinch and always release on tracking loss. No measured force is claimed.")
                    .font(.caption).foregroundStyle(.secondary)
                if !message.isEmpty { Text(message).font(.caption) }
            }.padding(8)
        }
    }
}

struct WebcamMusicLauncher: View {
    let canPrepareInstrument: Bool
    let prepareLogic: (MusicianQuickStart) -> Void
    let showDuoSetup: () -> Void
    let showFourPlayerSetup: () -> Void
    @State private var errorMessage: String?
    @State private var openingLocalPlayer = false

    var body: some View {
        Menu {
            Section("This Mac’s camera") {
                Button("Play camera with built-in sound", action: openWebcamMusic)
                    .disabled(openingLocalPlayer)
                Button(MusicianQuickStart.macWebcamNotes.title) { prepareLogic(.macWebcamNotes) }
                    .disabled(!canPrepareInstrument)
                Button(MusicianQuickStart.macWebcamHelper.title) { prepareLogic(.macWebcamHelper) }
                    .disabled(!canPrepareInstrument)
            }
            Section("Phone or tablet camera · local network") {
                Button("Connect one phone or tablet…") { prepareLogic(.webcamSolo) }
                Button("Connect two Jam players…", action: showDuoSetup)
                if StudioController.groupRemoteStartEnabled {
                    Button("Connect up to four Jam players…", action: showFourPlayerSetup)
                }
            }.disabled(!canPrepareInstrument)
        } label: {
            Text("Webcam Music")
        }
            .help("Play camera notes with this device's synth, send gestures to Logic, or pair a phone or tablet.")
            .alert("Webcam Music", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
                Button("OK") { errorMessage = nil }
            } message: { Text(errorMessage ?? "") }
    }

    private func openWebcamMusic() {
        guard !openingLocalPlayer else { return }
        openingLocalPlayer = true
        Task { @MainActor in
            defer { openingLocalPlayer = false }
            do {
                let page = try await RemoteLoopbackPageServer.localWebcamMusicURL()
                guard NSWorkspace.shared.open(page) else {
                    errorMessage = "Could not open Webcam Music in the default browser."
                    return
                }
            } catch { errorMessage = "Could not open the local Webcam Music page: " + error.localizedDescription }
        }
    }
}
#endif
