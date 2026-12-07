#if os(macOS)
import SwiftUI

/// The controller owns the live session. Changing views must not release held notes.
@MainActor
struct LiveRoutesView: View {
    @EnvironmentObject private var studio: StudioController
    let openSetup: () -> Void
    let openMIDI: () -> Void

    var body: some View {
        LiveRouteControls(routes: studio.liveRoutes, openSetup: openSetup, openMIDI: openMIDI)
    }
}

@MainActor
private struct LiveRouteControls: View {
    @ObservedObject var routes: StudioLiveRoutes
    let openSetup: () -> Void
    let openMIDI: () -> Void
    @AppStorage("macStudioLanguage") private var language = "en"

    private func label(_ english: String) -> String {
        macStudioText(english, language: language)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(label("Live Routes")).font(.title2.bold())
            Text(label("Play the Mac’s Force Touch trackpad from either input, or use both together."))
                .foregroundStyle(.secondary)

            PocketHapticRoutePanel(routes: routes)

            GroupBox {
                VStack(alignment: .leading, spacing: 10) {
                    Picker(label("Controller"), selection: $routes.selectedGamepad) {
                        Text(label("Choose controller")).tag(nil as UUID?)
                        ForEach(routes.gamepads) { controller in
                            Text(controller.name).tag(Optional(controller.id))
                        }
                    }
                    .disabled(routes.gamepadArmed)
                    HStack {
                        Button(routes.gamepadArmed ? label("Stop controller input")
                                                  : label("Enable controller input")) {
                            routes.setGamepadArmed(!routes.gamepadArmed)
                        }
                        .disabled(!routes.gamepadArmed && routes.selectedGamepad == nil)
                        Button(label("Refresh devices")) { routes.refreshGamepads() }
                            .disabled(routes.gamepadArmed)
                    }
                    Text(label(routes.gamepadStatus)).font(.caption).textSelection(.enabled)
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(6)
            } label: {
                Label(label("Xbox / Game Controller"), systemImage: "gamecontroller")
            }

            HStack {
                Button(label("Stop both inputs")) { routes.stopAll() }
                    .disabled(!routes.gamepadArmed && !routes.pocketArmed)
                Spacer()
                Button(label("Play Setup"), action: openSetup)
                Button(label("MIDI / Logic"), action: openMIDI)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear { if !routes.gamepadArmed { routes.refreshGamepads() } }
    }
}
/// Shared controls for the same receiver in the route editor and the stage.
@MainActor
struct PocketHapticRoutePanel: View {
    @ObservedObject var routes: StudioLiveRoutes
    @AppStorage("macStudioLanguage") private var language = "en"
    @State private var showPairing = false

    private func label(_ english: String) -> String {
        macStudioText(english, language: language)
    }

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 10) {
                Text(label("Play Pocket Studio notes from your phone."))
                Button(routes.pocketArmed ? label("Stop Pocket input")
                                         : label("Enable Pocket input")) {
                    routes.setPocketArmed(!routes.pocketArmed)
                }
                Text(label(routes.pocketStatus)).font(.caption).textSelection(.enabled)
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
                    }
                    .font(.callout)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 6)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(6)
        } label: {
            Label("Pocket Studio", systemImage: "iphone")
        }
    }
}
#endif
