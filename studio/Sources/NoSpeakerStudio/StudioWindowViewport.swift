#if os(macOS)
import AppKit
import SwiftUI

/// The outer SwiftUI scene may extend beneath the title bar. The inner
/// hosting controller is laid out in the intersection of its native parent
/// and NSWindow.contentLayoutRect, in the same coordinate system.
/// No guessed toolbar height, window style mutation or resize feedback.
@MainActor
final class StudioViewportContainer: NSView {
    private var hostedView: NSView?
    private var layoutObservation: NSKeyValueObservation?

    func install(_ content: NSView) {
        precondition(hostedView == nil)
        hostedView = content
        content.identifier = NSUserInterfaceItemIdentifier("studio.layout.host")
        content.autoresizingMask = []
        addSubview(content)
        fitContent()
        needsLayout = true
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        layoutObservation = nil
        if let window {
            layoutObservation = window.observe(\.contentLayoutRect, options: [.new]) { [weak self] _, _ in
                Task { @MainActor [weak self] in self?.needsLayout = true }
            }
        }
        needsLayout = true
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        fitContent()
    }

    override func layout() {
        super.layout()
        fitContent()
    }

    private func fitContent() {
        guard let hostedView else { return }
        let available: NSRect
        if let window {
            let unobscured = convert(window.contentLayoutRect, from: nil)
            let overlap = bounds.intersection(unobscured)
            available = overlap.isNull ? .zero : overlap
        } else {
            available = bounds
        }
        if hostedView.frame != available { hostedView.frame = available }
    }
}

/// Keep a single hosting controller for the lifetime of the scene.
/// The stable StudioController is observed inside, not recreated during a
/// live resize or a published MIDI state change. Child controllers preserve
/// the AppKit responder chain and SwiftUI sheet presentation.
@MainActor
final class StudioViewportController: NSViewController {
    private let hosted: NSHostingController<AnyView>

    init(studio: StudioController, navigation: StudioNavigation, openRoutesWindow: @escaping () -> Void,
         showMainWindow: @escaping () -> Void) {
        let child = NSHostingController(rootView: AnyView(
            ContentView(navigation: navigation, routes: studio.liveRoutes, openRoutesWindow: openRoutesWindow,
                        showMainWindow: showMainWindow)
                .environmentObject(studio)
                .environmentObject(studio.sequencerDisplay)
        ))
        child.sizingOptions = []
        hosted = child
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Use init(studio:navigation:openRoutesWindow:)") }

    override func loadView() {
        let viewport = StudioViewportContainer(frame: .zero)
        viewport.identifier = NSUserInterfaceItemIdentifier("studio.layout.viewport")
        view = viewport
        addChild(hosted)
        viewport.install(hosted.view)
    }
}

struct StudioWindowViewport: NSViewControllerRepresentable {
    @Environment(\.openWindow) private var openWindow
    let studio: StudioController
    let navigation: StudioNavigation

    init(studio: StudioController, navigation: StudioNavigation) {
        self.studio = studio
        self.navigation = navigation
    }

    func makeNSViewController(context: Context) -> StudioViewportController {
        let open = openWindow
        return StudioViewportController(studio: studio, navigation: navigation,
                                        openRoutesWindow: { open(id: "live-routes") }, showMainWindow: { open(id: "studio") })
    }
    func updateNSViewController(_ controller: StudioViewportController, context: Context) {
        // The inner SwiftUI hierarchy observes the same scene-owned object.
    }
}

/// Passive native frame markers. They are never hit targets and publish no
/// state during a performance. Diagnostics read them only on demand.
private final class StudioLayoutMarkerView: NSView {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

struct StudioLayoutMarker: NSViewRepresentable {
    let name: String
    init(_ name: String) { self.name = name }
    func makeNSView(context: Context) -> NSView {
        let view = StudioLayoutMarkerView(frame: .zero)
        view.identifier = NSUserInterfaceItemIdentifier("studio.layout." + name)
        return view
    }
    func updateNSView(_ nsView: NSView, context: Context) {
        nsView.identifier = NSUserInterfaceItemIdentifier("studio.layout." + name)
    }
}

@MainActor
enum StudioLayoutGeometry {
    static func frames(in window: NSWindow) -> [String: NSRect] {
        var result: [String: NSRect] = [:]
        func visit(_ view: NSView) {
            if let key = view.identifier?.rawValue, key.hasPrefix("studio.layout."),
               !view.isHiddenOrHasHiddenAncestor {
                result[String(key.dropFirst("studio.layout.".count))] = view.convert(view.bounds, to: nil)
            }
            for child in view.subviews { visit(child) }
        }
        if let root = window.contentView { visit(root) }
        return result
    }

