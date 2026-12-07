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
        // AppKit draws its container background at the window level. Preserve that
        // background when exporting the content so dark/light viewers see the same UI.
        guard let image = bitmap.cgImage, image.width >= 800, image.height >= 450,
              let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: image.width, height: image.height,
                                      bitsPerComponent: 8, bytesPerRow: 0, space: space,
                                      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else {
            throw Failure(message: "Could not prepare native screenshot")
        }
        let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        window.effectiveAppearance.performAsCurrentDrawingAppearance {
            context.setFillColor(NSColor.windowBackgroundColor.cgColor)
            context.fill(bounds)
        }
        context.draw(image, in: bounds)
        guard let opaque = context.makeImage(),
              let data = NSBitmapImageRep(cgImage: opaque).representation(using: .png, properties: [:]),
              data.count > 8000 else { throw Failure(message: "Native snapshot was empty or too small") }
        try data.write(to: destination, options: .atomic)
    }

    /// Exercise the layout preference used by the Stage picker. Both live WK
    /// pages must retain their view and document across every focus transition.
    static func checkStage(window: NSWindow, directory: URL) async throws {
        let defaults = UserDefaults.standard
        let viewKey = PerformanceStagePresentation.preference
        let columnsKey = PerformanceStagePresentation.columnsPreference
        let rowsKey = PerformanceStagePresentation.rowsPreference
        let instrumentsKey = PerformanceStageInstrumentSet.preference
        let saved = [viewKey, columnsKey, rowsKey, instrumentsKey].map { ($0, defaults.object(forKey: $0)) }
        defer {
            for (key, value) in saved {
                if let value { defaults.set(value, forKey: key) }
                else { defaults.removeObject(forKey: key) }
            }
        }

        defaults.set(PerformanceStageInstrumentSet.classic.rawValue, forKey: instrumentsKey)
        defaults.set(PerformanceStagePresentation.grid.rawValue, forKey: viewKey)
        let players = try await loadedPlayers(in: window)
        let original = try gridFrames(window: window)
        var originalDocuments: [ObjectIdentifier: String] = [:]
        for player in players {
            originalDocuments[ObjectIdentifier(player)] = try await markDocument(in: player)
        }
        defaults.set(0.43, forKey: columnsKey)
        defaults.set(0.61, forKey: rowsKey)
        try await waitUntil(window: window, failure: "Saved Stage split sizes did not apply") { frames in
            guard let hand = frames["stage-hand"], let viewport = frames["stage-viewport"] else { return false }
            return abs(hand.width - (viewport.width - 10) * 0.43) <= 2 &&
                   abs(hand.height - (viewport.height - 10) * 0.61) <= 2
        }
        let resized = try gridFrames(window: window)

        for view in PerformanceStagePresentation.allCases where view != .grid {
            defaults.set(view.rawValue, forKey: viewKey)
            try await waitUntil(window: window, failure: "Stage did not expand " + view.rawValue) { frames in
                guard let target = frames["stage-" + view.rawValue], let viewport = frames["stage-viewport"] else { return false }
                return sameRect(target, viewport)
            }
            try await verifyPlayers(in: window, expected: originalDocuments, focus: view.rawValue)
            if view == .pocket {
                try capture(window: window, at: directory.appendingPathComponent("performance-stage-focused.png"))
            }
        }
        defaults.set(PerformanceStagePresentation.grid.rawValue, forKey: viewKey)
        try await waitUntil(window: window, failure: "Restoring all four lost the saved split sizes") { frames in
            resized.allSatisfy { key, value in frames[key].map { sameRect($0, value) } == true }
        }
        try await verifyPlayers(in: window, expected: originalDocuments, focus: "grid")

        defaults.set(PerformanceStageInstrumentSet.native.rawValue, forKey: instrumentsKey)
        let rooms = ["hand", "gamepad", "pocket", "scale"]
        try await waitUntil(window: window, failure: "The four Swift instruments did not occupy their Stage panes") { frames in
            let visibleStarts = ["hand", "gamepad"].allSatisfy { room in
                guard let pane = resized["stage-" + room], let control = frames["native-stage-start-" + room] else { return false }
                return StudioLayoutGeometry.contains(pane, control)
            }
            return visibleStarts && rooms.allSatisfy { room in
                guard let pane = resized["stage-" + room], let instrument = frames["native-stage-" + room] else { return false }
                return StudioLayoutGeometry.contains(pane, instrument)
            }
        }
        try capture(window: window, at: directory.appendingPathComponent("performance-stage-native.png"))
        for room in rooms {
            defaults.set(room, forKey: viewKey)
            try await waitUntil(window: window, failure: "Swift Stage did not focus " + room) { frames in
                guard let pane = frames["stage-" + room], let viewport = frames["stage-viewport"],
                      let instrument = frames["native-stage-" + room] else { return false }
                return sameRect(pane, viewport) && StudioLayoutGeometry.contains(pane, instrument)
            }
        }
        defaults.set(PerformanceStageInstrumentSet.classic.rawValue, forKey: instrumentsKey)
        defaults.set(PerformanceStagePresentation.grid.rawValue, forKey: viewKey)
        try await waitUntil(window: window, failure: "Classic Stage did not restore its grid") { frames in
            resized.allSatisfy { key, frame in frames[key].map { sameRect($0, frame) } == true }
        }
        _ = try await loadedPlayers(in: window)
        try await verifyPlayers(in: window, expected: originalDocuments, focus: "return from Swift instruments")

        // Return to the original presentation before the main audit records its screenshot.
        for (key, value) in saved where key == columnsKey || key == rowsKey {
            if let value { defaults.set(value, forKey: key) }
            else { defaults.removeObject(forKey: key) }
        }
        try await waitUntil(window: window, failure: "Stage did not restore its initial geometry") { frames in
            original.allSatisfy { key, value in frames[key].map { sameRect($0, value) } == true }
        }
    }

    private static func sameRect(_ a: CGRect, _ b: CGRect) -> Bool {
        abs(a.minX - b.minX) <= 1 && abs(a.minY - b.minY) <= 1 &&
        abs(a.width - b.width) <= 1 && abs(a.height - b.height) <= 1
    }

    private static func waitUntil(window: NSWindow, failure: String,
                                  satisfied: ([String: NSRect]) -> Bool) async throws {
        for _ in 0..<60 {
            window.contentView?.layoutSubtreeIfNeeded()
            if satisfied(StudioLayoutGeometry.frames(in: window)) { return }
            try await Task.sleep(for: .milliseconds(50))
        }
        throw Failure(message: failure)
    }

    private static func gridFrames(window: NSWindow) throws -> [String: NSRect] {
        let frames = StudioLayoutGeometry.frames(in: window)
        guard let page = frames["page"], let viewport = frames["stage-viewport"],
              let hand = frames["stage-hand"], let gamepad = frames["stage-gamepad"],
              let pocket = frames["stage-pocket"], let scale = frames["stage-scale"],
              StudioLayoutGeometry.contains(page, viewport),
              [hand, gamepad, pocket, scale].allSatisfy({ StudioLayoutGeometry.contains(viewport, $0) }),
              hand.maxX <= gamepad.minX + 1, pocket.maxX <= scale.minX + 1,
              hand.minY >= pocket.maxY - 1, gamepad.minY >= scale.maxY - 1 else {
            throw Failure(message: "Stage panes missing, overlapping or outside the native viewport")
        }
        return ["stage-hand": hand, "stage-gamepad": gamepad, "stage-pocket": pocket, "stage-scale": scale]
    }

    private static func loadedPlayers(in window: NSWindow) async throws -> [WKWebView] {
        let required = Set(["/gesture/index.html", "/gamepad-studio/index.html"])
        for _ in 0..<100 {
            let players = window.contentView.map { webViews(in: $0) } ?? []
            let loaded = Set(players.compactMap { webView -> String? in
                guard !webView.isLoading, webView.title?.isEmpty == false else { return nil }
                return webView.url?.path
            })
            if players.count == 2 && loaded == required {
                guard players.allSatisfy({ $0.cameraCaptureState == .none && $0.microphoneCaptureState == .none }) else {
                    throw Failure(message: "Stage opened with media capture active")
                }
                return players
            }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw Failure(message: "Bundled Hand Studio and Gamepad Studio did not finish loading")
    }

    // A JS value owned by the document disappears on navigation, including reloads
    // that reuse the same WKWebView. Date/performance clock precision is irrelevant.
    private static let tokenProperty = "__tihuluStageAuditDocumentToken"

    private static func markDocument(in player: WKWebView) async throws -> String {
        let token = UUID().uuidString
        let result = try await evaluateString("""
            Object.defineProperty(document, '\(tokenProperty)', { value: '\(token)', configurable: true });
            document.\(tokenProperty)
            """, in: player)
        guard result == token else { throw Failure(message: "Could not mark Stage document " + (player.url?.path ?? "(no URL)")) }
        return token
    }

    private static func evaluateString(_ script: String, in player: WKWebView) async throws -> String {
        try await withCheckedThrowingContinuation { continuation in
            player.evaluateJavaScript(script) { value, error in
                if let error { continuation.resume(throwing: error) }
                else if let value = value as? String { continuation.resume(returning: value) }
                else { continuation.resume(throwing: Failure(message: "Unexpected Stage JavaScript result: " + String(describing: value))) }
            }
        }
    }

    private static func verifyPlayers(in window: NSWindow, expected: [ObjectIdentifier: String], focus: String) async throws {
        let retained = window.contentView.map { webViews(in: $0) } ?? []
        guard Set(retained.map(ObjectIdentifier.init)) == Set(expected.keys) else {
            let paths = retained.map { ($0.url?.path ?? "(no URL)") + " " + String(describing: ObjectIdentifier($0)) }
            throw Failure(message: "Stage focus \(focus) changed players. Expected \(expected.keys), found \(paths)")
        }
        for web in retained {
            let token = try await evaluateString("document.\(tokenProperty) ?? '(missing)'", in: web)
            let previous = expected[ObjectIdentifier(web)] ?? "(unknown)"
            let camera = web.cameraCaptureState, microphone = web.microphoneCaptureState
            guard previous == token, camera == .none, microphone == .none else {
                let page = web.url?.path ?? "(no URL)"
                throw Failure(message: "Stage focus \(focus), \(page): expected document \(previous), found \(token), camera \(camera.rawValue), microphone \(microphone.rawValue) (0 = none)")
            }
        }
    }

    private static func webViews(in root: NSView) -> [WKWebView] {
        if let webView = root as? WKWebView { return [webView] }
        return root.subviews.flatMap { webViews(in: $0) }
    }
}
#endif
