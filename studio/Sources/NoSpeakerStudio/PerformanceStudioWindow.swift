#if os(macOS)
import AppKit
import NoSpeakerCore
import NoSpeakerMac
@preconcurrency import WebKit

enum PerformanceStudio: String, Hashable {
    case gamepad, camera, pocket, scale
    var title: String {
        switch self {
        case .gamepad: "Gamepad Studio"
        case .camera: "Hand Studio"
        case .pocket: "Pocket Studio"
        case .scale: "Scale Piano"
        }
    }
    var midiName: String { self == .scale ? "Tihulu Scale Piano Editor Out" : "Tihulu " + title + " Out" }
    var publishedInstrument: Bool { self == .pocket || self == .scale }
    var backgroundKey: String { "Tihulu.Studios." + rawValue + ".backgroundPlayback" }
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
    private let stage = NSView()
    private weak var dock: PerformanceStudioDock?
    private var isDetached = false
    private var hasStarted = false
    private enum PocketPanel: String { case midi = "pocket-midi-panel", pairing = "pairing" }
    private var pendingPocketPanel: PocketPanel?
    private(set) var keepsPlayingInBackground: Bool
    private weak var backgroundButton: NSButton?
    private var backgroundActivity: NSObjectProtocol?
    private var windowForSheet: NSWindow? { stage.window }

    static func session(for studio: PerformanceStudio) -> PerformanceStudioWindow {
        if let session = windows[studio] { return session }
        let session = PerformanceStudioWindow(studio: studio)
        windows[studio] = session
        return session
    }

    func attach(_ dock: PerformanceStudioDock) {
        self.dock = dock
        dock.showBackgroundPlayback(keepsPlayingInBackground)
        dock.showDetached(isDetached)
        if !isDetached { embed(in: dock) }
    }

    func embed(in dock: PerformanceStudioDock) {
        guard self.dock === dock else { return }
        isDetached = false
        moveStage(into: dock.viewport)
        window?.orderOut(nil)
        window?.level = .normal
        pinButton?.state = .off
        dock.showDetached(false)
        if !hasStarted { load(tuning: nil) }
    }

    func leave(_ dock: PerformanceStudioDock) {
        guard self.dock === dock else { return }
        self.dock = nil
        if !isDetached {
            if keepsPlayingInBackground, let parent = window?.contentView {
                moveStage(into: parent)
            } else { retire() }
        }
    }

    private weak var pinButton: NSButton?

    private func moveStage(into parent: NSView) {
        guard stage.superview !== parent else { return }
        stage.removeFromSuperview()
        stage.frame = parent.bounds
        stage.autoresizingMask = [.width, .height]
        parent.addSubview(stage)
    }

    private func display(_ content: NSView) {
        stage.subviews.forEach { $0.removeFromSuperview() }
        content.frame = stage.bounds
        content.autoresizingMask = [.width, .height]
        stage.addSubview(content)
    }

    static func open(_ studio: PerformanceStudio, tuning: HandStudioKeyboardTuning? = nil) {
        let controller = session(for: studio)
        controller.isDetached = true
        controller.showWindow(nil)
        controller.window?.deminiaturize(nil)
        if let parent = controller.window?.contentView { controller.moveStage(into: parent) }
        controller.dock?.showDetached(true)
        if !controller.hasStarted || tuning != nil { controller.load(tuning: tuning) }
    }

    static func openPocketMIDIPanel() { openPocketPanel(.midi) }
    static func openPocketPairing() { openPocketPanel(.pairing) }

    private static func openPocketPanel(_ panel: PocketPanel) {
        let controller = session(for: .pocket)
        controller.pendingPocketPanel = panel
        open(.pocket)
        controller.revealPocketPanel()
    }

