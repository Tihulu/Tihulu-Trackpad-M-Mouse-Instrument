#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac
@preconcurrency import WebKit

/// Reuse the full editor's performance controls while sending to the running
/// phone/tablet listener's actual DAW port. The frozen session fences late input.
@MainActor
struct PocketPairedMIDIPanel: NSViewRepresentable {
    let studio: StudioController
    let session: UUID
    let channel: Int
    let part: String
    let port: String
    let language: String

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "pocketPanel")
        let view = WKWebView(frame: .zero, configuration: config)
        context.coordinator.open(in: view)
        return view
    }

    func updateNSView(_ view: WKWebView, context: Context) {}

    static func dismantleNSView(_ view: WKWebView, coordinator: Coordinator) {
        coordinator.close(view)
    }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
        private let panel: PocketPairedMIDIPanel
        private let owner = UUID()
        private weak var view: WKWebView?
        private var entry: URL?
        private var loading: Task<Void, Never>?

        init(_ panel: PocketPairedMIDIPanel) { self.panel = panel }

        func open(in web: WKWebView) {
            view = web
            web.navigationDelegate = self
            loading = Task { @MainActor [weak self, weak web] in
                do {
                    let app = try await RemoteLoopbackPageServer.localPublishedStudioURL(pocket: true)
                    guard !Task.isCancelled, let self, let web else { return }
                    let url = app.deletingLastPathComponent().appendingPathComponent("paired-panel.html")
                    entry = url
                    web.load(URLRequest(url: url))
                } catch {
                    guard !Task.isCancelled else { return }
                    web?.loadHTMLString("<p>Pocket Studio could not open its local MIDI panel.</p>", baseURL: nil)
                }
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard webView === view, action.targetFrame?.isMainFrame == true else { return .cancel }
            if action.request.url == entry || (entry == nil && action.request.url?.absoluteString == "about:blank") { return .allow }
            return .cancel
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                                   replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
            guard let entry, let web = view, message.webView === web, web.url == entry,
                  message.frameInfo.isMainFrame, message.frameInfo.request.url == entry,
                  panel.studio.pocketPanelSession == panel.session else {
                replyHandler(nil, "The paired session has ended."); return
            }
            if message.body as? String == "profile" {
                replyHandler(NativeStudioMIDIBridge.pocketInstrumentContext, nil)
                return
            }
            if message.body as? String == "route" {
                replyHandler(["channel": panel.channel + 1, "part": panel.part, "port": panel.port,
                              "language": panel.language], nil)
                return
            }
            guard let bytes = message.body as? [Int], bytes.count == 3,
                  (0...127).contains(bytes[1]), (0...127).contains(bytes[2]) else {
                replyHandler(nil, "Invalid panel control."); return
            }
            let target: SensorDestination
            let value: Int
            switch bytes[0] {
            case 0xb0 + panel.channel:
                if bytes[1] == 64 { target = .init(.sustain, channel: panel.channel) }
                else { target = .init(.controlChange, channel: panel.channel, number: bytes[1]) }
                value = bytes[2]
            case 0xe0 + panel.channel:
                target = .init(.pitchBend, channel: panel.channel)
                value = bytes[1] | (bytes[2] << 7)
            default: replyHandler(nil, "Invalid panel control."); return
            }
            panel.studio.sendPocketPanel(.init(target, value: value), owner: owner, session: panel.session)
            replyHandler(true, nil)
        }

        private func releaseGestures() {
            panel.studio.sendPocketPanel(.init(.init(.sustain, channel: panel.channel), value: 0),
                                        owner: owner, session: panel.session)
            panel.studio.sendPocketPanel(.init(.init(.pitchBend, channel: panel.channel), value: 8192),
                                        owner: owner, session: panel.session)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            guard webView === view else { return }
            releaseGestures()
            if let entry { webView.load(URLRequest(url: entry)) }
        }

        func close(_ web: WKWebView) {
            view = nil
            loading?.cancel()
            releaseGestures()
            web.configuration.userContentController.removeScriptMessageHandler(forName: "pocketPanel", contentWorld: .page)
            web.navigationDelegate = nil
            web.stopLoading()
        }
    }
}
#endif
