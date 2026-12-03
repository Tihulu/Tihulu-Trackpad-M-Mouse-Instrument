import AppKit
import SwiftUI

// Host the shipped SwiftUI control. Only the two output callbacks are synthetic.
@MainActor private final class Probe: ObservableObject {
    @Published var notice: String? = "MIDI note release failed"
    var retries = 0
    var pairings = 0
    var hasFocus = false
}

private struct Fixture: View {
    @ObservedObject var probe: Probe
    @FocusState private var actionFocused: Bool

    var body: some View {
        VStack {
            Button("Other control") {}
            BuilderPairingAction(recoveryNotice: probe.notice, retry: {
                probe.retries += 1
                if probe.retries == 2 { probe.notice = nil }
            }, pair: { probe.pairings += 1 })
            .focused($actionFocused)
            .onChange(of: actionFocused) { probe.hasFocus = $0 }
        }
        .padding()
        .onAppear { DispatchQueue.main.async { actionFocused = true } }
    }
}

@main private struct PairingFocusAudit {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let probe = Probe()
        let window = NSWindow(contentViewController: NSHostingController(rootView: Fixture(probe: probe)))
        window.setContentSize(NSSize(width: 360, height: 160))
        window.makeKeyAndOrderFront(nil)
        app.activate(ignoringOtherApps: true)

        func settle() {
            RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.3))
            window.contentView?.layoutSubtreeIfNeeded()
        }
        func pressSpace() {
            for type in [NSEvent.EventType.keyDown, .keyUp] {
                guard let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [],
                    timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                    context: nil, characters: " ", charactersIgnoringModifiers: " ", isARepeat: false,
                    keyCode: 49) else { fatalError("Could not construct local key event") }
                window.sendEvent(event)
            }
            settle()
        }
        func check(_ condition: Bool, _ label: String) {
            guard condition else {
                print("FAIL " + label + " retries=\\(probe.retries) pairings=\\(probe.pairings) focused=\\(probe.hasFocus)")
                exit(1)
            }
            print("PASS " + label)
        }
        settle()
        check(window.isKeyWindow && probe.hasFocus, "retry receives keyboard focus")
        pressSpace()
        check(probe.retries == 1 && probe.pairings == 0 && probe.hasFocus, "failed retry keeps focus")
        pressSpace()
        check(probe.retries == 2 && probe.notice == nil && probe.pairings == 0 && probe.hasFocus,
              "successful retry keeps focus without starting pairing")
        pressSpace()
        check(probe.retries == 2 && probe.pairings == 1, "next Space explicitly sets up pairing")
    }
}
