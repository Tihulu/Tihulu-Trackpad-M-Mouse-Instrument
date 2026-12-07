// SPDX-License-Identifier: AGPL-3.0-or-later
import AppKit
import NoSpeakerCore
import NoSpeakerMac

/// This adapter is compiled in the original NoSpeakerStudio module. Its controller,
/// instrument views, Touch Bar, MIDI routing and sensors are the pinned Mac implementation.
@MainActor
final class MacStudioDeviceEditor: NSObject, NSWindowDelegate {
    static let shared = MacStudioDeviceEditor()
    static var initialMode: StudioMode? = .touch
    static var initialSurface: TouchSurfaceSelection = .trackpad
    private var window: NSWindow?
    private var controller: StudioController?
    private var keyMonitor: Any?

    func open(section: Int32) -> Bool {
        guard (0...4).contains(section) else { return false }
        close()
        Self.initialMode = section == 2 ? .midiHelper : section >= 3 ? .touchBar : .touch
        Self.initialSurface = section == 1 ? .magicMouse : .trackpad
        let studio = StudioController()
        let view = StudioViewportController(studio: studio)
        let editor = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        editor.title = "Tihulu Instrument"
        editor.setContentSize(NSSize(width: 1120, height: 760))
        editor.minSize = NSSize(width: 900, height: 560)
        editor.isReleasedWhenClosed = false
        editor.delegate = self
        controller = studio
        window = editor
        editor.contentViewController = view
        editor.center()
        editor.makeKeyAndOrderFront(nil)
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak editor, weak studio] event in
            guard event.window === editor else { return event }
            if event.keyCode == 53 { studio?.panicStop(); return nil }
            if event.modifierFlags.contains(.command), event.charactersIgnoringModifiers == "." {
                studio?.stopPlayback()
                return nil
            }
            return event
        }
        studio.installTouchBar(force: true)
        return true
    }
    func close() { window?.close() }
    func windowWillClose(_ notification: Notification) {
        if let keyMonitor { NSEvent.removeMonitor(keyMonitor) }
        keyMonitor = nil
        controller?.panicStop()
        window?.contentViewController = nil
        controller = nil
        window = nil
        NSApp.touchBar = nil
    }
}
@_cdecl("tihulu_mac_open_device_editor")
@MainActor public func tihuluOpenDeviceEditor(_ section: Int32) -> Int32 {
    MacStudioDeviceEditor.shared.open(section: section) ? 1 : 0
}
@_cdecl("tihulu_mac_close_device_editor")
@MainActor public func tihuluCloseDeviceEditor() { MacStudioDeviceEditor.shared.close() }
