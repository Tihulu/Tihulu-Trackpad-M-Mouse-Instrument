import NoSpeakerCore

#if os(macOS)
import SwiftUI
import AppKit

@MainActor
final class PerformanceDisplayState<Value>: ObservableObject {
    @Published var value: Value

    init(_ value: Value) {
        self.value = value
    }
}

@MainActor
enum StudioWindowRecovery {
    static var window: NSWindow? {
        NSApp.windows.first { $0.isVisible && $0.title == "Tihulu Instrument" }
    }
    static func fit() {
        guard let window, !window.styleMask.contains(.fullScreen),
              let screen = window.screen ?? NSScreen.main else { return }
        window.setFrame(screen.visibleFrame.insetBy(dx: 8, dy: 8), display: true)
    }
    static func copyDiagnostics() {
        guard let window else { return }
        let sha = Bundle.main.object(forInfoDictionaryKey: "NoSpeakerBuildSHA") as? String ?? "unknown"
        let report = ([
            "Tihulu Instrument window layout",
            "Build: " + sha,
            "Frame: " + NSStringFromRect(window.frame),
            "Content layout: " + NSStringFromRect(window.contentLayoutRect),
            "Visible screen: " + (window.screen.map { NSStringFromRect($0.visibleFrame) } ?? "unknown"),
            "Full screen: " + String(window.styleMask.contains(.fullScreen)),
            "Full size content: " + String(window.styleMask.contains(.fullSizeContentView)),
            "Actual native markers (window coordinates):"
        ] + StudioLayoutGeometry.report(window: window)).joined(separator: "\n")
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(report, forType: .string)
    }
}

@MainActor
final class StudioNavigation: ObservableObject {
    @Published var selection: StudioMode? = .mapping
    @Published var playRoom: PlayStudio?
    @Published var drumDraft = DrumDraft()
    @Published var nativeDestination: NativePlayDestinationRequest?
    let studioWindows = NativePlayStudioWindows()
    @Published var macSection: MacStudioSection = .surfaces
    @Published var midiDirection: MIDIRouteDirection = .receive
    @Published var routeFocus: LiveRouteFocus = .xbox
    @Published private(set) var motorDiagnosticsRequest = UUID()

    func openMotorDiagnostics() {
        motorDiagnosticsRequest = UUID()
        selection = .diagnostics
    }
}

@main
struct NoSpeakerStudioApp: App {
    @Environment(\.openWindow) private var openWindow
    @StateObject private var navigation = StudioNavigation()
    @AppStorage("macStudioLanguage") private var studioLanguage = "en"
    @StateObject private var studio = StudioController()

    var body: some Scene {
        Window("Tihulu Instrument", id: "studio") {
            StudioWindowViewport(studio: studio, navigation: navigation)
                .frame(minWidth: 900, minHeight: 560)
                .ignoresSafeArea()
        }
        .windowStyle(.titleBar)
        .defaultSize(width: 1120, height: 760)
        .windowResizability(.contentMinSize)
        .commands {
            CommandMenu("Studio") {
                Button(macStudioText("Play Setup", language: studioLanguage)) { navigation.nativeDestination = .init(.library); open(.mapping) }
                Button(macStudioText("Performance", language: studioLanguage)) { open(.performance) }
                Button(macStudioText("Open Stage", language: studioLanguage)) {
                    navigation.macSection = .stage
                    open(.macStudio)
                }
                Button(macStudioText("Open Mac Studio", language: studioLanguage)) {
                    navigation.macSection = .surfaces
                    open(.macStudio)
                }
                Button(macStudioText("Open Live Routes", language: studioLanguage)) { open(.liveRoutes) }
                Divider()
                Button(macStudioText("Open Live Routes Window", language: studioLanguage)) { openWindow(id: "live-routes") }
                Menu(macStudioText("Instrument windows", language: studioLanguage)) {
                    ForEach(PlayStudio.allCases) { room in
                        Button(room.rawValue) {
                            navigation.studioWindows.open(room, studio: studio, navigation: navigation,
                                                         showMain: { openWindow(id: "studio") })
                        }
                    }
                }
                Button(macStudioText("Open Scale Piano", language: studioLanguage)) { navigation.nativeDestination = .init(.instrument(.scale)); open(.mapping) }
                Button(macStudioText("Open Gamepad Studio", language: studioLanguage)) { PerformanceStudioWindow.open(.gamepad) }
                Button(macStudioText("Open Hand Studio", language: studioLanguage)) { PerformanceStudioWindow.open(.camera) }
                Divider()
                Button(macStudioText("Stop Playback", language: studioLanguage)) { studio.stopPlayback() }.keyboardShortcut(".", modifiers: .command)
                Divider()
                Button(macStudioText("Fit Window to Screen", language: studioLanguage)) { StudioWindowRecovery.fit() }
                Button(macStudioText("Copy Window Diagnostics", language: studioLanguage)) { StudioWindowRecovery.copyDiagnostics() }
            }
            CommandGroup(after: .appInfo) {
                Divider()
                Button(macStudioText("Panic Stop", language: studioLanguage)) { studio.panicStop() }.keyboardShortcut(.escape, modifiers: [])
            }
        }

        Window(macStudioText("Live Routes", language: studioLanguage), id: "live-routes") {
            ScrollView {
                LiveRoutesView(openSetup: { open(.mapping) }, openMIDI: { navigation.midiDirection = .receive; open(.midi) }, openDiagnostics: { navigation.openMotorDiagnostics(); openWindow(id: "studio") },
                               focus: $navigation.routeFocus)
                    .environmentObject(studio)
                    .padding(20)
            }
            .frame(minWidth: 500, minHeight: 380)
            .toolbar {
                Button(macStudioText("Panic Stop", language: studioLanguage)) { studio.panicStop() }
            }
        }
        .defaultSize(width: 640, height: 580)
        .windowResizability(.contentMinSize)
    }

    private func open(_ destination: StudioMode) {
        navigation.selection = destination
        openWindow(id: "studio")
    }
}
#else
import Foundation

@main
struct NoSpeakerStudioApp {
    static func main() {
        print("Tihulu Instrument requires macOS. The shared NoSpeakerCore package remains available for tests and tooling.")
    }
}
#endif
