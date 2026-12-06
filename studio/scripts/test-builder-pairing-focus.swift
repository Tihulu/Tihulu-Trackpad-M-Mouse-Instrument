import AppKit
import Darwin
import SwiftUI

// Host the shipped SwiftUI control. Only the two output callbacks are synthetic.
@MainActor private final class Probe: ObservableObject {
    @Published var notice: String? = "MIDI note release failed"
    @Published var pairTitle = "Set up browser pairing"
    var retries = 0
    var pairings = 0
}

private struct Fixture: View {
    @ObservedObject var probe: Probe

    var body: some View {
        VStack {
            Button("Other control") {}
            BuilderPairingAction(recoveryNotice: probe.notice, pairTitle: probe.pairTitle, retry: {
                probe.retries += 1
                if probe.retries == 2 { probe.notice = nil }
            }, pair: { probe.pairings += 1 })
        }
        .padding()
    }
}

@main @MainActor private final class PairingFocusAudit: NSObject, NSApplicationDelegate {
    static func main() {
        let app = NSApplication.shared
        let audit = PairingFocusAudit()
        app.delegate = audit
        app.setActivationPolicy(.regular)
        alarm(35)
        withExtendedLifetime(audit) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        Task { await run() }
    }

    private func run() async {
        let probe = Probe()
        let window = NSWindow(contentViewController: NSHostingController(rootView: Fixture(probe: probe)))
        window.setContentSize(NSSize(width: 360, height: 160))
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        func waitUntil(_ condition: () -> Bool) async -> Bool {
            for _ in 0..<100 {
                if condition() { return true }
                try? await Task.sleep(for: .milliseconds(50))
            }
            return condition()
        }
        func pressSpace() async {
            for type in [NSEvent.EventType.keyDown, .keyUp] {
                guard let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [],
                    timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                    context: nil, characters: " ", charactersIgnoringModifiers: " ", isARepeat: false,
                    keyCode: 49) else { fatalError("Could not construct local key event") }
                NSApp.postEvent(event, atStart: false)
            }
            try? await Task.sleep(for: .milliseconds(300))
        }
        func check(_ condition: Bool, _ label: String) {
            guard condition else {
                print("FAIL", label, "retries", probe.retries, "pairings", probe.pairings,
                      "key window", window.isKeyWindow,
                      "app active", NSApp.isActive, "responder", String(describing: window.firstResponder))
                exit(1)
            }
            print("PASS " + label)
        }
        check(await waitUntil { window.isKeyWindow && NSApp.isActive }, "fixture window is active")
        window.contentView?.layoutSubtreeIfNeeded()
        func findButton(in view: NSView?, title: String) -> NSButton? {
            guard let view else { return nil }
            if let button = view as? NSButton, button.title == title { return button }
            for child in view.subviews {
                if let button = findButton(in: child, title: title) { return button }
            }
            return nil
        }
        let retryTitle = "Retry Builder output release"
        check(await waitUntil { findButton(in: window.contentView, title: retryTitle) != nil },
              "retry appears in the native window")
        guard let button = findButton(in: window.contentView, title: retryTitle) else { exit(1) }
        let frame = button.convert(button.bounds, to: nil)
        check(!frame.isEmpty && window.contentLayoutRect.contains(frame) && !button.isHiddenOrHasHiddenAncestor &&
              button.accessibilityHelp() == probe.notice, "visible retry exposes the actual recovery reason")
        check(window.makeFirstResponder(button) && window.firstResponder === button, "retry receives keyboard focus")
        await pressSpace()
        check(probe.retries == 1 && probe.pairings == 0 && window.firstResponder === button, "failed retry keeps focus")
        await pressSpace()
        check(probe.retries == 2 && probe.notice == nil && probe.pairings == 0 &&
              button.title == "Set up browser pairing" && window.firstResponder === button,
              "successful retry keeps focus without starting pairing")
        await pressSpace()
        check(probe.retries == 2 && probe.pairings == 1, "next Space explicitly sets up pairing")
        probe.pairTitle = "Continue with current assignment"
        check(await waitUntil { button.title == probe.pairTitle && window.firstResponder === button },
              "contextual next-action label retains the native focused control")
        await pressSpace()
        check(probe.retries == 2 && probe.pairings == 2,
              "contextual next action preserves the explicit pairing callback")
        NSApp.terminate(nil)
    }
}
