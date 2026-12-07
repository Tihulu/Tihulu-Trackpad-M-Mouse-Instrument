#if os(macOS) && DEBUG
import AppKit
@preconcurrency import WebKit

@MainActor
enum MacStudioWindowAudit {
    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    static func capture(window: NSWindow, at destination: URL) throws {
        guard let view = window.contentView else { throw Failure(message: "Missing native content view") }
        view.layoutSubtreeIfNeeded()
        window.displayIfNeeded()
        let rect = view.convert(window.contentLayoutRect, from: nil).intersection(view.bounds)
        guard let bitmap = view.bitmapImageRepForCachingDisplay(in: rect) else {
            throw Failure(message: "Could not snapshot native content")
        }
        view.cacheDisplay(in: rect, to: bitmap)
        guard bitmap.pixelsWide >= 800, bitmap.pixelsHigh >= 450,
              let data = bitmap.representation(using: .png, properties: [:]), data.count > 8000 else {
            throw Failure(message: "Native snapshot was empty or too small")
        }
        try data.write(to: destination, options: .atomic)
    }

    /// Check the actual AppKit-backed rectangles and the two bundled, idle WebKit documents.
    static func checkStage(window: NSWindow) async throws {
        let frames = StudioLayoutGeometry.frames(in: window)
        guard let page = frames["page"], let hand = frames["stage-hand"], let gamepad = frames["stage-gamepad"],
              let pocket = frames["stage-pocket"], let scale = frames["stage-scale"],
              [hand, gamepad, pocket, scale].allSatisfy({ StudioLayoutGeometry.contains(page, $0) }),
              hand.maxX <= gamepad.minX + 1, pocket.maxX <= scale.minX + 1,
              hand.minY >= pocket.maxY - 1, gamepad.minY >= scale.maxY - 1 else {
            throw Failure(message: "Stage panes missing, overlapping or outside the native viewport")
        }
        for _ in 0..<100 {
            let documents = window.contentView.map { webViews(in: $0) } ?? []
            let required = Set(["/gesture/index.html", "/gamepad-studio/index.html"])
            let loaded = Set(documents.compactMap { webView -> String? in
                guard !webView.isLoading, webView.title?.isEmpty == false else { return nil }
                return webView.url?.path
            })
            if required.isSubset(of: loaded) {
                guard documents.allSatisfy({ $0.cameraCaptureState == .none && $0.microphoneCaptureState == .none }) else {
                    throw Failure(message: "Stage opened with media capture active")
                }
                return
            }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw Failure(message: "Bundled Hand Studio and Gamepad Studio did not finish loading")
    }

    private static func webViews(in root: NSView) -> [WKWebView] {
        if let webView = root as? WKWebView { return [webView] }
        return root.subviews.flatMap { webViews(in: $0) }
    }
}
#endif
