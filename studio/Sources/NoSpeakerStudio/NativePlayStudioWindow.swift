#if os(macOS)
import AppKit
import SwiftUI
import NoSpeakerCore

private struct NativeStudioShowsHeadingKey: EnvironmentKey {
    static let defaultValue = true
}

extension EnvironmentValues {
    var nativeStudioShowsHeading: Bool {
        get { self[NativeStudioShowsHeadingKey.self] }
        set { self[NativeStudioShowsHeadingKey.self] = newValue }
    }
}

enum NativePlayDestination {
    case library, instrument(PlayStudio)
    case builder(BuilderSetupDevice?, BuilderWorkspaceSection, String?)
    case keyboard, drums, xbox
}

struct NativePlayDestinationRequest {
    let id = UUID()
    let destination: NativePlayDestination
    init(_ destination: NativePlayDestination) { self.destination = destination }
}

/// A card, a Stage pane and a detached window use the same native instrument.
@MainActor
struct NativePlayStudioRoom: View {
    let room: PlayStudio
    @Binding var drumDraft: DrumDraft
    let destination: (NativePlayDestination) -> Void
    @AppStorage("macStudioLanguage") private var language = "en"

    var body: some View {
        switch room {
        case .gamepad, .hand:
            NativeInputStudio(room: room, back: { destination(.library) }, edit: {
                if room == .hand { destination(.builder(nil, .assignments, "builder-air-motion")) }
                else { destination(.builder(.gamepad, .assignments, "builder-gamepad-map")) }
            }, hapticRoute: { destination(.xbox) })
            .id(room)
        case .pocket:
            PocketSwiftStudioView(drumDraft: $drumDraft, back: { destination(.library) },
                                  edit: { destination(.builder($0, .device, nil)) },
                                  fullInstrument: { PerformanceStudioWindow.open(.pocket) },
                                  fullMIDIPanel: { PerformanceStudioWindow.openPocketMIDIPanel() },
                                  openDrumEditor: { destination(.drums) })
        case .scale:
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    StudioRoomHeading(room: .scale, language: language, goBack: { destination(.library) })
                    NativeScaleStudioView(openEditor: { destination(.keyboard) })
                    Button(macStudioText("Full Scale Piano", language: language)) { PerformanceStudioWindow.open(.scale) }
                }.padding(16)
            }
        }
    }
}

@MainActor
private struct NativePlayWindowContent: View {
    let room: PlayStudio
    @ObservedObject var navigation: StudioNavigation
    let showMain: () -> Void
    @EnvironmentObject private var studio: StudioController
    @AppStorage("macStudioLanguage") private var language = "en"

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Button { navigate(.library) } label: {
                    Label(macStudioText("Play Setup", language: language), systemImage: "rectangle.grid.2x2")
                }.buttonStyle(.link)
                Spacer()
                Button(macStudioText("Panic Stop", language: language)) { studio.panicStop() }
            }.padding(.horizontal, 16).padding(.vertical, 8)
            Divider()
            NativePlayStudioRoom(room: room, drumDraft: $navigation.drumDraft, destination: navigate)
                .environment(\.nativeStudioShowsHeading, false)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(StudioLayoutMarker("native-window-" + String(describing: room)))
    }

    private func navigate(_ destination: NativePlayDestination) {
        navigation.nativeDestination = .init(destination)
        showMain()
    }
}

/// There is only one detachable native editor for each instrument. Focus and
/// minimize never start or stop an input. Playback is shared with the Stage.
@MainActor
final class NativePlayStudioWindows: NSObject, ObservableObject, NSWindowDelegate {
    @Published private(set) var openRooms: Set<PlayStudio> = []
    private var windows: [PlayStudio: NSWindow] = [:]
    private weak var studio: StudioController?

    override init() {
        super.init()
        NotificationCenter.default.addObserver(self, selector: #selector(applicationWillTerminate),
                                               name: NSApplication.willTerminateNotification, object: nil)
    }

    private var mainWindowExists: Bool {
        NSApp.windows.contains { $0.title == "Tihulu Instrument" && ($0.isVisible || $0.isMiniaturized) }
    }

    @objc private func applicationWillTerminate() {
        if !mainWindowExists { studio?.stopPlayWorkspaceInputs() }
    }

    func window(for room: PlayStudio) -> NSWindow? { windows[room] }

    func open(_ room: PlayStudio, studio: StudioController, navigation: StudioNavigation,
              showMain: @escaping () -> Void) {
        if let window = windows[room] {
            if window.isMiniaturized { window.deminiaturize(nil) }
            window.makeKeyAndOrderFront(nil)
            return
        }
        self.studio = studio
        let content = NativePlayWindowContent(room: room, navigation: navigation, showMain: showMain)
            .environmentObject(studio)
            .environmentObject(studio.sequencerDisplay)
        let host = NSHostingController(rootView: content)
        host.sizingOptions = []
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 640, height: 580),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        let name = "Tihulu-Native-" + String(describing: room)
        window.title = room.rawValue
        window.identifier = NSUserInterfaceItemIdentifier(name)
        window.contentMinSize = NSSize(width: 440, height: 320)
        window.contentViewController = host
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.delegate = self
        if !window.setFrameUsingName(name) {
            window.center()
            if let other = NSApp.keyWindow {
                _ = window.cascadeTopLeft(from: NSPoint(x: other.frame.minX, y: other.frame.maxY))
            }
        }
        window.setFrameAutosaveName(name)
        windows[room] = window
        openRooms.insert(room)
        window.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ notification: Notification) {
        guard let window = notification.object as? NSWindow,
              let room = windows.first(where: { $0.value === window })?.key else { return }
        windows.removeValue(forKey: room)
        openRooms.remove(room)
        // Dropping the view retires this editor's keyboard/pointer gestures.
        // Remote, camera, controller and sequencer sessions belong to the workspace.
        window.contentViewController = nil
        if windows.isEmpty, !mainWindowExists {
            studio?.stopPlayWorkspaceInputs()
        }
    }
}

extension StudioController {
    /// On final workspace close, stop hardware and finish any pending MIDI releases.
    func stopPlayWorkspaceInputs() {
        if nativeHand.run != nil || nativeHand.hasPendingCleanup { nativeHand.stop() }
        if nativeGamepad.run != nil || nativeGamepad.hasPendingCleanup { nativeGamepad.stop() }
        stopPocketDrums()
        stopInstrumentPatch()
        stopLiveSequence()
    }
}
#endif
