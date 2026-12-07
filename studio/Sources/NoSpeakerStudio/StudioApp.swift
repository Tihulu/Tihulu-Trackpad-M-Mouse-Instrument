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
    @Published var selection: StudioMode? = .performance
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
                Button(macStudioText("Open Mac Studio", language: studioLanguage)) { open(.macStudio) }
                Button(macStudioText("Open Live Routes", language: studioLanguage)) { open(.liveRoutes) }
                Divider()
                Button(macStudioText("Open Live Routes Window", language: studioLanguage)) { openWindow(id: "live-routes") }
                Button(macStudioText("Open Scale Piano", language: studioLanguage)) { open(.theory) }
                Button("Open Gamepad Studio") { PerformanceStudioWindow.open(.gamepad) }
                Button("Open Hand Studio") { PerformanceStudioWindow.open(.camera) }
                Divider()
                Button("Stop Playback") { studio.stopPlayback() }.keyboardShortcut(".", modifiers: .command)
                Divider()
                Button("Fit Window to Screen") { StudioWindowRecovery.fit() }
                Button("Copy Window Diagnostics") { StudioWindowRecovery.copyDiagnostics() }
            }
            CommandGroup(after: .appInfo) {
                Divider()
                Button("Panic Stop") { studio.panicStop() }.keyboardShortcut(.escape, modifiers: [])
            }
        }

        Window(macStudioText("Live Routes", language: studioLanguage), id: "live-routes") {
            ScrollView {
                LiveRoutesView(openSetup: { open(.mapping) }, openMIDI: { open(.midi) })
                    .environmentObject(studio)
                    .padding(20)
            }
            .frame(minWidth: 500, minHeight: 380)
            .toolbar {
                Button("Panic Stop") { studio.panicStop() }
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
