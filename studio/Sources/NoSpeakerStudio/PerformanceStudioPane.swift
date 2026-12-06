#if os(macOS)
import SwiftUI
import AppKit

/// The sidebar and detached window reparent the same WebKit document.
struct PerformanceStudioPane: NSViewRepresentable {
    let studio: PerformanceStudio
    func makeNSView(context: Context) -> PerformanceStudioDock {
        PerformanceStudioDock(studio: studio)
    }
    func updateNSView(_ view: PerformanceStudioDock, context: Context) {}
    static func dismantleNSView(_ view: PerformanceStudioDock, coordinator: ()) {
        view.leave()
    }
}

@MainActor
final class PerformanceStudioDock: NSView {
    let viewport = NSView()
    private let status = NSTextField(wrappingLabelWithString: "")
    private let separate = NSButton()
    private let returnHere = NSButton()
    private let background = NSButton(checkboxWithTitle: "Keep playing in background", target: nil, action: nil)
    private let studio: PerformanceStudio
    private var session: PerformanceStudioWindow?

    init(studio: PerformanceStudio) {
        self.studio = studio
        super.init(frame: .zero)
        separate.title = "Open in Separate Window"
        separate.target = self
        separate.action = #selector(openWindow)
        returnHere.title = "Move Back Here"
        returnHere.target = self
        returnHere.action = #selector(bringBack)
        background.target = self
        background.action = #selector(changeBackgroundPlayback(_:))
        background.toolTip = "Keep this studio playing while using other panes or apps."
        let heading = NSTextField(labelWithString: studio == .gamepad ? "Xbox Studio" : "Camera Studio")
        heading.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .semibold)
        let bar = NSStackView(views: [heading, NSView(), separate, returnHere])
        bar.orientation = .horizontal
        bar.alignment = .centerY
        status.alignment = .center
        status.textColor = .secondaryLabelColor
        for item in [bar, background, viewport, status] as [NSView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            addSubview(item)
        }
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 12),
            bar.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -12),
            bar.topAnchor.constraint(equalTo: topAnchor, constant: 8),
            background.leadingAnchor.constraint(equalTo: bar.leadingAnchor),
            background.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 4),
            viewport.topAnchor.constraint(equalTo: background.bottomAnchor, constant: 6),
            viewport.leadingAnchor.constraint(equalTo: leadingAnchor),
            viewport.trailingAnchor.constraint(equalTo: trailingAnchor),
            viewport.bottomAnchor.constraint(equalTo: bottomAnchor),
            status.centerXAnchor.constraint(equalTo: viewport.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: viewport.centerYAnchor),
            status.widthAnchor.constraint(lessThanOrEqualTo: viewport.widthAnchor, multiplier: 0.85)
        ])
        let owner = PerformanceStudioWindow.session(for: studio)
        session = owner
        owner.attach(self)
    }
    required init?(coder: NSCoder) { nil }
    func showDetached(_ detached: Bool) {
        status.stringValue = studio == .camera
            ? "Camera Studio is in its own window. Use Keep visible there to watch the camera while playing."
            : "Xbox Studio is in its own window."
        status.isHidden = !detached
        returnHere.isHidden = !detached
        separate.title = detached ? "Show Studio Window" : "Open in Separate Window"
    }
    func showBackgroundPlayback(_ enabled: Bool) { background.state = enabled ? .on : .off }
    @objc private func changeBackgroundPlayback(_ sender: NSButton) { session?.setBackgroundPlayback(sender.state == .on) }
    @objc private func openWindow() { PerformanceStudioWindow.open(studio) }
    @objc private func bringBack() { session?.embed(in: self) }
    func leave() {
        session?.leave(self)
        session = nil
    }
}
#endif
