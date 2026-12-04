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
                Text("For a phone or tablet, open the Remote TLS controller address. Pair for Jam, then choose Play → Webcam Music.")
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
    let canSetUpDuo: Bool
    let showDuoSetup: () -> Void
    @State private var errorMessage: String?

    var body: some View {
        Menu {
            Button("Play on this computer", action: openWebcamMusic)
            Button("Set up two Jam players…", action: showDuoSetup)
                .disabled(!canSetUpDuo)
        } label: {
            Text("Webcam Music")
        } primaryAction: {
            openWebcamMusic()
        }
            .help("Open the browser player, or use the menu to set up two Jam players.")
            .alert("Webcam Music", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
                Button("OK") { errorMessage = nil }
            } message: { Text(errorMessage ?? "") }
    }

    private func openWebcamMusic() {
        do {
            let cache = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask,
                                                     appropriateFor: nil, create: true)
            let directory = cache.appendingPathComponent("com.tihulu.trackpadmmouseinstrument/WebcamMusic", isDirectory: true)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let page = directory.appendingPathComponent("Webcam-Music.html")
            try RemoteLoopbackPageServer.standaloneWebcamMusicPage.write(to: page, atomically: true, encoding: .utf8)
            guard let scheme = URL(string: "https://localhost"),
                  let browser = NSWorkspace.shared.urlForApplication(toOpen: scheme) else {
                errorMessage = "Could not find a web browser."
                return
            }
            NSWorkspace.shared.open([page], withApplicationAt: browser, configuration: .init()) { _, error in
                if let error {
                    let description = error.localizedDescription
                    Task { @MainActor in errorMessage = description }
                }
            }
        } catch { errorMessage = "Could not prepare Webcam Music: " + error.localizedDescription }
    }
}
#endif
