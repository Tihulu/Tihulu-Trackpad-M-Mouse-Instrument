#if os(macOS)
import SwiftUI
import NoSpeakerMac

enum LiveRouteFocus: String, CaseIterable {
    case xbox, pocket
}

/// Windows share their route owner. Selecting an editor does not arm or stop its source.
@MainActor
struct LiveRoutesView: View {
    @EnvironmentObject private var studio: StudioController
    let openSetup: () -> Void
    let openMIDI: () -> Void
    let openDiagnostics: () -> Void
    @Binding var focus: LiveRouteFocus

    var body: some View {
        LiveRouteControls(routes: studio.liveRoutes, focus: $focus, master: $studio.masterLevel,
                          outputName: studio.trackpadOutputName,
                          openSetup: openSetup, openMIDI: openMIDI, openDiagnostics: openDiagnostics)
    }
}

@MainActor
private struct LiveRouteControls: View {
    @ObservedObject var routes: StudioLiveRoutes
    @Binding var focus: LiveRouteFocus
    @Binding var master: Double
    let outputName: String
    let openSetup: () -> Void
    let openMIDI: () -> Void
    let openDiagnostics: () -> Void
    @AppStorage("macStudioLanguage") private var language = "en"

    private func label(_ english: String) -> String { macStudioText(english, language: language) }

    private var selectedInput: StudioLiveRoutes.Input { focus == .xbox ? .gamepad : .pocket }
    private var armed: Bool { focus == .xbox ? routes.gamepadArmed : routes.pocketArmed }
    private var signal: StudioRouteSignal { focus == .xbox ? routes.gamepadSignal : routes.pocketSignal }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(label("Live Routes")).font(.largeTitle.bold())
            HStack(spacing: 10) {
                sourceButton(.xbox, "Xbox / Game Controller", "gamecontroller", routes.gamepadArmed)
                sourceButton(.pocket, "Pocket Studio", "iphone", routes.pocketArmed)
            }

            if focus == .xbox {
                VStack(alignment: .leading, spacing: 9) {
                    Label(label("Controller input"), systemImage: "gamecontroller").font(.headline)
                    if routes.gamepadArmed || !routes.gamepads.isEmpty {
                        Picker(label("Controller"), selection: $routes.selectedGamepad) {
                            Text(label("Choose controller")).tag(nil as UUID?)
                            ForEach(routes.gamepads) { Text($0.name).tag(Optional($0.id)) }
                        }.disabled(routes.gamepadArmed)
                    } else {
                        Text(label("Pair your controller in macOS Bluetooth settings, then refresh devices here."))
                            .foregroundStyle(.secondary)
                    }
                    HStack {
                        Button(label(routes.gamepadArmed ? "Stop controller input" : "Enable controller input")) {
                            routes.setGamepadArmed(!routes.gamepadArmed)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(!routes.gamepadArmed && routes.selectedGamepad == nil)
                        Button(label("Refresh devices")) { routes.refreshGamepads() }.disabled(routes.gamepadArmed)
                    }
                    if !routes.gamepadArmed && routes.gamepadStatus != "Off" {
                        Label(label(routes.gamepadStatus), systemImage: "exclamationmark.circle")
                            .foregroundStyle(.primary).textSelection(.enabled)
                    }
                }
                .routePanel()
            } else {
                PocketHapticRoutePanel(routes: routes)
            }

            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Label(label(outputName), systemImage: "waveform").font(.headline)
                    Spacer()
                    Text(label("Output")).font(.caption).foregroundStyle(.secondary)
                }
                if armed {
                    Text(label("Rest a finger lightly on this trackpad while playing or testing."))
                        .font(.callout).foregroundStyle(.secondary)
                }
                HStack(spacing: 10) {
                    Text(label("Master level")).foregroundStyle(.secondary)
                    Slider(value: $master, in: 0...1).accessibilityLabel(label("Master level")).frame(maxWidth: 200)
                    Text("\(Int((master * 100).rounded()))%").monospacedDigit()
                }
                if master == 0 {
                    Label(label("Master level is zero. Raise it to feel a note."), systemImage: "speaker.slash")
                        .font(.callout)
                }
                Divider()
                reading("Last input", value: inputReading, recorded: signal.lastNote != nil)
                reading("Trackpad driver", value: driverReading, recorded: signal.driverAccepted && master > 0)
                if armed && signal.lastNote == nil {
                    Text(label(focus == .xbox ? "Press and release A, B, X or Y on the controller."
                                              : "Play a note from the paired phone."))
                        .font(.callout).foregroundStyle(.secondary)
                }
                HStack(spacing: 12) {
                    Button {
                        routes.testTrackpad(selectedInput)
                    } label: {
                        Label(label("Test trackpad"), systemImage: "waveform.path")
                    }
                    .disabled(!armed || signal.testState == .pending)
                    if !armed {
                        Text(label("Enable this input to test the trackpad.")).font(.callout).foregroundStyle(.secondary)
                    } else if signal.testState != .idle {
                        Text(testReading).font(.callout).textSelection(.enabled)
                    }
                }
                if signal.testState == .accepted || signal.testState == .unavailable {
                    Button(label("Open motor diagnostics"), action: openDiagnostics).buttonStyle(.link)
                }
            }.routePanel()
            HStack(spacing: 12) {
                Button(label("Stop both inputs")) { routes.stopAll() }
                    .disabled(!routes.pocketArmed && !routes.gamepadArmed)
                Spacer()
                Menu(label("Other connections")) {
                    Button(label("Play Setup"), action: openSetup)
                    Button(label("MIDI / Logic"), action: openMIDI)
                    Button(label("Open motor diagnostics"), action: openDiagnostics)
                }.fixedSize()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear { if !routes.gamepadArmed { routes.refreshGamepads() } }
    }

    private func sourceButton(_ source: LiveRouteFocus, _ title: String, _ icon: String, _ isOn: Bool) -> some View {
        Button {
            focus = source
        } label: {
            HStack(spacing: 8) {
                Image(systemName: icon).imageScale(.large)
                VStack(alignment: .leading, spacing: 3) {
                    Text(label(title)).font(.headline)
                    Text(label(isOn ? "Input enabled" : "Off")).font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                if focus == source { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.accentColor) }
            }
            .padding(10)
            .background(focus == source ? Color.accentColor.opacity(0.09) : Color.secondary.opacity(0.05),
                        in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(focus == source ? Color.accentColor : .secondary.opacity(0.3)) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(focus == source ? .isSelected : [])
    }

    private func reading(_ title: String, value: String, recorded: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: recorded ? "checkmark.circle.fill" : "circle")
                .foregroundStyle(recorded ? Color.accentColor : .secondary)
                .accessibilityHidden(true)
            Text(label(title)).font(.callout.bold())
            Spacer(minLength: 6)
            Text(value).font(.callout.monospacedDigit()).multilineTextAlignment(.trailing).textSelection(.enabled)
        }.accessibilityElement(children: .combine)
    }

    private var inputReading: String {
        guard let note = signal.lastNote else { return label(armed ? "Waiting for a note" : "Input off") }
        var parts = [String]()
        if let button = signal.lastButton { parts.append(button) }
        parts.append("MIDI \(note)")
        if let channel = signal.lastChannel { parts.append(label("Channel") + " \(channel)") }
        parts.append(label("Notes received") + " \(signal.inputCount)")
        return parts.joined(separator: " · ")
    }

    private var driverReading: String {
        if master == 0 { return label("Master muted") }
        if signal.driverAccepted { return label("Note output accepted this session") }
        return label(armed ? "Waiting for output" : "Idle")
    }

    private var testReading: String {
        label(signal.testState.messageKey)
    }
}

