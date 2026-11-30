import NoSpeakerCore

#if os(macOS)
import SwiftUI

@MainActor
final class PerformanceDisplayState<Value>: ObservableObject {
    @Published var value: Value

    init(_ value: Value) {
        self.value = value
    }
}

@main
struct NoSpeakerStudioApp: App {
    @StateObject private var studio = StudioController()

    var body: some Scene {
        Window("Tihulu Instrument", id: "studio") {
            ContentView()
                .environmentObject(studio)
                .environmentObject(studio.touchDisplay)
                .environmentObject(studio.helperDisplay)
                .environmentObject(studio.sequencerDisplay)
                .frame(minWidth: 1_080, minHeight: 700)
        }
        .windowStyle(.titleBar)
        .commands {
            CommandGroup(after: .appInfo) {
                Divider()
                Button("Panic Stop") { studio.panicStop() }.keyboardShortcut(.escape, modifiers: [])
            }
        }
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
