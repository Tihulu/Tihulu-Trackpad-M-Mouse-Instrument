#if os(macOS)
import AppKit
import SwiftUI
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac
@preconcurrency import WebKit

/// The shared browser controls are a view of the existing native instrument.
/// Every callback remains fenced by the frozen room/session supplied by its owner.
@MainActor
struct NativeMIDIPanel: NSViewRepresentable {
    let studio: String
    let snapshot: () -> [String: Any]?
    let control: (SensorCommand, UUID, Bool) -> Bool
    let setRange: (MIDIPanelNoteRange?) -> Bool
    let release: (UUID) -> Void

    static func route(id: String, label: String, channel: Int, mode: String, available: Bool,
                      actions: [String] = [], range: MIDIPanelNoteRange?, rangeAvailable: Bool) -> [String: Any] {
        ["id": id, "label": label, "channel": channel, "mode": mode, "available": available,
         "actions": actions, "range": range.map { ["low": $0.low, "high": $0.high] } as Any? ?? NSNull(),
         "defaultRange": ["low": 0, "high": 127], "rangeAvailable": rangeAvailable]
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeNSView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "nativePanel")
        let view = WKWebView(frame: .zero, configuration: configuration)
        context.coordinator.open(view)
        return view
    }
    func updateNSView(_ view: WKWebView, context: Context) {}
    static func dismantleNSView(_ view: WKWebView, coordinator: Coordinator) { coordinator.close(view) }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
        private let panel: NativeMIDIPanel
        private let owner = UUID()
        private let preferences: StudioWebPreferences
        private weak var view: WKWebView?
        private var entry: URL?
        private var loading: Task<Void, Never>?
        private var exporting = false

        init(_ panel: NativeMIDIPanel) {
            self.panel = panel
            preferences = StudioWebPreferences(studio: panel.studio)
        }

        func open(_ web: WKWebView) {
            view = web
            web.navigationDelegate = self
            web.uiDelegate = self
            preferences.allowOrigin = { [weak self] url in self?.entry == url && self?.panel.snapshot() != nil }
            loading = Task { @MainActor [weak self, weak web] in
                do {
                    let app = try await RemoteLoopbackPageServer.localPublishedStudioURL(pocket: true)
                    guard !Task.isCancelled, let self, let web else { return }
                    let url = app.deletingLastPathComponent().appendingPathComponent("native-panel.html")
                    entry = url
                    preferences.install(in: web.configuration.userContentController, origin: url)
                    web.load(URLRequest(url: url))
                } catch {
                    guard !Task.isCancelled else { return }
                    web?.loadHTMLString("<p>The instrument’s MIDI panel could not open.</p>", baseURL: nil)
                }
            }
        }

        private func owns(_ web: WKWebView?, frame: WKFrameInfo) -> Bool {
            guard let current = view, let entry else { return false }
            return web === current && current.url == entry && frame.isMainFrame && frame.request.url == entry
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard webView === view, action.targetFrame?.isMainFrame == true else { return .cancel }
            return action.request.url == entry ? .allow : .cancel
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                                   replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
            guard owns(message.webView, frame: message.frameInfo), let state = panel.snapshot() else {
                replyHandler(nil, "This instrument session has ended."); return
            }
            if message.body as? String == "snapshot" {
                replyHandler(state, nil); return
            }
            guard let body = message.body as? [String: Any], let type = body["type"] as? String else {
                replyHandler(nil, "Invalid panel request."); return
            }
            let routes = state["routes"] as? [[String: Any]] ?? []
            if type == "control" {
                let channels = Set(routes.compactMap { ($0["channel"] as? Int).map { $0 - 1 } })
                guard let bytes = body["bytes"] as? [Int], let releasing = body["release"] as? Bool,
                      let command = MIDIPanelWire.command(bytes, channels: channels) else {
                    replyHandler(nil, "Invalid panel control."); return
                }
                replyHandler(panel.control(command, owner, releasing), nil)
            } else if type == "range" {
                guard let part = body["part"] as? String,
                      routes.contains(where: { $0["id"] as? String == part && $0["rangeAvailable"] as? Bool == true }) else {
                    replyHandler(false, nil); return
                }
                let range: MIDIPanelNoteRange?
                if body["range"] is NSNull { range = nil }
                else if let value = body["range"] as? [String: Int], let low = value["low"], let high = value["high"],
                        let valid = MIDIPanelNoteRange(low: low, high: high) { range = valid }
                else { replyHandler(nil, "Invalid note range."); return }
                replyHandler(panel.setRange(range), nil)
            } else if type == "release" {
                panel.release(owner)
                replyHandler(true, nil)
            } else if type == "export" {
                export(body, replyHandler: replyHandler)
            } else { replyHandler(nil, "Invalid panel request.") }
        }

        private func export(_ body: [String: Any], replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
            guard !exporting, let web = view, let window = web.window,
                  body["filename"] as? String == "tihulu-midi-panel-presets.json",
                  let text = body["text"] as? String, text.utf8.count <= 256 * 1024,
                  let json = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  json["format"] as? String == "tihulu-midi-panel", json["version"] as? Int == 1 else {
                replyHandler(nil, "The panel presets could not be exported."); return
            }
            exporting = true
            let save = NSSavePanel()
            save.allowedContentTypes = [.json]
            save.nameFieldStringValue = "tihulu-midi-panel-presets.json"
            Task { @MainActor [weak self, weak web] in
                let result = await save.beginSheetModal(for: window)
                guard let self else { replyHandler(false, nil); return }
                exporting = false
                guard result == .OK, let url = save.url, let web, view === web,
                      web.url == entry, panel.snapshot() != nil else { replyHandler(false, nil); return }
                do { try Data(text.utf8).write(to: url, options: .atomic); replyHandler(true, nil) }
                catch { replyHandler(nil, "The panel presets could not be saved.") }
            }
        }

        func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                     initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
            guard owns(webView, frame: frame), panel.snapshot() != nil, let window = webView.window else { return nil }
            let open = NSOpenPanel()
            open.allowedContentTypes = [.json]
            open.canChooseDirectories = false
            open.allowsMultipleSelection = false
            guard await open.beginSheetModal(for: window) == .OK,
                  owns(webView, frame: frame), panel.snapshot() != nil else { return nil }
            return open.urls
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            guard webView === view else { return }
            panel.release(owner)
            if let entry, panel.snapshot() != nil { webView.load(URLRequest(url: entry)) }
        }
        func close(_ web: WKWebView) {
            loading?.cancel()
            panel.release(owner)
            preferences.allowOrigin = nil
            view = nil
            web.stopLoading()
            web.navigationDelegate = nil
            web.uiDelegate = nil
            let controller = web.configuration.userContentController
            controller.removeScriptMessageHandler(forName: "nativePanel", contentWorld: .page)
            controller.removeScriptMessageHandler(forName: StudioWebPreferences.handlerName)
        }
    }
}
#endif