extension StudioRouteTestState {
    var messageKey: String {
        switch self {
        case .idle: return ""
        case .pending: return "Sending test pulse…"
        case .accepted: return "Driver accepted the test pulse."
        case .muted: return "Raise the master level to test."
        case .playing: return "Release the held notes, then test again."
        case .unavailable: return "Test pulse unavailable."
        }
    }
}

private extension View {
    func routePanel() -> some View {
        self.frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(Color.secondary.opacity(0.045), in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Color.secondary.opacity(0.22)) }
    }
}

@MainActor
struct PocketHapticRoutePanel: View {
    @ObservedObject var routes: StudioLiveRoutes
    @AppStorage("macStudioLanguage") private var language = "en"
    @State private var showPairing = false

    private func label(_ english: String) -> String { macStudioText(english, language: language) }

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Label(label("Pocket Studio phone input"), systemImage: "iphone").font(.headline)
            Text(label("Receive notes from the phone on this Mac.")).foregroundStyle(.secondary)
            Button(label(routes.pocketArmed ? "Stop Pocket input" : "Enable Pocket input")) {
                routes.setPocketArmed(!routes.pocketArmed)
            }.buttonStyle(.borderedProminent)
            if routes.pocketArmed || routes.pocketStatus != "Off" {
                Text(label(routes.pocketStatus)).textSelection(.enabled)
            }
            if routes.pocketArmed {
                Text(label("The Mac releases each Pocket note after 30 seconds.")).font(.caption).foregroundStyle(.secondary)
            }
            DisclosureGroup(label("Pair phone and Mac"), isExpanded: $showPairing) {
                VStack(alignment: .leading, spacing: 7) {
                    Text(label("1. Enable Pocket input here. On the same Wi-Fi, open Pocket Studio on the Mac in a browser with Web MIDI support."))
                    Text(label("2. On the Mac, open Mixer, connect MIDI, then expand “Pair with a MIDI receiver”. Choose “TIHULU Pocket Haptics” as the receiver output and create an invite."))
                    Text(label("3. On the phone, reply to the invite. Accept the reply on the Mac. In the phone’s Mixer, set the part you want to play to MIDI or Both and select “Paired MIDI receiver”. Keep the receiver open."))
                    Text(label("For camera or tilt, hold a note and map movement to Expression or Pitch Bend."))
                    if let url = URL(string: "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/") {
                        Link(label("Open Pocket Studio on this Mac"), destination: url)
                    }
                }.font(.callout).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 6)
            }
        }.routePanel()
    }
}
#endif