    private func revealPocketPanel(finishedLoading: Bool = false) {
        guard let target = pendingPocketPanel, let web = view, activeDocument,
              finishedLoading || !web.isLoading else { return }
        let script = """
            const panel = document.getElementById(targetID);
            if (!panel) return false;
            // Show the existing session without generating or replacing an invitation.
            if (targetID === 'pairing' && !document.getElementById('mixer').open) {
                document.getElementById('mixer-open').click();
            }
            panel.open = true;
            const card = document.getElementById('peer-qr-card');
            const showQR = targetID === 'pairing' && card && !card.hidden;
            if (showQR) card.scrollIntoView({block:'center'});
            else panel.scrollIntoView({block:'start'});
            panel.querySelector('summary')?.focus({preventScroll:true});
            return true;
            """
        web.callAsyncJavaScript(script, arguments: ["targetID": target.rawValue], in: nil, in: .page) { [weak self, weak web] result in
            guard let self, view === web, pendingPocketPanel == target,
                  case .success(let value) = result, value as? Bool == true else { return }
            pendingPocketPanel = nil
        }
    }

    static func closeAll() {
        for controller in Array(windows.values) {
            controller.dock = nil
            controller.retire()
            controller.close()
        }
    }

    static func panicAll() {
        // Destroying the old documents also releases local Web Audio and camera tracks.
        for controller in Array(windows.values) where controller.hasStarted {
            if controller.dock == nil && !controller.isDetached { controller.retire() }
            else { controller.load(tuning: nil) }
        }
    }

