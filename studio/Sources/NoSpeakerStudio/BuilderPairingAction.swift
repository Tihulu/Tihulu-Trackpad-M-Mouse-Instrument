#if os(macOS)
import AppKit
import SwiftUI

/// A retained key-view-loop participant as recovery gives way to pairing.
struct BuilderPairingAction: NSViewRepresentable {
    let recoveryNotice: String?
    var pairTitle: String = "Set up browser pairing"
    let retry: () -> Void
    let pair: () -> Void

    final class Coordinator: NSObject {
        var action: () -> Void
        init(action: @escaping () -> Void) { self.action = action }
        @objc func activate(_ sender: NSButton) { action() }
    }

    private var action: () -> Void { recoveryNotice == nil ? pair : retry }
    func makeCoordinator() -> Coordinator { Coordinator(action: action) }

    func makeNSView(context: Context) -> NSButton {
        let button = NSButton(title: "", target: context.coordinator, action: #selector(Coordinator.activate(_:)))
        button.bezelStyle = .rounded
        return button
    }

    func updateNSView(_ button: NSButton, context: Context) {
        context.coordinator.action = action
        button.title = recoveryNotice == nil ? pairTitle : "Retry Builder output release"
        button.setAccessibilityHelp(recoveryNotice ?? "Prepare the selected device for a browser connection check.")
        button.isEnabled = context.environment.isEnabled
    }

    func sizeThatFits(_ proposal: ProposedViewSize, nsView: NSButton, context: Context) -> CGSize? {
        nsView.intrinsicContentSize
    }
}
#endif
