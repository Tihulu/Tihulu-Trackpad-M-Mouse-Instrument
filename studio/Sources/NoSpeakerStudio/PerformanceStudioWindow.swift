#if os(macOS)
import AppKit
import NoSpeakerCore
import NoSpeakerMac
@preconcurrency import WebKit

enum PerformanceStudio: String, Hashable {
    case gamepad, camera
    var title: String { self == .gamepad ? "Gamepad Studio" : "Hand Studio" }
    var midiName: String { "Tihulu " + title + " Out" }
}

/// Each instrument has one independently owned audio, media and MIDI session.
@MainActor
final class PerformanceStudioWindow: NSWindowController, NSWindowDelegate, WKNavigationDelegate,
                                     WKUIDelegate, WKScriptMessageHandlerWithReply, WKDownloadDelegate {
    private static var windows: [PerformanceStudio: PerformanceStudioWindow] = [:]
    private let studio: PerformanceStudio
    private let midi: NativeStudioMIDIBridge
    private let preferences: StudioWebPreferences
    private var view: WKWebView?
    private var entryURL: URL?
    private var loadTask: Task<Void, Never>?
    private var gamepads: StudioGamepadInput?
    private var activeDocument = false

    static func open(_ studio: PerformanceStudio, tuning: HandStudioKeyboardTuning? = nil) {
        if let controller = windows[studio] {
            controller.showWindow(nil)
            if let tuning { controller.load(tuning: tuning) }
            return
        }
        let controller = PerformanceStudioWindow(studio: studio)
        windows[studio] = controller
        controller.showWindow(nil)
        controller.load(tuning: tuning)
    }

    static func closeAll() {
        for controller in Array(windows.values) { controller.close() }
    }

    static func panicAll() {
        // Destroying the old documents also releases local Web Audio and camera tracks.
        for controller in windows.values { controller.load(tuning: nil) }
    }

    private init(studio: PerformanceStudio) {
        self.studio = studio
        midi = NativeStudioMIDIBridge(outputName: studio.midiName)
        preferences = StudioWebPreferences(studio: studio.rawValue)
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1080, height: 740),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        super.init(window: window)
        window.title = studio.title
        window.minSize = NSSize(width: 430, height: 340)
        window.center()
        let frameName = "Tihulu-" + studio.rawValue + "-studio"
        if !window.setFrameUsingName(frameName), let companion = Self.windows.values.first?.window {
            // Leave part of both instruments visible on first opening, including a 13-inch display.
            window.cascadeTopLeft(from: NSPoint(x: companion.frame.minX, y: companion.frame.maxY))
        }
        window.setFrameAutosaveName(frameName)
        if studio == .camera {
            let pin = NSButton(checkboxWithTitle: "Keep visible", target: self, action: #selector(pinCamera(_:)))
            pin.toolTip = "Keep the camera visible while using Gamepad Studio or Logic."
            pin.sizeToFit()
            let accessory = NSTitlebarAccessoryViewController()
            accessory.layoutAttribute = .right
            accessory.view = pin
            window.addTitlebarAccessoryViewController(accessory)
        }
        window.delegate = self
        window.isReleasedWhenClosed = false
    }
    required init?(coder: NSCoder) { nil }

    @objc private func pinCamera(_ sender: NSButton) {
        window?.level = sender.state == .on ? .floating : .normal
    }

    private func load(tuning: HandStudioKeyboardTuning?) {
        loadTask?.cancel()
        tearDownDocument()
        setNotice("Opening " + studio.title + "…", retry: false)
        loadTask = Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let entry: URL
                switch studio {
                case .gamepad: entry = try await RemoteLoopbackPageServer.localGamepadStudioURL()
                case .camera:
                    let root = try await RemoteLoopbackPageServer.localWebcamMusicURL()
                    let player = root.appendingPathComponent("gesture/index.html")
                    entry = try tuning?.playerURL(base: player) ?? player
                }
                try Task.checkCancellation()
                try configure(entry)
            } catch is CancellationError {
                return
            } catch {
                guard !Task.isCancelled else { return }
                setNotice(studio.title + " could not open. " + error.localizedDescription, retry: true)
            }
        }
    }

    private func configure(_ entry: URL) throws {
        guard let adapterURL = Bundle.main.url(forResource: "studio-midi", withExtension: "js") else {
            throw CocoaError(.fileNoSuchFile)
        }
        let adapter = try String(contentsOf: adapterURL, encoding: .utf8)
        let config = WKWebViewConfiguration()
        let scripts = config.userContentController
        entryURL = entry
        preferences.allowOrigin = { [weak self] url in self?.isStudioPage(url) == true }
        preferences.install(in: scripts, origin: entry)
        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluMIDI")
        scripts.addUserScript(WKUserScript(source: adapter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if studio == .gamepad {
            scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluStudioWindow")
            scripts.addUserScript(WKUserScript(source: StudioGamepadInput.pageAdapter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
        window?.contentView = web
        midi.onReceive = { [weak self] id, bytes in
            self?.emit("window.TihuluStudioMIDI?.receive(id,bytes)", arguments: ["id": id, "bytes": bytes])
        }
        midi.onPortsChanged = { [weak self] ports in
            self?.emit("window.TihuluStudioMIDI?.setPorts(ports)", arguments: ["ports": ports])
        }
        web.load(URLRequest(url: entry))
    }

    private func isStudioPage(_ url: URL?) -> Bool {
        guard let url, let entryURL,
              url.scheme == "http", url.host == "127.0.0.1", url.host == entryURL.host,
              url.port == entryURL.port, url.user == nil, url.password == nil, url.query == nil else { return false }
        switch studio {
        case .gamepad: return ["/gamepad-studio/index.html", "/gamepad-studio", "/gamepad-studio/"].contains(url.path)
        case .camera: return ["/gesture/index.html","/gesture/drums.html","/classic","/"].contains(url.path)
        }
    }

    private func isIssuedByCurrentPage(_ view: WKWebView?, _ frame: WKFrameInfo) -> Bool {
        activeDocument && view === self.view && frame.isMainFrame && isStudioPage(frame.request.url) && isStudioPage(view?.url)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard isIssuedByCurrentPage(message.webView, message.frameInfo) else {
            replyHandler(nil, "The studio session has ended."); return
        }
        if message.name == "tihuluStudioWindow", studio == .gamepad {
            guard let window else { replyHandler(nil,"Window closed."); return }
            window.level = window.level == .floating ? .normal : .floating
            replyHandler(window.level == .floating, nil)
        } else if message.name == "tihuluMIDI", let body = message.body as? [String: Any] {
            do { replyHandler(try midi.handle(body), nil) }
            catch { replyHandler(nil, error.localizedDescription) }
        } else { replyHandler(nil, "Unknown studio request.") }
    }

    private func emit(_ script: String, arguments: [String: Any]) {
        guard activeDocument, let web = view, isStudioPage(web.url) else { return }
        web.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { _ in }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard webView === view, let url = action.request.url else { return .cancel }
        if action.shouldPerformDownload, isIssuedByCurrentPage(webView, action.sourceFrame),
           url.scheme == "blob", let entryURL,
           url.absoluteString.hasPrefix("blob:http://127.0.0.1:" + String(entryURL.port ?? 0) + "/") { return .download }
        if action.targetFrame?.isMainFrame == true, isStudioPage(url) { return .allow }
        if action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
           isIssuedByCurrentPage(webView, action.sourceFrame), url.scheme == "https" {
            NSWorkspace.shared.open(url)
        }
        return .cancel
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard webView === view else { return }
        activeDocument = false
        gamepads?.stop(); gamepads = nil
        midi.close()
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard webView === view else { return }
        activeDocument = isStudioPage(webView.url)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === view, activeDocument, studio == .gamepad else { return }
        let input = StudioGamepadInput(web: webView)
        gamepads?.stop()
        gamepads = input
        input.start()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard webView === view, (error as NSError).code != NSURLErrorCancelled else { return }
        tearDownDocument()
        setNotice(studio.title + " could not load. " + error.localizedDescription, retry: true)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        self.webView(webView, didFailProvisionalNavigation: navigation, withError: error)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard webView === view else { return }
        tearDownDocument()
        setNotice(studio.title + " stopped. Its MIDI output has been released.", retry: true)
    }

    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
                 initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        guard studio == .camera, type == .camera, isIssuedByCurrentPage(webView, frame),
              origin.protocol == "http", origin.host == entryURL?.host, origin.port == entryURL?.port else { return .deny }
        return .prompt
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        guard isIssuedByCurrentPage(webView, frame), let window else { return nil }
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        guard await panel.beginSheetModal(for: window) == .OK,
              isIssuedByCurrentPage(webView, frame) else { return nil }
        return panel.urls
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String) async -> URL? {
        guard let window, activeDocument else { return nil }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (suggestedFilename as NSString).lastPathComponent
        guard await panel.beginSheetModal(for: window) == .OK, activeDocument else { return nil }
        return panel.url
    }

    private func setNotice(_ message: String, retry: Bool) {
        let label = NSTextField(wrappingLabelWithString: message)
        label.alignment = .center
        let stack = NSStackView(views: [label])
        stack.orientation = .vertical
        stack.spacing = 12
        if retry {
            stack.addArrangedSubview(NSButton(title: "Reopen " + studio.title, target: self, action: #selector(retryLoad)))
        }
        let container = NSView()
        stack.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: container.centerXAnchor),
                                     stack.centerYAnchor.constraint(equalTo: container.centerYAnchor),
                                     stack.widthAnchor.constraint(lessThanOrEqualTo: container.widthAnchor, multiplier: 0.85)])
        window?.contentView = container
    }
    @objc private func retryLoad() { load(tuning: nil) }

    private func tearDownDocument() {
        activeDocument = false
        gamepads?.stop(); gamepads = nil
        midi.onReceive = nil; midi.onPortsChanged = nil; midi.close()
        guard let web = view else { return }
        view = nil
        web.stopLoading()
        web.navigationDelegate = nil; web.uiDelegate = nil
        let controller = web.configuration.userContentController
        for name in ["tihuluMIDI", "tihuluStudioWindow", StudioWebPreferences.handlerName] {
            controller.removeScriptMessageHandler(forName: name, contentWorld: .page)
        }
        web.removeFromSuperview()
    }

    func windowWillClose(_ notification: Notification) {
        loadTask?.cancel()
        tearDownDocument()
        Self.windows.removeValue(forKey: studio)
    }
}
#endif