    private init(studio: PerformanceStudio) {
        self.studio = studio
        keepsPlayingInBackground = UserDefaults.standard.bool(forKey: studio.backgroundKey)
        midi = NativeStudioMIDIBridge(outputName: studio.midiName,
                                     pocketSystemOutputs: studio == .pocket,
                                     tracksPocketPrograms: studio == .pocket)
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
        let background = NSButton(checkboxWithTitle: "Keep playing in background", target: self,
                                  action: #selector(toggleBackgroundPlayback(_:)))
        background.state = keepsPlayingInBackground ? .on : .off
        background.toolTip = "Keep this studio playing when hidden, minimized, or closed while Tihulu Instrument stays open."
        background.sizeToFit()
        let playbackAccessory = NSTitlebarAccessoryViewController()
        playbackAccessory.layoutAttribute = .right
        playbackAccessory.view = background
        window.addTitlebarAccessoryViewController(playbackAccessory)
        backgroundButton = background
        if studio.publishedInstrument {
            let browser = NSButton(title: "Open in browser", target: self, action: #selector(openPublishedPage))
            browser.toolTip = "Open the online edition in your browser to choose a system MIDI destination."
            browser.sizeToFit()
            let accessory = NSTitlebarAccessoryViewController()
            accessory.layoutAttribute = .right
            accessory.view = browser
            window.addTitlebarAccessoryViewController(accessory)
        }
        if studio == .camera {
            let pin = NSButton(checkboxWithTitle: "Keep visible", target: self, action: #selector(pinCamera(_:)))
            pinButton = pin
            pin.toolTip = "Keep the camera visible while using Gamepad Studio or your DAW."
            pin.sizeToFit()
            let accessory = NSTitlebarAccessoryViewController()
            accessory.layoutAttribute = .right
            accessory.view = pin
            window.addTitlebarAccessoryViewController(accessory)
        }
        window.delegate = self
        window.isReleasedWhenClosed = false
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(hostMiniaturized(_:)), name: NSWindow.didMiniaturizeNotification, object: nil)
        center.addObserver(self, selector: #selector(applicationHidden(_:)), name: NSApplication.didHideNotification, object: nil)
        center.addObserver(self, selector: #selector(applicationQuitting(_:)), name: NSApplication.willTerminateNotification, object: nil)
    }
    required init?(coder: NSCoder) { nil }

    func setBackgroundPlayback(_ enabled: Bool) {
        keepsPlayingInBackground = enabled
        UserDefaults.standard.set(enabled, forKey: studio.backgroundKey)
        backgroundButton?.state = enabled ? .on : .off
        dock?.showBackgroundPlayback(enabled)
        updateBackgroundActivity()
        if !enabled, dock == nil, !isDetached {
            retire()
        } else if !enabled, NSApp.isHidden || stage.window?.isMiniaturized == true {
            pauseIfNeeded()
        }
    }

    @objc private func toggleBackgroundPlayback(_ sender: NSButton) {
        setBackgroundPlayback(sender.state == .on)
    }

    private func updateBackgroundActivity() {
        if keepsPlayingInBackground && activeDocument {
            if backgroundActivity == nil {
                backgroundActivity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep,
                                                                           reason: studio.title + " background playback")
            }
        } else if let activity = backgroundActivity {
            ProcessInfo.processInfo.endActivity(activity)
            backgroundActivity = nil
        }
    }

    @objc private func hostMiniaturized(_ notification: Notification) {
        guard let host = notification.object as? NSWindow, host === stage.window else { return }
        pauseIfNeeded()
    }
    @objc private func applicationHidden(_ notification: Notification) { pauseIfNeeded() }
    @objc private func applicationQuitting(_ notification: Notification) { retire() }

    private func pauseIfNeeded() {
        guard !keepsPlayingInBackground else { return }
        if studio.publishedInstrument {
            emit("document.getElementById('panic')?.click()", arguments: [:])
            return
        }
        let event = studio == .camera ? "tihulu-camera-pause" : "tihulu-studio-pause"
        emit("window.dispatchEvent(new Event(name))", arguments: ["name": event])
    }

    @objc private func openPublishedPage() {
        guard studio.publishedInstrument else { return }
        let path = studio == .pocket ? "mobile-studio" : "scale-piano"
        if let address = URL(string: "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/" + path + "/") {
            NSWorkspace.shared.open(address)
        }
    }

    @objc private func pinCamera(_ sender: NSButton) {
        window?.level = sender.state == .on ? .floating : .normal
    }

    private func load(tuning: HandStudioKeyboardTuning?) {
        hasStarted = true
        loadTask?.cancel()
        tearDownDocument()
        setNotice("Opening " + studio.title + "…", retry: false)
        loadTask = Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let entry: URL
                switch studio {
                case .pocket, .scale:
                    entry = try await RemoteLoopbackPageServer.localPublishedStudioURL(pocket: studio == .pocket)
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
        if #available(macOS 14.0, *) {
            config.preferences.inactiveSchedulingPolicy = .none
        }
        let scripts = config.userContentController
        entryURL = entry
        preferences.allowOrigin = { [weak self] url in self?.isStudioPage(url) == true }
        preferences.install(in: scripts, origin: entry)
        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluMIDI")
        scripts.addUserScript(WKUserScript(source: adapter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluStudioWindow")
        if studio == .pocket {
            scripts.addScriptMessageHandler(self,contentWorld:.page,name:"tihuluPocketPairing")
        }
        if studio == .gamepad {
            scripts.addScriptMessageHandler(self, contentWorld: .page, name: "tihuluRumble")
            scripts.addUserScript(WKUserScript(source: StudioGamepadInput.pageAdapter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
        display(web)
        midi.onReceive = { [weak self] id, bytes in
            self?.emit("window.TihuluStudioMIDI?.receive(id,bytes)", arguments: ["id": id, "bytes": bytes])
        }
        midi.onPortsChanged = { [weak self] ports in
            self?.emit("window.TihuluStudioMIDI?.setPorts(ports)", arguments: ["ports": ports])
        }
        midi.onOutputsChanged = { [weak self] ports in
            self?.emit("window.TihuluStudioMIDI?.setOutputs(ports)", arguments:["ports":ports])
        }
        web.load(URLRequest(url: entry))
    }

    private func isStudioPage(_ url: URL?) -> Bool {
        guard let url, let entryURL,
              url.scheme == "http", url.host == "127.0.0.1", url.host == entryURL.host,
              url.port == entryURL.port, url.user == nil, url.password == nil, url.query == nil else { return false }
        switch studio {
        case .pocket: return url.path == "/mobile-studio/index.html"
        case .scale: return url.path == "/scale-piano/index.html"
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
        if message.name == "tihuluPocketPairing", studio == .pocket, message.body as? String == "open" {
            PocketBluetoothSetup.open()
            replyHandler(true,nil)
        } else if message.name == "tihuluRumble", studio == .gamepad {
            let body = message.body as? [String: Any]
            replyHandler(body.flatMap { gamepads?.drive($0) } ?? false, nil)
        } else if message.name == "tihuluStudioWindow", studio == .camera,
           (message.body as? String) == "cameraCanContinue" {
            replyHandler(keepsPlayingInBackground || (isDetached && window?.isVisible == true && window?.isMiniaturized == false && !NSApp.isHidden), nil)
        } else if message.name == "tihuluStudioWindow", studio == .gamepad {
            if !isDetached { Self.open(.gamepad) }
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
        if studio.publishedInstrument, action.navigationType == .linkActivated,
           action.sourceFrame.isMainFrame, isIssuedByCurrentPage(webView, action.sourceFrame),
           url.scheme == entryURL?.scheme, url.host == entryURL?.host, url.port == entryURL?.port {
            if url.path == "/studios/",
               let page = URL(string: "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/") {
                NSWorkspace.shared.open(page)
            } else if ["/scale-piano/samples/CREDITS.md", "/mobile-studio/LICENSE.txt"].contains(url.path),
                      let base = Bundle.main.resourceURL {
                NSWorkspace.shared.open(base.appendingPathComponent(String(url.path.dropFirst())))
            }
            return .cancel
        }
        if action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
           isIssuedByCurrentPage(webView, action.sourceFrame), url.scheme == "https" {
            NSWorkspace.shared.open(url)
        }
        return .cancel
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard webView === view else { return }
        activeDocument = false
        updateBackgroundActivity()
        gamepads?.stop(); gamepads = nil
        midi.close()
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard webView === view else { return }
        activeDocument = isStudioPage(webView.url)
        updateBackgroundActivity()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === view, activeDocument else { return }
        if studio == .pocket { revealPocketPanel(finishedLoading: true); return }
        guard studio == .gamepad else { return }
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
        guard (studio == .camera || studio == .pocket), type == .camera, isIssuedByCurrentPage(webView, frame),
              origin.protocol == "http", origin.host == entryURL?.host, origin.port == entryURL?.port else { return .deny }
        return .prompt
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        guard isIssuedByCurrentPage(webView, frame), let window = windowForSheet else { return nil }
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
        guard let window = windowForSheet, activeDocument else { return nil }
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
        display(container)
    }
    @objc private func retryLoad() { load(tuning: nil) }

    private func tearDownDocument() {
        activeDocument = false
        updateBackgroundActivity()
        gamepads?.stop(); gamepads = nil
        midi.onReceive = nil; midi.onPortsChanged = nil; midi.onOutputsChanged = nil; midi.close()
        guard let web = view else { return }
        view = nil
        web.stopLoading()
        web.navigationDelegate = nil; web.uiDelegate = nil
        let controller = web.configuration.userContentController
        for name in ["tihuluMIDI", "tihuluStudioWindow", "tihuluPocketPairing", "tihuluRumble", StudioWebPreferences.handlerName] {
            controller.removeScriptMessageHandler(forName: name, contentWorld: .page)
        }
        web.removeFromSuperview()
    }

    private func retire() {
        NotificationCenter.default.removeObserver(self)
        hasStarted = false
        loadTask?.cancel()
        tearDownDocument()
        stage.removeFromSuperview()
        if Self.windows[studio] === self { Self.windows.removeValue(forKey: studio) }
    }

    private func hidePreservingPlayback() {
        if let dock { embed(in: dock); return }
        isDetached = false
        window?.orderOut(nil)
        window?.level = .normal
        pinButton?.state = .off
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        guard hasStarted, keepsPlayingInBackground else { return true }
        hidePreservingPlayback()
        return false
    }

    func windowWillClose(_ notification: Notification) {
        guard hasStarted else { return }
        if keepsPlayingInBackground { hidePreservingPlayback(); return }
        isDetached = false
        guard let dock else { retire(); return }
        // Closing is a stop gesture. Returning via Move Back Here preserves the running document.
        hasStarted = false
        loadTask?.cancel()
        tearDownDocument()
        embed(in: dock)
    }

}
#endif