    static func contains(_ outer: NSRect, _ inner: NSRect) -> Bool {
        inner.width > 0 && inner.height > 0 &&
            outer.insetBy(dx: -1, dy: -1).contains(inner)
    }

    static func report(window: NSWindow) -> [String] {
        let safe = window.contentLayoutRect
        let actual = frames(in: window)
        var lines = actual.keys.sorted().map { key in
            let rect = actual[key] ?? .zero
            let state = key == "viewport" ? " native outer" : (contains(safe, rect) ? " inside" : " OUTSIDE")
            return key + ": " + NSStringFromRect(rect) + state
        }
        for (name, type) in titleButtons {
            if let button = window.standardWindowButton(type), !button.isHiddenOrHasHiddenAncestor {
                lines.append("titlebar-" + name + ": " + NSStringFromRect(button.convert(button.bounds, to: nil)))
            }
        }
        return lines
    }

    private static let titleButtons: [(String, NSWindow.ButtonType)] = [
        ("close", .closeButton), ("minimize", .miniaturizeButton), ("zoom", .zoomButton)
    ]

    private static func sameRect(_ lhs: NSRect, _ rhs: NSRect) -> Bool {
        !lhs.isNull && !rhs.isNull &&
            abs(lhs.minX - rhs.minX) <= 1 && abs(lhs.minY - rhs.minY) <= 1 &&
            abs(lhs.width - rhs.width) <= 1 && abs(lhs.height - rhs.height) <= 1
    }

    /// Check actual native marker positions, not just proposed SwiftUI sizes.
    static func issues(window: NSWindow, page: String, expectChord: Bool) -> [String] {
        let safe = window.contentLayoutRect
        let f = frames(in: window)
        let required = ["host", "home", "density", "transport", "transport-details", "stop", "panic", "page", "page-" + page] +
            (expectChord ? ["chords"] : [])
        var issues: [String] = []
        for name in required {
            guard let rect = f[name] else { issues.append("missing " + name); continue }
            if !contains(safe, rect) { issues.append("outside contentLayoutRect: " + name + " " + NSStringFromRect(rect)) }
        }
        if let host = f["host"] {
            for name in required where name != "host" {
                if let rect = f[name], !contains(host, rect) { issues.append("outside native host: " + name) }
            }
            if let viewport = f["viewport"] {
                if !sameRect(viewport.intersection(safe), host) {
                    issues.append("host does not fill native viewport/safe-area intersection")
                }
            } else {
                issues.append("missing native viewport marker")
            }
            for (name, type) in titleButtons {
                guard let button = window.standardWindowButton(type), !button.isHiddenOrHasHiddenAncestor else {
                    if name == "close" { issues.append("native close-button geometry unavailable") }
                    continue
                }
                let rect = button.convert(button.bounds, to: nil)
                if rect.width <= 0 || rect.height <= 0 {
                    issues.append("empty native title-bar button: " + name)
                } else {
                    let overlap = host.intersection(rect)
                    if !overlap.isNull && overlap.width > 1 && overlap.height > 1 {
                        issues.append("native host overlaps title-bar button: " + name)
                    }
                }
            }
        }
        if let pageRect = f["page"], pageRect.height < 120 { issues.append("page viewport below 120 pt") }
        if let header = f["transport"], let pageRect = f["page"], header.minY < pageRect.maxY - 1 {
            issues.append("transport overlaps page")
        }
        if let header = f["transport"], let stop = f["stop"], let panic = f["panic"],
           !contains(header, stop) || !contains(header, panic) { issues.append("Stop or Panic outside pinned transport") }
        if let home = f["home"], let density = f["density"], home.minY < density.maxY {
            issues.append("sidebar home overlaps density selector")
        }
        return issues
    }
}
#endif
