#if os(macOS)
import Foundation
import Network
import Security
import NoSpeakerCore

/// Bounded static assets for the paired HTTPS controller or the Mac-only Webcam Music player.
/// Only the standalone player uses HTTP, on numeric loopback and an OS-assigned port.
public final class RemoteLoopbackPageServer: @unchecked Sendable {
    private let queue = DispatchQueue(label: "com.tihulu.remote.page")
    private let lock = NSLock()
    public enum Status: Sendable { case starting, ready, failed, stopped }
    private var state: Status = .starting
    private var failureMessage = ""
    public var failureDescription: String { lock.lock(); defer { lock.unlock() }; return failureMessage }
    private func recordFailure(_ error: Error) {
        lock.lock(); defer { lock.unlock() }
        failureMessage = error.localizedDescription
    }
    public var status: Status { lock.lock(); defer { lock.unlock() }; return state }
    private func setStatus(_ value: Status) { lock.lock(); state = value; lock.unlock() }
    private let isStandalone: Bool
    private let publishedDirectory: URL?
    private let gamepadStudioDirectory: URL?
    private let handStudioDirectory: URL?
    private var largeTransfers: Set<UUID> = []
    private var boundPort: UInt16?

    private static func completeHandStudio(at directory: URL?) -> URL? {
        guard let directory,
              let player = try? String(contentsOf: directory.appendingPathComponent(HandStudioAsset.player.rawValue),
                                       encoding: .utf8) else { return nil }
        // Earlier camera bundles do not import the optional song workspace. The
        // current workspace needs its complete data/credit set and drum synth.
        let importsSongs = player.contains("./song-workspace.mjs")
        let importsChordEditor = importsSongs || player.contains("./chord-note-editor.mjs")
        let importsPresets = player.contains("./camera-presets.mjs")
        let required = HandStudioAsset.allCases.filter { asset in
            if asset.isMidiPanelAsset { return player.contains("./midi-panel.js") }
            if asset == .cameraLanguage { return player.contains("./camera-language.mjs") }
            if asset == .cameraPresets || asset == .songRepertoire { return importsPresets }
            if asset == .performanceTimers { return player.contains("./performance-timers.mjs") }
            if [.cameraAccompaniment, .accompanimentClock, .drumPattern].contains(asset) {
                return player.contains("./camera-accompaniment.mjs")
            }
            if asset.isPenDrumAsset { return false }
            if asset.isSongAsset || asset.isDrumAsset { return importsSongs }
            if asset == .chordNoteEditor { return importsChordEditor }
            // The assignment editor imports the pitch parser. Earlier bundles use neither.
            if asset == .freeAssignments || asset == .freePitches { return player.contains("./free-assign.mjs") }
            return true
        }
        guard required.allSatisfy({
            FileManager.default.isReadableFile(atPath: directory.appendingPathComponent($0.rawValue).path)
        }) else { return nil }
        return directory
    }
    private static var bundledHandStudio: URL? {
        Bundle.main.resourceURL?.appendingPathComponent("gesture-player", isDirectory: true)
    }
    private let parameters: NWParameters
    public let endpoint: RemoteEndpoint
    public let groupNeutralHandshake: Bool
    private let pocketInvitationQR: Bool
    private var connectionBudget: RemotePageConnectionBudget
    private var listener: NWListener?
    private var connections: [UUID: NWConnection] = [:]
    private var stopped = false

    public init(identity: SecIdentity, endpoint: RemoteEndpoint = .loopback, groupNeutralHandshake:Bool = false,
                pocketInvitationQR: Bool = false) throws {
        publishedDirectory = nil
        gamepadStudioDirectory = nil
        handStudioDirectory = Self.completeHandStudio(at: Self.bundledHandStudio)
        connectionBudget = .init(browserCount: endpoint.isLoopback ? 1 : PhysicalPatchRuntime.maximumRemotePeers)
        self.isStandalone = false
        self.endpoint = endpoint
        self.groupNeutralHandshake = groupNeutralHandshake
        self.pocketInvitationQR = pocketInvitationQR && !endpoint.isLoopback && !groupNeutralHandshake
        guard let localIdentity = sec_identity_create(identity) else { throw RemoteLoopbackTransport.Failure.identity }
        let tls = NWProtocolTLS.Options()
        sec_protocol_options_set_min_tls_protocol_version(tls.securityProtocolOptions, .TLSv12)
        sec_protocol_options_set_local_identity(tls.securityProtocolOptions, localIdentity)
        parameters = NWParameters(tls: tls, tcp: NWProtocolTCP.Options())
        parameters.requiredLocalEndpoint = .hostPort(host: NWEndpoint.Host(endpoint.host), port: 9444)
    }
    // A single origin for every visit during the app session. Opening the page starts
    // only this static listener. Camera and MIDI permissions belong to the browser.
    @MainActor private static var localPlayer: RemoteLoopbackPageServer?

    convenience init() {
        self.init(handStudioDirectory: Self.bundledHandStudio,
                  gamepadStudioDirectory: Bundle.main.resourceURL?.appendingPathComponent("gamepad-studio", isDirectory: true),
                  publishedDirectory: Bundle.main.resourceURL)
    }
    init(handStudioDirectory: URL?, gamepadStudioDirectory: URL? = nil, publishedDirectory: URL? = nil) {
        self.publishedDirectory = publishedDirectory
        self.gamepadStudioDirectory = gamepadStudioDirectory.flatMap { directory in
            GamepadStudioAsset.allCases.allSatisfy {
                FileManager.default.isReadableFile(atPath: directory.appendingPathComponent($0.rawValue).path)
            } ? directory : nil
        }
        self.handStudioDirectory = Self.completeHandStudio(at: handStudioDirectory)
        // Two independent WKWebViews can load their module graphs from the same Mac.
        let localStudios = 1 + (self.gamepadStudioDirectory == nil ? 0 : 1) + (publishedDirectory == nil ? 0 : 2)
        connectionBudget = .init(browserCount: localStudios, browsersPerHost: localStudios)
        isStandalone = true
        endpoint = .loopback
        groupNeutralHandshake = false
        pocketInvitationQR = false
        parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: NWEndpoint.Host(endpoint.host), port: .any)
    }

    @MainActor public static func localWebcamMusicURL() async throws -> URL {
        if let current = localPlayer, current.status == .failed || current.status == .stopped {
            localPlayer = nil
        }
        let server = localPlayer ?? RemoteLoopbackPageServer()
        localPlayer = server
        do {
            return try await server.startStandalone()
        } catch is CancellationError {
            // Another window or browser tab may still be using the shared listener.
            throw CancellationError()
        } catch {
            if localPlayer === server { localPlayer = nil }
            server.stop()
            throw error
        }
    }

    @MainActor public static func localGamepadStudioURL() async throws -> URL {
        let root = try await localWebcamMusicURL()
        guard localPlayer?.gamepadStudioDirectory != nil else { throw URLError(.fileDoesNotExist) }
        return root.appendingPathComponent("gamepad-studio/index.html")
    }

    @MainActor public static func localPublishedStudioURL(pocket: Bool) async throws -> URL {
        let root = try await localWebcamMusicURL()
        let page = pocket ? "mobile-studio/index.html" : "scale-piano/index.html"
        guard let directory = localPlayer?.publishedDirectory,
              FileManager.default.isReadableFile(atPath: directory.appendingPathComponent(page).path)
        else { throw URLError(.fileDoesNotExist) }
        return root.appendingPathComponent(page)
    }

    private func markReady(port: NWEndpoint.Port?) {
        lock.lock()
        state = .ready
        boundPort = port?.rawValue
        lock.unlock()
    }

    private var standaloneURL: URL? {
        lock.lock()
        defer { lock.unlock() }
        guard isStandalone, state == .ready, let boundPort else { return nil }
        return URL(string: "http://\(endpoint.host):\(boundPort)/")
    }

    func startStandalone() async throws -> URL {
        guard isStandalone else { throw URLError(.unsupportedURL) }
        start()
        let deadline = ContinuousClock.now.advanced(by: .seconds(5))
        while status == .starting && ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(25))
        }
        if let url = standaloneURL { return url }
        if status == .starting { throw URLError(.timedOut) }
        let detail = failureDescription
        throw URLError(.cannotConnectToHost, userInfo: detail.isEmpty ? [:] : [NSLocalizedDescriptionKey: detail])
    }

    public func start() {
        queue.async { [self] in
            guard !stopped, listener == nil else { return }
            do {
                let server = try NWListener(using: parameters)
                listener = server
                server.stateUpdateHandler = { [weak self] state in
                    guard let self, !self.stopped else { return }
                    switch state {
                    case .ready: self.markReady(port: self.listener?.port)
                    case .failed(let error): self.recordFailure(error); self.shutdown(failed: true)
                    default: break
                    }
                }
                server.newConnectionHandler = { [weak self] connection in
                    guard let self else { connection.cancel(); return }
                    self.accept(connection)
                }
                server.start(queue: queue)
            } catch { recordFailure(error); shutdown(failed: true) }
        }
    }
    private func accept(_ connection: NWConnection) {
        let id = UUID()
        guard !stopped, case let .hostPort(host, _) = connection.endpoint,
              connectionBudget.admit(id, host: String(describing: host), now: ProcessInfo.processInfo.systemUptime)
        else { connection.cancel(); return }
        connections[id] = connection
        connection.stateUpdateHandler = { [weak self] state in
            guard let self else { return }
            switch state {
            case .ready: self.read(id, accumulated: Data())
            case .failed, .cancelled: self.close(id)
            default: break
            }
        }
        queue.asyncAfter(deadline: .now() + .seconds(5)) { [weak self] in
            guard let self, !self.largeTransfers.contains(id) else { return }
            self.close(id)
        }
        connection.start(queue: queue)
    }
    private func read(_ id: UUID, accumulated: Data) {
        guard let connection = connections[id], accumulated.count < RemotePageRequest.maximumBytes else { close(id); return }
        connection.receive(minimumIncompleteLength: 1, maximumLength: RemotePageRequest.maximumBytes - accumulated.count) { [weak self] data, _, complete, error in
            guard let self, self.connections[id] != nil else { return }
            guard error == nil, let data, !data.isEmpty else { self.close(id); return }
            var next = accumulated
            next.append(data)
            let authority: String
            if self.isStandalone {
                guard let port = self.listener?.port else { self.close(id); return }
                authority = "\(self.endpoint.host):\(port.rawValue)"
            } else {
                authority = self.endpoint.pageAuthority
            }
            switch RemotePageRequest.parse(next, authority: authority, gamepadStudio: self.isStandalone) {
            case .incomplete:
                if complete { self.close(id) } else { self.read(id, accumulated: next) }
            case .page:
                if self.isStandalone, self.handStudioDirectory != nil {
                    self.respondWithHandStudio(id, asset: .index, atRoot: true)
                } else {
                    self.respondWithClassicPage(id)
                }
            case .classic:
                self.respondWithClassicPage(id)
            case .studioWorldScales:
                guard let directory = self.gamepadStudioDirectory ?? self.handStudioDirectory,
                      let data = try? Data(contentsOf: directory.deletingLastPathComponent()
                          .appendingPathComponent("shared/world-scales.js")) else { self.close(id); return }
                self.respond(id, body: data, type: "text/javascript; charset=utf-8", handStudio: false, gamepad: true)
            case .published(let asset):
                guard self.isStandalone || asset.isSharedSongAsset,
                      let directory = self.publishedDirectory ?? self.handStudioDirectory?.deletingLastPathComponent(),
                      let data = try? Data(contentsOf: directory.appendingPathComponent(asset.resource), options: .mappedIfSafe)
                else { self.close(id); return }
                self.respond(id, body: data, type: asset.contentType, handStudio: false, published: true,
                             pocketEditor: self.isStandalone && asset.path == "mobile-studio/index.html")
            case .gamepad(let asset):
                guard let directory = self.gamepadStudioDirectory,
                      let data = try? Data(contentsOf: directory.appendingPathComponent(asset.rawValue)) else {
                    self.close(id); return
                }
                self.respond(id, body: data, type: asset.contentType, handStudio: false, gamepad: true)
            case .gesture(let asset):
                self.respondWithHandStudio(id, asset: asset)
            case .script:
                let body = self.isStandalone ? Self.localScript : Self.script
                    .replacingOccurrences(of: "__REMOTE_ORIGIN__", with: self.endpoint.origin)
                    .replacingOccurrences(of: "__REMOTE_SOCKET__", with: self.endpoint.socketURL)
                    .replacingOccurrences(of: "__GROUP_NEUTRAL__", with: self.groupNeutralHandshake ? "enabled" : "disabled")
                    .replacingOccurrences(of: "__POCKET_INVITE_QR__", with: self.pocketInvitationQR ? "enabled" : "disabled")
                self.respond(id, content: body, type: "text/javascript; charset=utf-8")
            case .rejected: self.close(id)
            }
        }
    }
    private var pairedHandsAvailable: Bool { !endpoint.isLoopback && handStudioDirectory != nil }
    private var drumsAvailable: Bool {
        guard let directory = handStudioDirectory else { return false }
        guard let player = try? String(contentsOf: directory.appendingPathComponent(HandStudioAsset.drumPlayer.rawValue),
                                       encoding: .utf8) else { return false }
        let importsPenCamera = player.contains("./pen-camera.mjs")
        return HandStudioAsset.allCases.filter { $0.isDrumAsset && (!$0.isPenDrumAsset || importsPenCamera) }.allSatisfy {
            if FileManager.default.isReadableFile(atPath: directory.appendingPathComponent($0.rawValue).path) { return true }
            // Older complete kits use a self-contained tracker.
            guard $0 == .penShaftVision || $0 == .penColorShafts,
                  let tracker = try? String(contentsOf: directory.appendingPathComponent(HandStudioAsset.penTracker.rawValue),
                                            encoding: .utf8) else { return false }
            return !tracker.contains("./pen-shaft-vision.mjs")
        }
    }
    private func respondWithClassicPage(_ id: UUID) {
        var page = isStandalone ? Self.localPage : Self.page
        if isStandalone, handStudioDirectory != nil {
            page = page.replacingOccurrences(of: "<h1>Mac Camera</h1>",
                                             with: "<h1>Mac Camera</h1><a href=\"/\">Back to Hand Studio</a>")
        } else if pairedHandsAvailable {
            page = page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\" data-air-drums=\"\(drumsAvailable)\">")
                .replacingOccurrences(of: "<!-- local-hand-studio -->", with: Self.mobileHandStudio)
                .replacingOccurrences(of: "<!-- end-keyboard-tools -->", with: "</details>")
        }
        if !drumsAvailable {
            page = page.replacingOccurrences(of: "<a href=\"/gesture/drums.html\">Drum Pads &amp; Air Drums on this device</a>", with: "")
        }
        respond(id, content: page, type: "text/html; charset=utf-8")
    }
    private func respondWithHandStudio(_ id: UUID, asset: HandStudioAsset, atRoot: Bool = false) {
        guard !asset.isDrumAsset || asset == .drums || drumsAvailable, let directory = handStudioDirectory,
              var data = try? Data(contentsOf: directory.appendingPathComponent(asset.rawValue), options: .mappedIfSafe)
        else { close(id); return }
        // Modules resolve their own imports relative to /gesture/player.mjs.
        if asset == .index, var html = String(data: data, encoding: .utf8) {
            if !drumsAvailable {
                html = html.replacingOccurrences(of: "<a href=\"/gesture/drums.html\">Drum Pads &amp; Air Drums</a>", with: "")
                    .replacingOccurrences(of: "<a href=\"/gesture/drums.html\">Drum pads &amp; two-pen camera kit</a>", with: "")
            }
            if atRoot {
                html = html.replacingOccurrences(of: "href=\"./style.css\"", with: "href=\"/gesture/style.css\"")
                    .replacingOccurrences(of: "src=\"./player.mjs\"", with: "src=\"/gesture/player.mjs\"")
                    .replacingOccurrences(of: "href=\"./SONG_DATA_LICENSE.md\"",
                                          with: "href=\"/gesture/SONG_DATA_LICENSE.md\"")
            }
            if !isStandalone {
                html = html.replacingOccurrences(of: "<a href=\"/classic\">Keyboard &amp; MIDI tools</a>",
                                                 with: "<a href=\"/\">Back to Mac pairing</a>")
            }
            data = Data(html.utf8)
        }
        if asset == .drumsPage, !isStandalone, let html = String(data: data, encoding: .utf8) {
            data = Data(html.replacingOccurrences(of: "class=\"hint\" hidden>To play a Mac MIDI instrument",
                                                 with: "class=\"hint\">To play a Mac MIDI instrument").utf8)
        }
        respond(id, body: data, type: asset.contentType, handStudio: true)
    }
    private func respond(_ id: UUID, content: String, type: String) {
        respond(id, body: Data(content.utf8), type: type, handStudio: false)
    }
    private func respond(_ id: UUID, body: Data, type: String, handStudio: Bool, gamepad: Bool = false,
                         published: Bool = false, pocketEditor: Bool = false) {
        guard let connection = connections[id] else { return }
        var connectSources = isStandalone ? "'none'" : "wss://\(endpoint.socketAuthority)"
        let songImportSource = "https://tihulu.github.io https://api.github.com https://raw.githubusercontent.com"
        if handStudio { connectSources = "'self' \(songImportSource)" }
        else if pairedHandsAvailable { connectSources += " 'self'" }
        let scripts = handStudio || pairedHandsAvailable ? "'self' 'wasm-unsafe-eval'" : "'self'"
        let styles = handStudio ? "'self' 'unsafe-inline'" : "'unsafe-inline'"
        let workers = handStudio || pairedHandsAvailable ? "'self'" : "'none'"
        let gamepadPolicy = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' \(songImportSource); frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        // Only the full Pocket editor may exchange a one-scan reply or use
        // the optional encrypted remote performance connection.
        let pairingSources = pocketEditor ? " wss://ntfy.sh https://ntfy.sh wss://broker.emqx.io:8084/mqtt" : ""
        // The offline QR reader decodes a local File via URL.createObjectURL.
        let imageSources = pocketEditor ? "'self' data: blob:" : "'self' data:"
        let publishedPolicy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src \(imageSources); media-src 'self' blob:; connect-src 'self' \(songImportSource)\(pairingSources); frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        let headers = [
            "HTTP/1.1 200 OK", "Content-Type: " + type, "Content-Length: " + String(body.count),
            "Connection: close", "Cache-Control: no-store", "Referrer-Policy: no-referrer",
            "X-Content-Type-Options: nosniff", "X-Frame-Options: DENY",
            "Permissions-Policy: camera=(self), microphone=(), geolocation=()",
            published ? "Content-Security-Policy: " + publishedPolicy : gamepad ? "Content-Security-Policy: " + gamepadPolicy : "Content-Security-Policy: default-src 'none'; script-src \(scripts); style-src \(styles); worker-src \(workers); connect-src \(connectSources); media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        ].joined(separator: "\r\n") + "\r\n\r\n"
        if handStudio && body.count >= 1024 * 1024 {
            // The model and WASM may take longer than the request-header timeout on Wi-Fi.
            largeTransfers.insert(id)
            queue.asyncAfter(deadline: .now() + .seconds(60)) { [weak self] in self?.close(id) }
        }
        connection.send(content: Data(headers.utf8), isComplete: false, completion: .idempotent)
        connection.send(content: body, completion: .contentProcessed { [weak self] _ in self?.close(id) })
    }
    private func close(_ id: UUID) {
        largeTransfers.remove(id)
        guard let connection = connections.removeValue(forKey: id) else { return }
        connectionBudget.close(id)
        connection.stateUpdateHandler = nil
        connection.cancel()
    }
    public func stop() { queue.async { [self] in shutdown(failed: false) } }
    private func shutdown(failed: Bool) {
        guard !stopped else { return }
        stopped = true
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        listener = nil
        for id in Array(connections.keys) { close(id) }
        setStatus(failed ? .failed : .stopped)
    }
    private static let localPage = page.replacingOccurrences(of: "<body><h1>Tihulu Instrument Remote</h1>",
        with: "<body class=\"localWebcam\"><h1>Mac Camera</h1>")
    private static let localScript = script.replacingOccurrences(of: "__WEBCAM_STANDALONE__", with: "yes")

    /// Single-file representation retained for existing offline consumers.
    public static var standaloneWebcamMusicPage: String {
        localPage.replacingOccurrences(of: "<script src=\"/control.js\" defer></script>",
                                       with: "<script>" + localScript + "</script>")
    }

    private static let mobileHandStudio = #"""
<section id="unpairedHandStudio" class="pairingOnly" aria-labelledby="localPlayTitle">
<h2 id="localPlayTitle">Play on this device</h2>
<p>Play notes and chords through this device’s speakers.</p>
<a href="/gesture/index.html">Open Hand Studio</a>
<a href="/gesture/drums.html">Drum Pads &amp; Air Drums on this device</a>
</section>
<details id="localKeyboardTools"><summary>Keyboard &amp; MIDI tools</summary>
"""#

    private static let page = #"""
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>TIHULU Remote</title>
<style>
:root{color-scheme:dark; font:16px system-ui; background:#171717;color:#f5f5f5}
body{margin:0 auto;max-width:1100px;padding:16px max(12px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
[hidden]{display:none!important}
#remoteBar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:4px;padding:max(4px,env(safe-area-inset-top)) 0 4px;background:#171717;border-bottom:1px solid #555}
#remoteBar nav{display:flex;flex:1 1 220px;gap:4px}
#remoteBar button{min-height:44px;min-width:44px;margin:0;padding:6px 10px}
#remoteBar nav button{flex:1}
#remoteBar button[aria-pressed=true]{border-color:#79c9a5;background:#28513f}
#remoteFeedback{margin:8px 0 12px}
#remoteFeedback p{margin:4px 0}
#remoteFeedback p:empty{display:none}
#connectionView:has(#connect:disabled) :is(#unpairedHandStudio,#localKeyboardTools){display:none}
#unpairedHandStudio{margin-block:8px;padding-block:8px;border-block-start:1px solid #555}
#unpairedHandStudio a{display:inline-flex;align-items:center;min-height:44px;color:#9be1c2;font-weight:600}
#localKeyboardTools{margin-block:12px}
#localKeyboardTools:has(#wmSolo[aria-expanded="true"])>summary{display:none}
@media(max-width:480px){
  #remoteBar nav{flex-basis:100%}
  #remoteBar button{padding-inline:6px}
  #remoteBar nav button,#remoteBar>button{flex:1 0 auto}
}
#playView:not([hidden]){display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
#playView>section{min-width:0;border:1px solid #555;padding:12px;border-radius:12px}
@media(min-width:720px){#playView:not([hidden]){grid-template-columns:repeat(2,minmax(0,1fr))}}
h1{font-size:1.5rem;margin:0 0 6px}
p{color:#c8c8c8;line-height:1.45}label{display:block;margin:12px 0 6px}
input,button{font:inherit;box-sizing:border-box;padding:12px;border-radius:8px;border:1px solid #777;background:#252525;color:inherit}
input{width:100%}button{margin:8px 8px 8px 0}button:disabled{opacity:.45}
#pad{position:relative;height:clamp(180px,42vh,340px);border:1px solid #888;border-radius:12px;background:linear-gradient(90deg,transparent 49.7%,#454545 50%,transparent 50.3%),linear-gradient(transparent 49.7%,#454545 50%,transparent 50.3%),#252525;touch-action:none;user-select:none;display:grid;place-items:center}
#pad[aria-disabled=true]{opacity:.45}#dot{position:absolute;width:22px;height:22px;background:#e34f4f;border:2px solid white;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}#dot[hidden]{display:none}
#releaseAll{min-height:44px;border-color:#e5a33b}small{color:#bdbdbd}
#drumGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}#drumGrid button{margin:0;min-height:80px;padding:8px;touch-action:none;user-select:none;overflow-wrap:anywhere}#drumGrid button[aria-pressed=true]{background:#286b50;border-color:#79c9a5} @media(max-width:420px){#drumGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
#kitBoard{container-type:size;position:relative;height:clamp(250px,48vh,430px);border:1px solid #777;border-radius:12px;background:radial-gradient(#454545 1px,transparent 1px) 0 0/16px 16px;overflow:hidden}
#kitBoard button{position:absolute;margin:0;transform:translate(-50%,-50%);width:clamp(44px,18%,100px);max-width:min(24cqw,30cqh);box-sizing:border-box;aspect-ratio:1;border-radius:50%;padding:3px;touch-action:none;font-size:clamp(10px,2.4vw,14px);background:#303947;border:2px solid #8e9bad;overflow-wrap:anywhere}
#kitBoard[data-mac-layout=true]{box-sizing:border-box;container-type:normal;width:min(100%,430px);height:auto;aspect-ratio:1;margin-inline:auto}
#kitBoard[data-mac-layout=true] button{max-width:none;min-width:0;min-height:0;padding:2px;overflow:hidden}
#kitBoard button[data-cymbal=true]{background:#66512a;border-color:#d9b65c}
#kitBoard button[data-selected=true]{outline:3px solid #79c9a5;outline-offset:2px}
#kitBoard button[data-hit=true]{background:#286b50;border-color:#79c9a5}
#kitEditor label{display:block}#kitEditor button{min-height:44px}
#pianoBoard{position:relative;height:clamp(145px,30vh,240px);touch-action:none;user-select:none}
#pianoBoard button{position:absolute;margin:0;border-radius:0 0 6px 6px;padding:0 0 8px;display:flex;align-items:flex-end;justify-content:center;touch-action:none;user-select:none;font-size:12px}
#pianoBoard .whiteKey{top:0;height:100%;background:#f1f1f1;color:#252525;border-color:#555;z-index:1}
#pianoBoard .blackKey{top:0;height:60%;background:#222;color:white;border-color:#666;z-index:2}
#pianoBoard button[data-arp-selected=true]{box-shadow:inset 0 -8px #6ba9ed}
#pianoTools{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#pianoTools button{min-height:44px}
#pedalSection[data-synth=true] output[data-dial]{display:grid;place-items:center;position:relative;margin:8px auto;width:68px;height:68px;border-radius:50%;border:5px solid #607b96;background:#292f38;touch-action:none;user-select:none;font-size:11px}
 #pedalSection[data-compact=true] output[data-dial]{width:48px;height:48px;border-width:3px;margin:4px auto}
#pedalSection[data-compact=true] input[type=range]{height:22px}
#synthChoiceGrid{display:flex;flex-wrap:wrap;gap:4px}#synthChoiceGrid button{margin:2px;min-height:40px}
#pedalSection[data-synth=true] output[data-dial]::before{content:"";position:absolute;inset:5px;border-top:3px solid #9bc9fa;border-radius:50%;transform:rotate(var(--dial-angle,0deg));pointer-events:none}
#pianoBoard button[data-scale=true]{border-bottom:7px solid #79a8d2}
#pianoBoard button[aria-pressed=true],#pianoSustain[aria-pressed=true]{background:#286b50;color:white;border-color:#79c9a5}
#pianoBoard[data-strips=true]{display:flex;gap:3px;height:clamp(180px,40vh,340px)}
#pianoBoard[data-strips=true] button{position:static;flex:1 1 0;min-width:0;width:auto!important;height:100%;border-radius:8px;background:#27394a;color:white;font-size:clamp(10px,2vw,16px);padding:0 0 12px}
#pianoBoard[data-strips=true] button[aria-pressed=true]{background:#286b50;border-color:#79c9a5}
#pianoBoard button:focus-visible{outline:3px solid #e5a33b;outline-offset:-4px}
#pedalGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#pedalGrid section{border:1px solid #777;border-radius:10px;padding:8px;min-width:0}
#pedalGrid button{width:100%;margin:4px 0;padding:8px;overflow-wrap:anywhere}
#pedalGrid input[type=range]{padding:8px 0;accent-color:#79c9a5}
#pedalGrid button[data-hold=true]{touch-action:none;user-select:none}
#pedalGrid button[aria-pressed=true]{background:#286b50;border-color:#79c9a5}
@media(max-width:420px){#pedalGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
#playView>section[data-wide=true]{grid-column:1/-1}
#touchSection[data-size=compact] #pad,#pianoSection[data-size=compact] #pianoBoard{height:clamp(130px,28vh,220px)}
#touchSection[data-size=large] #pad,#pianoSection[data-size=large] #pianoBoard{height:clamp(220px,55vh,430px)}
#drumSection[data-size=compact] #drumGrid button{min-height:56px}
#drumSection[data-size=large] #drumGrid button{min-height:110px}
#pedalSection[data-size=compact] #pedalGrid button{min-height:44px}
#pedalSection[data-size=large] #pedalGrid button{min-height:76px}
#drumGrid[data-columns="2"],#pedalGrid[data-columns="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
#drumGrid[data-columns="3"],#pedalGrid[data-columns="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
#drumGrid[data-columns="4"],#pedalGrid[data-columns="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}
@media(max-width:360px){#drumGrid[data-columns="4"],#pedalGrid[data-columns="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}}
#layoutSection select,#playMode{max-width:100%;font:inherit;padding:10px;background:#252525;color:inherit}#playModeSection{grid-column:1/-1;order:-2}#playMode{width:100%;min-height:44px}
#layoutSection button{min-height:44px}
#layoutDragList{display:grid;gap:4px;max-width:460px}
#layoutDragList button{margin:0;text-align:left;touch-action:none;user-select:none}
#customGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#customGrid[data-columns="1"]{grid-template-columns:minmax(0,1fr)}
#customGrid[data-columns="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
@media(max-width:360px){#customGrid[data-columns="3"]{grid-template-columns:repeat(2,minmax(0,1fr))}}
#customGrid>button{margin:0;min-height:76px;touch-action:none;user-select:none;overflow-wrap:anywhere}
#customGrid section{border:1px solid #777;border-radius:10px;padding:8px;min-width:0}
#customGrid section button{width:100%;margin:4px 0;overflow-wrap:anywhere}
#customGrid input[type=range]{width:100%;accent-color:#79c9a5}
#playView input[type=range][data-vertical=true]{writing-mode:vertical-lr;direction:rtl;height:145px;width:44px;display:block;margin:8px auto;padding:0;touch-action:none}
#customGrid button[data-hold=true]{touch-action:none;user-select:none}
#customGrid button[aria-pressed=true]{background:#286b50;border-color:#79c9a5}
#layoutDragList button[data-target=true]{border-color:#e5a33b;background:#4c3820}
.localWebcam #webCameraFacing,.localWebcam label[for="webCameraFacing"]{display:none}
.localWebcam #remoteBar,.localWebcam #connectionView>:not(#wmSoloHost),.localWebcam #remoteFeedback{display:none}.localWebcam #connectionView{display:block}.wmSettings{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(12rem,100%),1fr));gap:.5rem}
body:has(#wmSoloHost>#webcamMusicHost) :is(#remoteBar,#remoteFeedback,.pairingOnly){display:none}
body:not(.localWebcam):has(#wmSoloHost>#webcamMusicHost)>h1{display:none}
body:has(#connectionView:not([hidden])) #remoteBar:has(#navPlay:disabled):has(#disconnect:disabled){display:none}
#connectionView h2{margin:.75rem 0 .25rem}
#connectionView .pairingOnly p{margin:.5rem 0}
#webcamMusicHost select{display:block;width:100%;max-width:100%;box-sizing:border-box;min-height:44px;font:inherit;padding:8px;color:inherit;background:#252525;border:1px solid #777;border-radius:8px}
#webcamMusicHost label{min-width:0}
.wmDestination{display:grid;grid-template-columns:minmax(0,1fr) minmax(6rem,8rem);gap:.75rem;align-items:end}
.wmDestination input{box-sizing:border-box;width:100%;min-height:44px}
@media(max-width:400px){.wmDestination{grid-template-columns:minmax(0,1fr)}}
#wmHint,#wmInputStatus{overflow-wrap:anywhere}
#webCameraStatus{overflow-wrap:anywhere}
#webcamMusicHost[data-playing=true] #webCameraStatus{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
#wmPlayHost{grid-column:1/-1}#wmPlayHost:empty,#wmPlayHost:has(>[hidden]){display:none}
#wmPoseOverlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#wmPoseOverlay[hidden]{display:none}
#wmJamGuide{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:12px}
#wmJamGuide .band{position:absolute;left:0;right:0;border-top:1px solid #ffffff63;box-sizing:border-box;display:flex;align-items:center}
#wmJamGuide .band span{font:600 clamp(10px,2.3vw,14px)/1.12 system-ui;color:#fff;background:#101419dc;padding:1px 4px;max-width:52%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#wmJamGuide .band[data-state=ready]{background:#a5d7ff20}#wmJamGuide .band[data-state=playing]{background:#82f6bc40}
#wmJamGuide .band[data-state=playing] span{color:#101916;background:#adf7d0}
#wmStageHint{position:absolute;right:3px;top:3px;background:#15191de6;color:white;padding:2px 4px;max-width:69%;font:600 clamp(10px,2.4vw,14px)/1.2 system-ui;text-align:right;pointer-events:none}
#wmStageHint:empty,#wmVideoStage:has(video[hidden]) :is(#wmJamGuide,#wmStageHint){display:none}
#wmStageStudio{display:none}body[data-hand-studio=true] #wmStageStudio{display:inline-flex;align-items:center;min-height:44px;color:#a6efcb}
body[data-hand-studio=true] #webcamMusicHost[data-playing=true] #wmStageStudio{display:none}
#wmHandNotes:empty,#wmVoiceNotice:empty{display:none}
#wmHandNotes{position:absolute;inset:auto 0 0;margin:0;padding:4px 8px;z-index:1;border-radius:0 0 12px 12px;background:#141414e6;color:#fff;text-align:center;font-weight:600;white-space:pre-wrap;pointer-events:none}
#wmVideoStage:has(video[hidden]) #wmHandNotes{display:none}
label:has(>#webCameraZoom[hidden]){display:none}
#wmVideoStage{position:relative;max-width:480px}#wmVideoStage video{display:block;width:100%}#wmVideoStage video[hidden]{display:none}
#playView:has(#webcamMusicHost[data-playing=true]) #playModeSection{display:none}
body:has(#wmPlayHost #webcamMusicHost[data-playing=true]) #remoteFeedback{display:none}
#wmPlayHost:has(#webcamMusicHost[data-playing=true]){order:-3}
#webcamMusicHost[data-playing=true] > :is(.wmSettings,#wmHint,#wmKeyboard,p:not([id])),
#webcamMusicHost[data-playing=true] #webCameraPanel > :not(#webCameraStop,#wmVideoStage,#webCameraStatus){display:none}
#webcamMusicHost[data-playing=true] #webCameraStop{margin:0 0 .5rem;min-height:44px}
#webcamMusicHost[data-playing=true] #wmVideoStage{width:min(100%,480px,calc(39vh * var(--camera-aspect,1.3333)));margin-inline:auto}
#webcamMusicHost[data-playing=true] #webCameraVideo{width:100%;height:auto;aspect-ratio:var(--camera-aspect,auto)}
#wmCameraHost #wmVideoStage[data-zones="2"]:has(video:not([hidden]))::after{content:"";position:absolute;inset:0 47%;border-inline:2px dashed white;background:#2225;pointer-events:none}
#wmLinked{min-width:0;border:1px solid #637269;border-radius:8px}
#wmLinked label{display:flex;align-items:center;gap:8px;min-height:44px;margin:0}
#wmLinked input{width:20px;height:20px;accent-color:#85dfb5}
#instrumentMenu>summary{font-weight:650;min-height:44px;line-height:1.4;align-content:center;cursor:pointer}
#instrumentMenu[open]>summary{margin-bottom:8px}
#instrumentCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(12rem,100%),1fr));gap:8px}
#instrumentCards button{display:grid;gap:4px;align-content:center;padding:12px 14px;text-align:left;min-height:58px;margin:0;border:1px solid #556c67;border-left:3px solid #8fdaba;background:#1e302c;color:#f4faf7}
#instrumentCards button span{font-size:.83rem;font-weight:normal;line-height:1.3;color:#c5d8ce}
#moreInstruments>summary{display:list-item;line-height:44px;cursor:pointer;color:#b6cfc3}
#instrumentMenu select{display:block}
#instrumentMenu #combinedControls{min-height:44px}
#playView[data-choosing=true]>:not(#playModeSection){display:none}
#playModeStatus:empty{display:none}
#connectionView .pairingOnly:has(>#secret){padding:8px 12px;border:1px solid #5a766a;border-radius:12px;background:#20312b}
#connectionView #connect{min-height:44px;background:#b0e6c9;color:#13251b;font-weight:650}
</style></head>
<body><h1>Tihulu Instrument Remote</h1>
<div id="remoteBar"><nav aria-label="Controller views"><button id="navPlay" aria-pressed="false" disabled>Play</button><button id="navSetup" aria-pressed="false" disabled>Setup</button><button id="navConnection" aria-pressed="true">Connection</button></nav><button id="releaseAll" aria-label="Release my controls" disabled>Release controls</button><button id="disconnect" disabled>Disconnect</button></div>
<div id="remoteFeedback"><p id="status" role="status" aria-live="polite">Not connected.</p><p id="navStatus" role="status"></p><p id="playWorkloadStatus" role="status"></p></div>
<section id="connectionView"><div class="pairingOnly">
<h2>Connect to your Mac</h2>
<p>On the same Wi-Fi, enter your player’s invitation from the Mac.</p>
<label for="secret">One-time invitation</label>
<input id="secret" type="password" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false">
<button id="connect">Connect</button></div>
<!-- local-hand-studio -->
<button id="wmSolo" type="button" aria-controls="wmSoloHost" aria-expanded="false">Play Webcam Music on this device</button><!-- end-keyboard-tools --><div id="wmSoloHost"></div>
<details class="pairingOnly"><summary>Import a Mac drum kit (optional)</summary><p>In Air Drums Studio, copy the kit code. Paste it here before pairing. This shares layout only, not MIDI assignments or the invitation.</p><label for="kitCode">Kit code</label><input id="kitCode" type="text" maxlength="2048" autocomplete="off" autocapitalize="off" spellcheck="false"><button id="kitImport" type="button">Import kit</button><button id="kitForget" type="button" disabled>Use browser kit instead</button><p id="kitImportStatus" role="status"></p></details>
<div id="webCameraConnectionHost" class="pairingOnly"><details id="webCameraPanel"><summary id="webCameraSummary">Browser camera check (optional)</summary><p id="webCameraDescription">Local camera preview only. No hand recognition, depth or MIDI output in this check. Stop before pairing. Nothing is recorded or sent to the Mac.</p><label for="webCameraFacing">Camera direction</label><select id="webCameraFacing"><option value="environment">Rear</option><option value="user">Front</option></select><label for="webCameraDevice">Available camera</label><select id="webCameraDevice"><option value="">Default camera</option></select><button id="webCameraStart" type="button">Start camera check</button><button id="webCameraStop" type="button" disabled>Stop camera</button><div id="wmVideoStage"><video id="webCameraVideo" muted playsinline autoplay hidden style="width:100%;max-width:480px;border-radius:12px"></video><canvas id="wmPoseOverlay" hidden aria-hidden="true"></canvas><div id="wmJamGuide" aria-hidden="true"></div><span id="wmStageHint" aria-live="off"></span><p id="wmHandNotes" aria-live="off"></p></div><label for="webCameraZoom">Device zoom<input id="webCameraZoom" type="range" hidden disabled></label><p id="webCameraStatus" role="status">Camera off.</p></details></div></section>
<div id="setupView" hidden>
<small id="ackLatency">Mac ACK round trip: no sample.</small>
<section id="mappingSection" hidden><h2>Mapped MIDI destinations</h2><p id="mappingStatus" role="status"></p><pre id="mappingDetails" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></section>
<section id="workloadSection" hidden aria-labelledby="workloadTitle"><h2 id="workloadTitle">Performance combinations</h2>
<p id="workloadStatus" role="status" aria-live="polite">Conservative combinations. No physical latency guarantee.</p>
<button id="workloadMode" type="button" aria-pressed="false" disabled>Enable experimental combinations</button>
<small>Conservative mode allows one touch, drum, piano or pedal surface plus up to two motion streams, or all three motion streams alone. Experimental mode permits additional mapped combinations but may interrupt performance; the same safety limits apply. Change mode only when all controls are disabled and released.</small></section>
<section id="layoutSection" hidden aria-labelledby="layoutTitle"><h2 id="layoutTitle">My performance layout</h2>
<p>Arrange the mapped panels on this browser. Layout does not change Mac mappings or enable any controls.</p>
<p><small>Drag a panel handle to another row to reorder, or use the move buttons below.</small></p>
<div id="layoutDragList" aria-label="Panel reorder handles"></div>
<label for="layoutPanel">Panel</label><select id="layoutPanel"></select>
<button id="layoutUp" type="button">Move earlier</button><button id="layoutDown" type="button">Move later</button>
<button id="layoutWide" type="button" aria-pressed="false">Full width on tablet</button>
<label for="layoutSize">Playing surface size</label><select id="layoutSize"><option value="normal">Normal</option><option value="compact">Compact</option><option value="large">Large</option></select>
<label for="panelSize">Selected panel size</label><select id="panelSize"><option value="inherit">Use overall size</option><option value="compact">Compact</option><option value="normal">Normal</option><option value="large">Large</option></select>
<label for="panelColumns">Selected grid columns</label><select id="panelColumns"><option value="auto">Automatic</option><option value="2">2 columns</option><option value="3">3 columns</option><option value="4">4 columns</option></select>
<fieldset id="customEditor"><legend>Custom performance panel</legend>
<p>Combine up to eight mapped pads and pedal controls. Controls move from their original panels; Mac mappings do not change.</p>
<label for="customColumns">Custom panel columns</label><select id="customColumns"><option value="1">1 column</option><option value="2">2 columns</option><option value="3">3 columns</option></select>
<label for="customAddChoice">Available control</label><select id="customAddChoice"></select><button id="customAdd" type="button">Add to custom panel</button>
<label for="customChoice">Custom panel control</label><select id="customChoice"></select><button id="customUp" type="button">Move earlier</button><button id="customDown" type="button">Move later</button><button id="customRemove" type="button">Return to original panel</button>
<label for="customAlias">Local control label</label><input id="customAlias" type="text" maxlength="32" autocomplete="off"><button id="customAliasApply" type="button">Apply label</button><button id="customAliasClear" type="button">Use Mac label</button><small>Only changes the name displayed on this browser, not the MIDI mapping.</small></fieldset>
<fieldset id="gridOrderEditor" hidden><legend>Individual mapped controls</legend>
<label for="gridControl">Control</label><select id="gridControl"></select>
<button id="gridControlUp" type="button">Move control earlier</button><button id="gridControlDown" type="button">Move control later</button>
<small>Control identities and Mac assignments stay unchanged.</small></fieldset>
<fieldset id="sliderEditor" hidden><legend>Slider configuration</legend>
<label for="sliderChoice">Mapped slider</label><select id="sliderChoice"></select>
<label for="sliderDirection">Orientation</label><select id="sliderDirection"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select>
<label for="sliderDefault">Initial level (%)</label><input id="sliderDefault" type="number" min="0" max="100" step="1" inputmode="numeric" value="100">
<button id="sliderApply" type="button">Apply slider settings</button>
<small>Initial level is sent only after explicit pedal activation.</small></fieldset>
<fieldset id="pedalBehavior"><legend>Pedal switch behavior</legend><label for="pedalMode3">Sustain</label><select id="pedalMode3"><option value="toggle">Toggle</option><option value="hold">Hold</option></select>
<label for="pedalMode4">Switch A</label><select id="pedalMode4"><option value="toggle">Toggle</option><option value="hold">Hold</option></select>
<label for="pedalMode5">Switch B</label><select id="pedalMode5"><option value="toggle">Toggle</option><option value="hold">Hold</option></select>
<small>Changes how the button sends its active state. The Mac still defines its MIDI assignment and behavior.</small></fieldset>
<button id="layoutSave" type="button">Save on this browser</button><button id="layoutReset" type="button">Reset layout</button>
<p id="layoutStatus" role="status"></p><small>Only presentation preferences are stored locally. Release and disable controls before editing. No invitation, mapping or device name is stored.</small></section></div>
<div id="playView" hidden><section id="playModeSection" data-wide="true" aria-label="Choose an instrument">
<details id="instrumentMenu" open><summary id="instrumentTitle">Choose an instrument</summary>
<div id="instrumentCards"></div>
<details id="moreInstruments"><summary>More instruments and layouts</summary><label for="playMode">All performance modes</label><select id="playMode" disabled aria-describedby="playModeStatus"></select>
<button id="combinedControls" type="button">Open combined controls</button></details>
</details><p id="playModeStatus" role="status"></p></section><div id="wmPlayHost"><section id="webcamMusicHost" hidden data-wide="true" aria-labelledby="wmTitle">
<h2 id="wmTitle">Webcam Music</h2>
<a id="wmStageStudio" href="/gesture/index.html" rel="noreferrer">Open Hand Studio on this device · finger chords, custom slots &amp; multi-gesture Helper</a>
<div class="wmSettings">
<label>Camera role <select id="wmRole"><option value="notes">Notes only · Jam MIDI</option><option value="helper">Helper only · keyboard or instrument</option><option value="synth">Synth · this device</option></select></label>
<label>Hands <select id="wmHands"><option value="1">One · full frame</option><option value="2">Two · left and right zones</option></select></label>
<label id="wmTrackingLabel" hidden>Tracking source<select id="wmTracking"><option value="hands">Hand landmarks · pinch to play</option><option value="zones">Background zones · clear frame to calibrate</option></select></label>
<label id="wmToneLabel">Sound <select id="wmTone"><option value="flute">Flute</option><option value="bass">Bass</option><option value="lead">Lead</option></select></label>
<label id="wmLaneLabel">First hand <select id="wmLane"></select></label>
<label id="wmSecondLabel">Second hand <select id="wmSecond"></select></label>
<fieldset id="wmLinked" hidden><legend>Also control with first-hand height</legend><label id="wmLinkRow0"><input id="wmLink0" type="checkbox"><span id="wmLinkName0"></span></label><label id="wmLinkRow1"><input id="wmLink1" type="checkbox"><span id="wmLinkName1"></span></label><label id="wmLinkRow2"><input id="wmLink2" type="checkbox"><span id="wmLinkName2"></span></label><label id="wmLinkRow3"><input id="wmLink3" type="checkbox"><span id="wmLinkName3"></span></label></fieldset>
</div>
<p id="wmVoiceNotice" role="status"></p>
<details id="wmKeyboard" hidden><summary id="wmMIDITitle">MIDI devices</summary>
<button type="button" id="wmUseLogic" hidden>Use Logic Pro Virtual In</button>
<button type="button" id="wmFindInput">Find MIDI devices</button>
<label id="wmInputLabel">Keyboard input <select id="wmInput"><option value="">Camera only</option></select></label>
<div class="wmDestination">
<label id="wmOutputLabel" hidden>Send camera MIDI to <select id="wmOutput" aria-describedby="wmHint"><option value="">Choose a destination</option></select></label>
<label id="wmChannelLabel" hidden>MIDI channel <input id="wmChannel" type="number" step="1" min="1" max="16" value="1"></label>
</div>
<button id="wmTestOutput" type="button" hidden disabled>Send test note</button>
<button id="wmInputPlay" type="button" hidden>Play selected MIDI input without browser camera</button>
<p id="wmInputStatus" role="status"></p></details>
<p id="wmHint" aria-live="polite"></p>
<p>Keep the camera still. Start with the playing area empty. When ready, bring a hand into a zone and raise it for higher notes or control values. Withdraw it to release. Use a clear background.</p>
<button id="wmRetry" type="button" hidden>Retry release on original MIDI output</button><div id="wmCameraHost"></div><p id="wmStatus" role="status">Ready to set up.</p>
</section>
</div><section id="webCameraPlayHost" hidden data-wide="true"><h2>Camera motion helper (experimental)</h2><p>Keep the device stationary. Image change controls a mapped continuous pedal. Not hand recognition or depth. Stop to change lens or zoom.</p><label for="webCameraTarget">Assigned helper</label><select id="webCameraTarget"></select><label for="webCameraExtra1">Additional helper 1 (optional)</label><select id="webCameraExtra1"></select><label for="webCameraExtraMetric1">Additional control 1</label><select id="webCameraExtraMetric1"><option value="x">Motion X</option><option value="y">Motion Y</option><option value="amount">Motion amount</option></select><label for="webCameraExtraInvert1"><input id="webCameraExtraInvert1" type="checkbox" style="width:auto"> Invert additional control 1</label><label for="webCameraExtraGain1">Additional control 1 gain</label><select id="webCameraExtraGain1"><option value="1">100%</option><option value="0.5">50%</option><option value="1.5">150%</option><option value="2">200%</option></select><label for="webCameraExtra2">Additional helper 2 (optional)</label><select id="webCameraExtra2"></select><label for="webCameraExtraMetric2">Additional control 2</label><select id="webCameraExtraMetric2"><option value="y">Motion Y</option><option value="x">Motion X</option><option value="amount">Motion amount</option></select><label for="webCameraExtraInvert2"><input id="webCameraExtraInvert2" type="checkbox" style="width:auto"> Invert additional control 2</label><label for="webCameraExtraGain2">Additional control 2 gain</label><select id="webCameraExtraGain2"><option value="1">100%</option><option value="0.5">50%</option><option value="1.5">150%</option><option value="2">200%</option></select><label for="webCameraMetric">Motion control</label><select id="webCameraMetric"><option value="amount">Motion amount</option><option value="x">Motion position X</option><option value="y">Motion position Y (up)</option></select><label for="webCameraGain">Primary control gain</label><select id="webCameraGain"><option value="1">100%</option><option value="0.5">50%</option><option value="1.5">150%</option><option value="2">200%</option></select><label for="webCameraSensitivity">Sensitivity</label><select id="webCameraSensitivity"><option value="normal">Normal</option><option value="fine">Sensitive</option><option value="low">Low</option></select><label for="webCameraRegion">Detection region</label><select id="webCameraRegion"><option value="full">Full frame</option><option value="center">Center</option><option value="left">Left half</option><option value="right">Right half</option></select><label for="webCameraDesiredZoom">Performance zoom factor (optional)</label><input id="webCameraDesiredZoom" type="number" min="0.1" step="any" inputmode="decimal" placeholder="Device default"><small>Applied and verified before performance starts; unsupported values are rejected.</small><label for="webCameraCalibration">Startup calibration</label><select id="webCameraCalibration"><option value="quiet">Require quiet frame baseline</option><option value="direct">Direct (experimental)</option></select><label><input id="webCameraLight" type="checkbox" style="width:auto"> Reduce uniform lighting changes</label><label><input id="webCameraInvert" type="checkbox" style="width:auto"> Invert active output</label><button id="webCameraSave" type="button">Save sensor settings locally</button><button id="webCameraLoad" type="button">Load saved sensor settings</button><button id="webCameraReset" type="button">Reset sensor settings</button><p id="webCameraProfileStatus" role="status"></p><small>Stores calibration and display preferences only; not camera IDs, MIDI assignments or invitations. Load never starts capture.</small><p id="webCameraMotionStatus" role="status">Off.</p></section><section id="customSection" hidden data-wide="true" aria-labelledby="customTitle"><h2 id="customTitle">My performance panel</h2>
<p>Enable the mapped control families separately. Existing workload limits still apply.</p>
<button id="customDrumEnable" type="button" disabled>Enable drum pads</button><button id="customPedalEnable" type="button" disabled>Enable pedalboard</button>
<button id="customDrumRelease" type="button" disabled>Release all drum pads</button><button id="customPedalRelease" type="button" disabled>Release all pedals</button>
<div id="customGrid"></div></section><section id="touchSection" hidden><div id="pad" aria-label="XY touch surface" aria-disabled="true"><span>Touch and move</span><div id="dot" hidden></div></div>
<p><small>X and Y control the mapped instrument. Lift to release. One contact only.</small></p></section>
<section id="drumSection" hidden aria-labelledby="drum-title"><h2 id="drum-title">Drum Pads</h2>
<button id="drumEnable" disabled>Enable drum pads</button><button id="drumRelease" disabled>Release all pads</button>
<p id="drumStatus" role="status">Off.</p><div id="drumGrid"><button id="drum0" type="button" aria-pressed="false" disabled>1 · Kick</button><button id="drum1" type="button" aria-pressed="false" disabled>2 · Snare</button><button id="drum2" type="button" aria-pressed="false" disabled>3 · Closed Hi-Hat</button><button id="drum3" type="button" aria-pressed="false" disabled>4 · Open Hi-Hat</button><button id="drum4" type="button" aria-pressed="false" disabled>5 · Low Tom</button><button id="drum5" type="button" aria-pressed="false" disabled>6 · High Tom</button><button id="drum6" type="button" aria-pressed="false" disabled>7 · Crash</button><button id="drum7" type="button" aria-pressed="false" disabled>8 · Ride</button></div>
<div id="drumPadGuide"><p>Only pads mapped for this paired device are available. Pad numbers identify controls, not assumed MIDI notes. Actual destinations are listed in Setup when shared.</p>
<small>Multiple fingers supported. Hold a pad to sustain its note; lift to release. Fixed host velocity, no pressure sensing. Release all clears pending hits.</small></div>
<div id="airStickSection" hidden><output id="stickLastHit" aria-live="off"></output><p id="kitMacInfo" role="status" hidden></p><button id="kitMacUseLocal" type="button" hidden>Use browser kit instead</button><div id="kitBoard" aria-label="Assigned drum kit"></div>
<button id="kitEdit" type="button" aria-pressed="false">Edit kit layout</button><div id="kitEditor" hidden>
<label for="kitPart">Kit element</label><select id="kitPart"></select><button id="kitAdd" type="button">Add to layout</button><button id="kitRemove" type="button">Remove from layout</button>
<label for="kitX">Horizontal position</label><input id="kitX" type="range" min="12" max="88" step="1">
<label for="kitY">Vertical position</label><input id="kitY" type="range" min="15" max="85" step="1">
<label for="kitSize">Element size</label><input id="kitSize" type="range" min="12" max="24" step="1">
<button id="kitSave" type="button">Save layout on this browser</button><button id="kitReset" type="button">Reset kit</button><p id="kitStatus" role="status"></p>
<small>Drag a visible element or adjust its position and size. Add/remove changes presentation only; the Mac owns MIDI assignments. Only assigned pads can be added.</small></div>
<label for="airStickPad">Assigned strike pad</label><select id="airStickPad"></select><label for="airStickSensitivity">Strike sensitivity</label><select id="airStickSensitivity"><option value="6">Soft strokes</option><option value="8" selected>Normal strokes</option><option value="11">Firm strokes</option></select><label for="airStickResponse">Stroke response</label><select id="airStickResponse"><option value="rebound">Natural rebound</option><option value="quiet">Quiet reset</option></select><button id="airStickStart" type="button" disabled>Enable air stick</button><button id="airStickStop" type="button" disabled>Stop air stick</button><p id="airStickStatus" role="status">Off.</p><small>Select a mapped pad, hold still briefly to arm, then make small strokes. Natural rebound prepares the next stroke without holding still each time. The paired connection waits for each note to release before another hit; velocity is set by the Mac. Stop the air stick to change its sensitivity or response.</small></div></section>
<section id="pianoSection" hidden aria-labelledby="piano-title"><h2 id="piano-title">Piano</h2>
<button id="pianoEnable" disabled>Enable piano</button><button id="pianoRelease" disabled>Release keys &amp; pedal</button>
<p id="pianoStatus" role="status">Off.</p>
<div id="pianoBoard" aria-label="Piano keyboard"><button id="piano0" class="whiteKey" type="button" style="left:0%;width:12.5%" aria-pressed="false" disabled></button><button id="piano2" class="whiteKey" type="button" style="left:12.5%;width:12.5%" aria-pressed="false" disabled></button><button id="piano4" class="whiteKey" type="button" style="left:25%;width:12.5%" aria-pressed="false" disabled></button><button id="piano5" class="whiteKey" type="button" style="left:37.5%;width:12.5%" aria-pressed="false" disabled></button><button id="piano7" class="whiteKey" type="button" style="left:50%;width:12.5%" aria-pressed="false" disabled></button><button id="piano9" class="whiteKey" type="button" style="left:62.5%;width:12.5%" aria-pressed="false" disabled></button><button id="piano11" class="whiteKey" type="button" style="left:75%;width:12.5%" aria-pressed="false" disabled></button><button id="piano12" class="whiteKey" type="button" style="left:87.5%;width:12.5%" aria-pressed="false" disabled></button><button id="piano1" class="blackKey" type="button" style="left:8.6%;width:7.8%" aria-pressed="false" disabled></button><button id="piano3" class="blackKey" type="button" style="left:21.1%;width:7.8%" aria-pressed="false" disabled></button><button id="piano6" class="blackKey" type="button" style="left:46.1%;width:7.8%" aria-pressed="false" disabled></button><button id="piano8" class="blackKey" type="button" style="left:58.6%;width:7.8%" aria-pressed="false" disabled></button><button id="piano10" class="blackKey" type="button" style="left:71.1%;width:7.8%" aria-pressed="false" disabled></button></div>
<button id="pianoSustain" type="button" aria-pressed="false" disabled>Sustain (hold)</button>
<button id="octaveDown" disabled>Octave −</button><span id="octaveLabel">C3–C4</span><button id="octaveUp" disabled>Octave +</button>
<div id="pianoTools"><button id="pianoArp" type="button" aria-pressed="false" disabled>Arp</button><button id="pianoChord" type="button" aria-pressed="false" disabled>Chord</button><button id="pianoSynth" type="button" aria-pressed="false" disabled>Show synth controls</button><button id="synthCompact" type="button" aria-pressed="false" hidden>Compact knobs</button></div><div id="synthChoices" hidden><small>Visible controls (edit while pedals are off)</small><div id="synthChoiceGrid"></div></div>
<label for="pianoScale">Scale guide (visual only)</label><select id="pianoScale"><option value="all">Chromatic</option><option value="major">Major</option><option value="minor">Natural minor</option><option value="pentatonic">Major pentatonic</option></select>
<label for="pianoRoot">Root note</label><select id="pianoRoot"><option value="0">C</option><option value="1">C♯</option><option value="2">D</option><option value="3">D♯</option><option value="4">E</option><option value="5">F</option><option value="6">F♯</option><option value="7">G</option><option value="8">G♯</option><option value="9">A</option><option value="10">A♯</option><option value="11">B</option></select>
<button id="pianoStrips" aria-pressed="false" disabled>Note strips</button>
<small id="pianoStripHint" hidden>Slide between assigned notes or hold multiple fingers. Lift to release; leaving the surface releases that finger. Discrete notes only, no independent pitch bend. Change layouts when all notes and pedal are released.</small>
<p>Only keys and sustain mapped for this paired device are available. Key positions identify logical controls. Scale hints are available only for a verified default pitch mapping.</p>
<small id="pianoManualHint">Hold multiple keys or the pedal. Lift to release. Octave changes are available only after all piano messages are acknowledged. Scale guide does not alter MIDI routing.</small>
<div id="phraseSection" hidden><h3 id="phraseTitle">Chord pads</h3>
<div id="chordGrid"><button id="chord0" type="button" disabled></button><button id="chord1" type="button" disabled></button><button id="chord2" type="button" disabled></button><button id="chord3" type="button" disabled></button></div>
<div id="phraseTransport" hidden><label for="phraseTempo">Tempo</label><select id="phraseTempo"><option value="60">60 BPM</option><option value="90">90 BPM</option><option value="120" selected>120 BPM</option><option value="150">150 BPM</option></select><label id="arpLabel" for="arpChoice">Arpeggio chord</label><select id="arpChoice"></select><div id="arpKeyboardTools" hidden><button id="arpClear" type="button">Clear selected notes</button><label for="arpDirection">Direction</label><select id="arpDirection"><option value="up">Up</option><option value="down">Down</option><option value="bounce">Up / down</option></select><label for="arpRate">Rate</label><select id="arpRate"><option value="8">1/8</option><option value="4">1/4</option><option value="16">1/16</option><option value="12">1/8 triplet</option></select><label for="arpSwing">Swing</label><select id="arpSwing"><option value="50">Straight (50%)</option><option value="55">55%</option><option value="60">60%</option></select><p id="arpSelected" role="status"></p></div><div id="sequenceSteps"><label for="phraseStep0">Step 1</label><select id="phraseStep0"></select><label for="phraseStep1">Step 2</label><select id="phraseStep1"></select><label for="phraseStep2">Step 3</label><select id="phraseStep2"></select><label for="phraseStep3">Step 4</label><select id="phraseStep3"></select><label for="phraseStep4">Step 5</label><select id="phraseStep4"></select><label for="phraseStep5">Step 6</label><select id="phraseStep5"></select><label for="phraseStep6">Step 7</label><select id="phraseStep6"></select><label for="phraseStep7">Step 8</label><select id="phraseStep7"></select></div><button id="phraseStart" aria-describedby="phraseStatus" type="button" disabled>Start loop</button><button id="phraseStop" type="button" disabled>Stop loop</button></div>
<p id="phraseStatus" role="status">Off.</p><small>Only mapped logical keys are used. Actual pitch depends on Mac mapping. Browser clock, no DAW synchronization; delayed playback stops instead of replaying old notes.</small></div></section>
<section id="pedalSection" hidden aria-labelledby="pedal-title"><h2 id="pedal-title">Pedalboard</h2>
<p>Only pedals mapped for this paired device are available. These are MIDI controls, not audio effects. Labels identify logical controls; actual destinations depend on the Mac mapping.</p>
<button id="pedalEnable" disabled>Enable pedalboard</button><button id="pedalRelease" disabled>Release all pedals</button>
<p id="pedalStatus" role="status">Off.</p>
<div id="pedalGrid"><section id="pedalCell0"><label for="pedalLevel0">Expression</label><button id="pedalToggle0" type="button" aria-pressed="false" disabled>Activate</button><input id="pedalLevel0" type="range" min="0" max="100" step="1" value="100" disabled><output id="pedalValue0" for="pedalLevel0">100%</output></section><section id="pedalCell1"><label for="pedalLevel1">Volume</label><button id="pedalToggle1" type="button" aria-pressed="false" disabled>Activate</button><input id="pedalLevel1" type="range" min="0" max="100" step="1" value="100" disabled><output id="pedalValue1" for="pedalLevel1">100%</output></section><section id="pedalCell2"><label for="pedalLevel2">Wah / Filter</label><button id="pedalToggle2" type="button" aria-pressed="false" disabled>Activate</button><input id="pedalLevel2" type="range" min="0" max="100" step="1" value="0" disabled><output id="pedalValue2" for="pedalLevel2">0%</output></section><section id="pedalCell3"><p>Sustain</p><button id="pedalToggle3" type="button" aria-pressed="false" disabled>Off</button></section><section id="pedalCell4"><p>Switch A</p><button id="pedalToggle4" type="button" aria-pressed="false" disabled>Off</button></section><section id="pedalCell5"><p>Switch B</p><button id="pedalToggle5" type="button" aria-pressed="false" disabled>Off</button></section></div>
<small>Each control is explicitly activated; sliders retain their position until released. Sustain and FX switches use the Hold or Toggle behavior selected in Setup. Release sends the Mac-defined neutral or restores another owner's value. For motion-controlled wah, map tilt pitch to CC74 on the Mac and use Pocket Wah below instead of activating the manual wah slider. If both are mapped, existing host priority rules apply.</small></section>
<section id="tiltSection" hidden aria-labelledby="tilt-title"><h2 id="tilt-title">Pocket Wah / Tilt</h2>
<p>First map a phone or tablet tilt axis on the Mac. Hold the phone comfortably, nearly upright or flat but away from extreme angles, then enable and calibrate. Touch and tilt can be used together. Release either control independently.</p>
<button id="motionStart" disabled>Enable &amp; calibrate tilt</button><button id="motionStop" disabled>Release tilt</button>
<label for="tiltMeter">Relative pitch (before Mac mapping)</label><meter id="tiltMeter" min="0" max="1" value="0.5" style="width:100%;height:24px"></meter>
<p id="motionStatus" role="status">Motion off.</p><small>Motion is opt-in, sent only to the paired Mac. No microphone, camera or storage. The host decides MIDI routing.</small></section>
<section id="inertialSection" hidden aria-labelledby="inertial-title"><h2 id="inertial-title">Motion dynamics</h2>
<p>Map acceleration magnitude or rotation magnitude on the Mac first. Each control is optional and separately released. Gravity-free acceleration is required; missing readings are not simulated.</p>
<div id="accelSection" hidden><label for="accelMeter">Acceleration · 0–20 m/s²</label><meter id="accelMeter" min="0" max="1" value="0" style="width:100%;height:24px"></meter>
<button id="accelStart" disabled>Enable acceleration</button><button id="accelStop" disabled>Release acceleration</button><p id="accelStatus" role="status">Off.</p></div>
<div id="rotationSection" hidden><label for="rotationMeter">Rotation speed · 0–360°/s</label><meter id="rotationMeter" min="0" max="1" value="0" style="width:100%;height:24px"></meter>
<button id="rotationStart" disabled>Enable rotation</button><button id="rotationStop" disabled>Release rotation</button><p id="rotationStatus" role="status">Off.</p></div>
<p id="airDrumNotice" hidden>Air Drums is mapped: enabling acceleration can trigger notes. Use gentle controlled movements.</p><small>Live meters are before Mac mapping. Use only the sensors your instrument maps. If the Mac instrument maps Air Drums, enabling acceleration also enables motion-triggered notes. Hold your device securely; use small controlled motions. Never strike a surface with it.</small></section>
</div><script src="/control.js" defer></script></body></html>
"""#
    private static let script = #"""
"use strict";
(() => {
  // A compact Pocket browser invitation is single-use and expires on the Mac.
  // Remove the fragment immediately. It never enters the HTTPS request or saved settings.
  let scannedInvitation = (() => {
    const fragment = typeof location !== "undefined" && location.hash;
    if (typeof fragment !== "string" || !fragment.startsWith("#pocket=")) return null;
    const hasQuery = Boolean(location.search);
    try { history.replaceState(null, "", location.pathname); } catch { return null; }
    if ("__POCKET_INVITE_QR__" !== "enabled" || "__GROUP_NEUTRAL__" === "enabled" ||
        !window.isSecureContext || window.top !== window || location.pathname !== "/" ||
        hasQuery || document.hidden) return null;
    return /^#pocket=[0-9a-f]{64}$/.test(fragment) ? fragment.slice(8) : "";
  })();
  const get = id => document.getElementById(id);
  const pad=get("pad"), dot=get("dot"), secret=get("secret"), connect=get("connect"), disconnect=get("disconnect"), status=get("status");
  let ws=null, admitted=false, pending=false, sequence=0, pointer=null, position=null, timer=null, deadline=null, lastSend=0;
  const cameraPanel=get("webCameraPanel"),cameraFacing=get("webCameraFacing"),cameraDevice=get("webCameraDevice"),cameraStart=get("webCameraStart"),cameraStop=get("webCameraStop"),cameraVideo=get("webCameraVideo"),cameraZoom=get("webCameraZoom"),cameraStatus=get("webCameraStatus");
  let cameraStream=null,cameraEpoch=0,cameraPending=false,cameraInFlight=false,cameraZoomPending=false,cameraDevices=[],cameraZoomRange=null;
  const cameraTarget=get("webCameraTarget"),cameraMotionStatus=get("webCameraMotionStatus");
  const cameraMetric=get("webCameraMetric"),cameraSensitivity=get("webCameraSensitivity"),cameraRegion=get("webCameraRegion"),cameraLight=get("webCameraLight"),cameraInvert=get("webCameraInvert"),cameraCalibration=get("webCameraCalibration"),cameraDesiredZoom=get("webCameraDesiredZoom");
  const cameraExtra=[get("webCameraExtra1"),get("webCameraExtra2")],cameraExtraMetric=[get("webCameraExtraMetric1"),get("webCameraExtraMetric2")];
  const cameraGains=[get("webCameraGain"),get("webCameraExtraGain1"),get("webCameraExtraGain2")],cameraExtraInvert=[get("webCameraExtraInvert1"),get("webCameraExtraInvert2")];
  const cameraSave=get("webCameraSave"),cameraLoad=get("webCameraLoad"),cameraReset=get("webCameraReset"),cameraProfileStatus=get("webCameraProfileStatus");
  const cameraProfileKey="tihulu.remote.camera-settings.v1";
  let cameraConfig=null,cameraBaseline=0,cameraArmed=false,cameraSetupTimer=null,cameraGeometry=null,cameraTrackSettings=null;
  function clearCameraSetupTimer(){if(cameraSetupTimer!==null)clearTimeout(cameraSetupTimer);cameraSetupTimer=null;}
  let cameraHelper=false,cameraHost="connection",cameraTargetKey="",cameraLane=-1,cameraFrameId=null,cameraContext=null,cameraSamples=null,cameraAt=null,cameraStartedAt=0,cameraMediaTime=-Infinity,cameraQuiet=0,cameraReleaseAt=null;
  // Background reference is local to this capture. Spatial zones stay fixed when hands cross.
  function webcamZones(handCount) {
    const width = 32, height = 24, size = width * height;
    const background = new Uint8Array(size * 3);
    const foreground = new Uint8Array(size);
    const queue = new Uint16Array(size);
    const bins = Array.from({length: handCount}, () => ({current: -1, next: -1, frames: 0, rearm: 0}));
    let quietFrames = 0, ready = false, clearFramesNeeded = 0;
    function zone(x) {
      if (handCount === 1) return 0;
      return x < 15 ? 0 : x > 16 ? 1 : -1;
    }
    function read(bytes, noteCount) {
      if (bytes.length !== size * 4) throw Error("Unexpected camera sample size");
      let changed = 0;
      for (let i = 0; i < size; i++) {
        const c = i * 4, b = i * 3;
        const distance = Math.max(Math.abs(bytes[c] - background[b]), Math.abs(bytes[c+1] - background[b+1]), Math.abs(bytes[c+2] - background[b+2]));
        foreground[i] = distance > 36 ? 1 : 0;
        changed += foreground[i];
        if (!ready) {
          background[b] = bytes[c]; background[b+1] = bytes[c+1]; background[b+2] = bytes[c+2];
        }
      }
      const hands = Array(handCount).fill(null);
      if (!ready) {
        quietFrames = changed <= 3 ? quietFrames + 1 : 0;
        ready = quietFrames >= 6;
        return {hands, ready, obstructed: false};
      }
      if (clearFramesNeeded) {
        clearFramesNeeded = changed <= 3 ? clearFramesNeeded - 1 : 2;
        return {hands, ready, waitingForClear: clearFramesNeeded > 0};
      }
      // A lighting change or a moving camera must never become a note in every zone.
      const obstructed = changed > size * 0.42;
      const blobs = Array(handCount).fill(0);
      if (!obstructed) {
        for (let i = 0; i < size; i++) {
          if (!foreground[i]) continue;
          let end = 1, totalY = 0, totalX = 0;
          let lowX = width, highX = -1;
          queue[0] = i; foreground[i] = 0;
          for (let j = 0; j < end; j++) {
            const p = queue[j], x = p % width, y = Math.floor(p / width);
            totalY += y; totalX += x; lowX = Math.min(lowX,x); highX = Math.max(highX,x);
            if (x > 0 && foreground[p-1]) { foreground[p-1] = 0; queue[end++] = p-1; }
            if (x+1 < width && foreground[p+1]) { foreground[p+1] = 0; queue[end++] = p+1; }
            if (y > 0 && foreground[p-width]) { foreground[p-width] = 0; queue[end++] = p-width; }
            if (y+1 < height && foreground[p+width]) { foreground[p+width] = 0; queue[end++] = p+width; }
          }
          if (end < 5) continue;
          const side = zone(lowX);
          if (side < 0 || side !== zone(highX)) {
            for (let x = lowX; x <= highX; x++) if (zone(x) >= 0) blobs[zone(x)] += 2;
            continue;
          }
          blobs[side]++;
          if (end > size * 0.32 / handCount) { blobs[side]++; continue; }
          hands[side] = {height: 1 - (totalY / end + 0.5) / height, x: (totalX / end + 0.5) / width};
        }
      }
      for (let i = 0; i < handCount; i++) {
        const gate = bins[i], hand = hands[i];
        if (obstructed || blobs[i] > 1) gate.rearm = 2;
        else if (!blobs[i] && gate.rearm) gate.rearm--;
        if (gate.rearm || blobs[i] !== 1 || !hand) {
          hands[i] = null; gate.current = -1; gate.next = -1; gate.frames = 0; continue;
        }
        const value = hand.height * noteCount;
        const key = gate.current >= 0 && value >= gate.current - 0.15 && value < gate.current + 1.15
          ? gate.current : Math.min(noteCount - 1, Math.floor(value));
        gate.frames = gate.next === key ? Math.min(2, gate.frames + 1) : 1;
        gate.next = key;
        if (gate.frames === 2) gate.current = key;
        if (gate.current < 0) hands[i] = null;
        else hand.key = gate.current;
      }
      return {hands, ready, obstructed};
    }
    read.afterGap = () => {
      // Keep the calibrated scene. A hand held through a gap is not a new gesture.
      for (const gate of bins) {
        gate.current = gate.next = -1;
        gate.frames = gate.rearm = 0;
      }
      if (ready && !clearFramesNeeded) clearFramesNeeded = 2;
      else if (!ready) quietFrames = 0;
    };
    return read;
  }
  // This instrument has its own output. It does not open a MIDI output port or send Jam notes.
  function webcamSynth(tone, handSlots = 2, notifyKeyboardLimit = () => {}) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw Error("Audio is unavailable");
    const context = new Audio();
    const voices = new Map(), sustained = new Set(), lifted = new Set();
    const bend = Array(16).fill(0), modulation = Array(16).fill(0), vibratos = new Map();
    const maxVoices = 18, keyboardLimit = maxVoices - handSlots;
    const fading = new Set();
    let keyboardVoices = 0, limitedChannel = null;
    function markKeyboardLimit(channel) {
      const wasLimited = limitedChannel !== null;
      limitedChannel = channel;
      if (wasLimited !== (channel !== null)) notifyKeyboardLimit(channel === null ? 0 : keyboardLimit);
    }
    const patches = {flute: ["sine", 0, 3200], bass: ["triangle", -12, 1100], lead: ["sawtooth", 0, 1900]};
    const [wave, transpose, cutoff] = patches[tone];
    const filter = context.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = cutoff;
    const master = context.createGain(); master.gain.value = 0.15;
    filter.connect(master); master.connect(context.destination);
    let stopped = false;
    const frequency = note => 440 * 2 ** ((note + transpose - 69) / 12);
    function disconnectVoice(voice) {
      if (!fading.delete(voice)) return;
      voice.osc.onended = null;
      if (voice.vibrato && vibratos.get(voice.channel) === voice.vibrato) {
        voice.vibrato.gain.disconnect(voice.osc.detune);
      }
      voice.osc.disconnect(); voice.gain.disconnect();
    }
    function off(owner) {
      const voice = voices.get(owner); if (!voice) return;
      voices.delete(owner); lifted.delete(owner);
      if (voice.channel !== null) { keyboardVoices--; markKeyboardLimit(null); }
      const now = context.currentTime;
      // Even if MIDI delivers a burst in one browser turn, only a bounded set can fade.
      if (fading.size >= maxVoices) {
        const oldest = fading.values().next().value;
        oldest.osc.stop(now); disconnectVoice(oldest);
      }
      fading.add(voice);
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0.0001, now, 0.008);
      voice.osc.stop(now + 0.045);
    }
    function applyChannel(channel) {
      let vibrato = vibratos.get(channel);
      if (modulation[channel] && !vibrato) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.frequency.value = 5.5; gain.gain.value = 0;
        osc.connect(gain); osc.start();
        vibrato = {osc,gain}; vibratos.set(channel,vibrato);
      }
      if (vibrato) vibrato.gain.gain.setTargetAtTime(modulation[channel] * 45, context.currentTime, 0.012);
      for (const v of voices.values()) if (v.channel === channel) {
        v.osc.detune.setTargetAtTime(bend[channel], context.currentTime, 0.008);
        if (vibrato && !v.vibrato) { vibrato.gain.connect(v.osc.detune); v.vibrato = vibrato; }
      }
    }
    function disposeVibratos() {
      for (const {osc,gain} of vibratos.values()) {osc.stop(); osc.disconnect(); gain.disconnect();}
      vibratos.clear();
    }
    function reattack(voice,note,velocity) {
      const t = context.currentTime, gain = voice.gain.gain;
      if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(t);
      else gain.cancelScheduledValues(t);
      gain.setTargetAtTime(0.0001,t,0.002);
      if (voice.note !== note) {
        voice.osc.frequency.cancelScheduledValues(t);
        voice.osc.frequency.setValueAtTime(frequency(note),t + 0.006);
      }
      gain.setTargetAtTime(velocity * 0.35,t + 0.006,0.008);
      voice.note = note;
    }
    function on(owner, note, velocity, retrigger = false, channel = null) {
      if (stopped) return null;
      const active = voices.get(owner);
      if (active?.note === note) {
        if (retrigger) { lifted.delete(owner); reattack(active,note,velocity); }
        return note + transpose;
      }
      if (active) off(owner);
      if (channel !== null && keyboardVoices >= keyboardLimit) {
        // A key released under this channel's pedal may yield to a new attack.
        // Held keys, the other channels and the camera parts keep their voices.
        for (const oldOwner of lifted) {
          const old = voices.get(oldOwner);
          if (old?.channel !== channel) continue;
          lifted.delete(oldOwner); voices.delete(oldOwner); voices.set(owner,old);
          reattack(old,note,velocity);
          if (limitedChannel === channel) markKeyboardLimit(null);
          return note + transpose;
        }
        markKeyboardLimit(channel); return null;
      }
      if (voices.size >= maxVoices) return null;
      const osc = context.createOscillator(), gain = context.createGain(), now = context.currentTime;
      osc.type = wave; osc.frequency.value = frequency(note);
      gain.gain.value = 0; gain.gain.setTargetAtTime(velocity * 0.35, now, 0.008);
      osc.connect(gain); gain.connect(filter);
      const voice = {osc,gain,note,channel,vibrato:null};
      if (channel !== null) {
        keyboardVoices++;
        osc.detune.value = bend[channel];
        voice.vibrato = vibratos.get(channel) || null;
        voice.vibrato?.gain.connect(osc.detune);
      }
      osc.onended = () => disconnectVoice(voice);
      voices.set(owner,voice); osc.start(now);
      return note + transpose;
    }
    function midi(data) {
      if (stopped || !data || data.length !== 3) return;
      const [status, key, value] = data, type = status >> 4, channel = status & 15;
      if (key > 127 || value > 127) return;
      const owner = "m" + channel + "/" + key;
      if (type === 9 && value) on(owner, key, value / 127, true, channel);
      else if (type === 8 || type === 9) {
        if (sustained.has(channel) && voices.has(owner)) {
          lifted.add(owner);
          if (limitedChannel === channel) markKeyboardLimit(null);
        } else off(owner);
      } else if (type === 14) {
        const delta = ((value << 7) | key) - 8192;
        bend[channel] = 200 * delta / (delta < 0 ? 8192 : 8191);
        applyChannel(channel);
      } else if (type === 11) {
        if (key === 1 || key === 121) {
          modulation[channel] = key === 1 ? value / 127 : 0;
          if (key === 121) bend[channel] = 0;
          applyChannel(channel);
        }
        const prefix = "m" + channel + "/";
        if (key === 64 && value >= 64) sustained.add(channel);
        if ((key === 64 && value < 64) || key === 121 || key === 120 || key === 123) {
          sustained.delete(channel);
          const owners = key === 120 || key === 123 ? voices.keys() : lifted;
          for (const id of [...owners]) if (id.startsWith(prefix)) off(id);
        }
      }
    }
    return {
      resume: () => context.resume(),
      on, off, midi,
      releaseKeyboard() {
        for (const id of [...voices.keys()]) if (id.startsWith("m")) off(id);
        sustained.clear(); lifted.clear(); bend.fill(0); modulation.fill(0); disposeVibratos();
      },
      stop() {
        if (stopped) return;
        stopped = true;
        for (const id of [...voices.keys()]) off(id);
        for (const voice of fading) disconnectVoice(voice);
        markKeyboardLimit(null); disposeVibratos();
        context.close().catch(() => {});
      }
    };
  }
  const wm = Object.fromEntries(["Role","Hands","Tone","ToneLabel","Lane","Second","LaneLabel","SecondLabel","Hint","Status","Keyboard","FindInput","InputPlay","Input","InputStatus","InputLabel","Output","OutputLabel","Channel","ChannelLabel","Retry","Solo","TestOutput","UseLogic"].map(key => [key,get("wm"+key)]));
  const wmScale = [60,62,64,67,69,72,74,76];
  const standaloneWebcam = "__WEBCAM_STANDALONE__" === "yes";
  if (standaloneWebcam) {
    document.title = "Mac Camera · Tihulu Instrument";
    cameraFacing.value = "user";
  }
  let soloWebcam = standaloneWebcam, webcamSession = null, webcamMenuKey = "", webcamHost = "play";
  let webcamMIDI = null, midiRequest = 0;
  const isWebcamMusic = () => soloWebcam && !ws || Boolean(admitted && currentView === "play" && playMode === "webcam");
  // Only locally selected outputs are addressable. Keep exact outstanding messages for scoped release.
  const directEffects = [
    {name:"Modulation · CC1", cc:1, neutral:0},
    {name:"Expression · CC11", cc:11, neutral:127},
    {name:"Filter · CC74", cc:74, neutral:64},
    {name:"Pitch bend", neutral:8192},
    {name:"Sustain · CC64", cc:64, neutral:0}
  ];
  let directDebt = null, outputCheck = null;
  const logicPortName = "Logic Pro Virtual In";
  const enableLogicInput = "In Logic Pro → Settings → MIDI → Inputs, enable Logic Pro Virtual In.";
  function isLogicInput(port) {
    return port?.name?.trim().toLowerCase() === logicPortName.toLowerCase();
  }
  function isHapticInput(port) {
    return port?.name?.trim().toLowerCase() === "nospeaker haptic midi in";
  }
  function selectedOutput() {
    const port = webcamMIDI?.outputs.get(wm.Output.value);
    const channel = Number(wm.Channel.value);
    return port?.state === "connected" && Number.isInteger(channel) && channel >= 1 && channel <= 16 ? {port,channel} : null;
  }
  function directMusic(port,channel) {
    const notes = new Set(), controls = new Map();
    function emit(message) {
      if (port.state !== "connected") throw Error("MIDI output disconnected");
      port.send(message);
    }
    function noteOn(note) { emit([0x90|channel,note,90]); notes.add(note); }
    function noteOff(note) { emit([0x80|channel,note,0]); notes.delete(note); }
    function value(index,v) {
      const fx = directEffects[index];
      emit(fx.cc === undefined ? [0xe0|channel,v&127,v>>7] : [0xb0|channel,fx.cc,v]);
    }
    function restore(index) { value(index,directEffects[index].neutral); controls.delete(index); }
    return {
      get portID(){return port.id},
      noteOn,
      update(s,hands) {
        if (s.role === "notes") {
          const wanted = new Set(hands.filter(Boolean).map(h => wmScale[h.key]));
          for (const old of notes) if (!wanted.has(old)) noteOff(old);
          for (const n of wanted) if (!notes.has(n)) noteOn(n);
        } else {
          hands.forEach((h,i) => {
            const id = s.lanes[i], fx = directEffects[id];
            if (!h) { if (controls.has(id)) restore(id); return; }
            let v = Math.round(h.height * (fx.cc === undefined ? 16383 : 127));
            if (fx.cc === 64) v = h.height >= (controls.get(id) === 127 ? 0.45 : 0.55) ? 127 : 0;
            if (controls.get(id) !== v) { value(id,v); controls.set(id,v); }
          });
        }
      },
      release(available) {
        if (available && available.id === port.id) port = available;
        for (const n of [...notes]) { try { noteOff(n); } catch {} }
        for (const id of [...controls.keys()]) { try { restore(id); } catch {} }
        return !notes.size && !controls.size;
      }
    };
  }
  function showDirectRecovery() {
    wm.Retry.hidden = !directDebt;
    if (directDebt) textIfChanged("wmInputStatus","Release pending. Reconnect the original MIDI output and retry.");
  }
  wm.Retry.addEventListener("click",() => {
    if (!directDebt || !webcamMIDI) return;
    if (directDebt.release(webcamMIDI.outputs.get(directDebt.portID))) {
      directDebt = null; textIfChanged("wmInputStatus","Release sent to the original MIDI output.");
    }
    showDirectRecovery(); syncCamera();
  });
  function finishOutputCheck() {
    if (!outputCheck) return;
    const {route,timer} = outputCheck;
    outputCheck = null; clearTimeout(timer);
    if (!route.release(webcamMIDI?.outputs.get(route.portID))) directDebt = route;
    showDirectRecovery();
  }
  wm.TestOutput.addEventListener("click",() => {
    const choice = selectedOutput();
    if (!choice || !(soloWebcam && !ws) || wm.Role.value !== "notes" || document.hidden ||
        webcamSession || cameraPending || cameraStream || outputCheck || directDebt) return;
    const route = directMusic(choice.port,choice.channel-1);
    try { route.noteOn(60); }
    catch { textIfChanged("wmInputStatus","Could not send the test note. Check the MIDI output."); return; }
    outputCheck = {route,timer:setTimeout(() => { finishOutputCheck(); syncCamera(); },250)};
    textIfChanged("wmInputStatus","Sent test note 60 to "+(choice.port.name || "selected MIDI destination")+" · channel "+choice.channel+".");
    syncCamera();
  });
  function musicOptions(select, pairs, preferred) {
    const current = select.value;
    select.replaceChildren(...pairs.map(([value, name]) => {
      const o = document.createElement("option"); o.value = value; o.textContent = name; return o;
    }));
    select.value = pairs.some(p => p[0] === current) ? current : preferred;
  }
  function musicControls() {
    const solo = soloWebcam && !ws, active = isWebcamMusic(), host = solo ? "solo" : "play";
    if (host !== webcamHost) {
      get(solo ? "wmSoloHost" : "wmPlayHost").appendChild(get("webcamMusicHost"));
      webcamHost = host;
    }
    get("webcamMusicHost").hidden = !active;
    wm.Solo.hidden = Boolean(ws) || standaloneWebcam;
    wm.Solo.setAttribute("aria-expanded",String(solo));
    textIfChanged("wmSolo",solo ? "Back to connection" : document.body?.dataset?.handStudio === "true" ? "Open keyboard and MIDI tools" : "Play Webcam Music on this device");
    if (!active) return;
    const noteMask = caps?.piano & 0x1ffffff, pedals = caps?.pedals & 15;
    const menuKey = [solo,noteMask,pedals].join("/");
    if (webcamMenuKey !== menuKey) {
      const roles = [];
      if (solo) roles.push(["synth","Synth · this device"]);
      if (solo || noteMask) roles.push(["notes",solo ? "Notes only · play a MIDI instrument" : "Notes only · Jam MIDI"]);
      if (solo || pedals) roles.push(["helper","Helper only · control an instrument"]);
      if (!solo) roles.push(["synth","Synth · this device"]);
      musicOptions(wm.Role,roles,roles[0][0]);
      if (!webcamMenuKey && solo) wm.Role.value = "synth";
      const lanes = solo ? directEffects.map((fx,i) => [String(i),fx.name]) :
        [0,1,2,3].filter(i => pedals & (1<<i)).map(i => {
          const rows = targets(43+i);
          return [String(i),rows.length ? rows.map(targetText).join(" / ") : mappingLabels.get(43+i) || (i === 3 ? "Sustain · Mac assignment" : "Control "+(i+1)+" · Mac assignment")];
        });
      musicOptions(wm.Lane,lanes,lanes[0]?.[0] ?? "");
      musicOptions(wm.Second,lanes,lanes[1]?.[0] ?? lanes[0]?.[0] ?? "");
      webcamMenuKey = menuKey;
    }
    const role = wm.Role.value, two = wm.Hands.value === "2";
    const direct = solo && role !== "synth", canScan = typeof navigator.requestMIDIAccess === "function";
    wm.ToneLabel.hidden = role !== "synth"; wm.Keyboard.hidden = !solo && role !== "synth" || direct && !canScan;
    wm.InputLabel.hidden = role !== "synth"; wm.OutputLabel.hidden = wm.ChannelLabel.hidden = !direct;
    const tracking = get("wmTracking");
    if (tracking) {
      get("wmTrackingLabel").hidden = !pairedHandTracking();
      tracking.disabled = Boolean(webcamSession || cameraPending || cameraStream);
    }
    syncLinkedEffects(solo,role,two);
    if (direct) wm.Keyboard.open=true;
    wm.LaneLabel.hidden = role !== "helper"; wm.SecondLabel.hidden = !two || role !== "helper";
    for (const control of [wm.Hands,wm.Role,wm.Tone,wm.Lane,wm.Second,wm.Input,wm.Output,wm.Channel]) control.disabled = Boolean(webcamSession || cameraPending || cameraStream || outputCheck);
    wm.InputPlay.hidden = role !== "synth" || (!wm.Input.value && !webcamSession?.inputOnly);
    wm.InputPlay.disabled = Boolean(cameraPending || cameraStream || (webcamSession && !webcamSession.inputOnly));
    textIfChanged("wmInputPlay",webcamSession?.inputOnly ? "Stop MIDI synth" : "Play selected MIDI input without browser camera");
    textIfChanged("wmMIDITitle",direct ? "MIDI destination" : "Optional keyboard input for this synth");
    textIfChanged("wmFindInput",direct ? "Find MIDI destinations" : "Find keyboard inputs");
    wm.FindInput.disabled = wm.Input.disabled || !canScan;
    wm.UseLogic.hidden = !direct || !canScan;
    wm.UseLogic.disabled = wm.UseLogic.hidden || wm.Output.disabled || Boolean(directDebt);
    wm.TestOutput.hidden = !direct || !canScan || role !== "notes";
    wm.TestOutput.disabled = wm.TestOutput.hidden || wm.Output.disabled || !selectedOutput() || Boolean(directDebt) || document.hidden;
    if (role === "synth" && !canScan) textIfChanged("wmInputStatus","This browser supports camera play. A Web MIDI browser is required for the optional keyboard input.");
    let hint;
    if (role === "synth") {
      hint = solo && !standaloneWebcam
        ? "Sound plays on this device. To send notes or Helper to your DAW through the Mac, choose Back to connection and pair."
        : "Sound plays on this device. An optional MIDI input plays this synth. To send camera MIDI to your DAW, choose Notes only or Helper only.";
    } else if (direct && !canScan) {
      hint = standaloneWebcam ? "In Tihulu Instrument, open Webcam Music → "+(role === "notes" ? "Mac camera → DAW notes" : "Mac camera → DAW keyboard Helper")+". This browser has no Web MIDI output." :
        "Choose Back to connection and pair with your Mac invitation. Then open Play → Webcam Music to send MIDI through the Mac.";
    } else if (direct) {
      const port = webcamMIDI?.outputs.get(wm.Output.value);
      if (port?.state !== "connected") {
        hint = "Choose your DAW’s MIDI destination. For Logic, choose Use Logic Pro Virtual In.";
      } else if (isHapticInput(port)) {
        hint = "This destination controls trackpad vibration. To play a DAW instrument, choose its MIDI destination.";
      } else if (isLogicInput(port) || /^IAC (Driver|Bus)\b/i.test(port.name || "")) {
        hint = role === "helper"
          ? "In your DAW, enable both keyboard and camera MIDI inputs on the same instrument track. Use the same MIDI channel for the keyboard and the camera Helper."
          : "In your DAW, record-enable a software instrument and set its MIDI input to "+port.name+". Match the track’s MIDI channel to the camera.";
      } else {
        hint = role === "helper"
          ? "The camera sends controls to this destination. Play the notes on your keyboard using the same MIDI channel."
          : "The receiving instrument plays the notes. Set it to receive the MIDI channel selected here.";
      }
    } else {
      hint = "The paired Mac sends camera MIDI. In the Mac’s DAW Setup, find this player’s output and channel. "+
        (role === "notes" ? "Select that input and channel on a record-enabled DAW instrument track." :
          "For a separate keyboard, enable both MIDI inputs on the DAW instrument track and use the same channel for the keyboard and camera. Your keyboard supplies the notes.");
    }
    textIfChanged("wmHint",hint);
    const stage = get("wmVideoStage");
    stage.setAttribute("data-zones",two && !webcamSession?.usesLandmarks ? "2" : "1");
  }
  function refreshMusicInputs() {
    const ports = webcamMIDI ? [...webcamMIDI.inputs.values()].filter(p => p.state === "connected") : [];
    musicOptions(wm.Input,[["","Camera only"], ...ports.map(p => [p.id,p.name || "MIDI input"])],"");
    const outputs = webcamMIDI ? [...webcamMIDI.outputs.values()].filter(p => p.state === "connected") : [];
    const previousOutput = wm.Output.value;
    musicOptions(wm.Output,[["","Choose a destination"], ...outputs.map(p =>
      [p.id,isHapticInput(p) ? p.name+" · trackpad vibration" : p.name || "MIDI destination"])],"");
    if (previousOutput && !wm.Output.value && !directDebt) textIfChanged("wmInputStatus","");
    const s = webcamSession;
    if (outputCheck && !outputs.some(p => p.id === outputCheck.route.portID)) finishOutputCheck();
    if (s?.direct && !outputs.some(p => p.id === s.direct.portID)) stopCameraExplicit("MIDI output disconnected.");
    if (s?.port && !ports.includes(s.port)) {
      recoverMusicInput(s,"MIDI input disconnected.");
    }
    syncCamera();
  }
  async function findMusicPorts(useLogic) {
    if (!isWebcamMusic() || (!soloWebcam && wm.Role.value !== "synth") || webcamSession ||
        outputCheck || !navigator.requestMIDIAccess) return;
    if (useLogic && (wm.UseLogic.disabled || wm.Role.value === "synth")) return;
    const epoch = ++midiRequest;
    if (useLogic) {
      wm.Output.value = "";
      textIfChanged("wmInputStatus","Looking for Logic Pro Virtual In…");
      syncCamera();
    }
    try {
      const access = await navigator.requestMIDIAccess({sysex:false});
      if (epoch !== midiRequest || !isWebcamMusic() || webcamSession || outputCheck || (!soloWebcam && wm.Role.value !== "synth")) return;
      if (webcamMIDI) webcamMIDI.removeEventListener("statechange",refreshMusicInputs);
      webcamMIDI = access; access.addEventListener("statechange",refreshMusicInputs); refreshMusicInputs();
      if (directDebt) { showDirectRecovery(); return; }
      if (useLogic) {
        const matches = [...access.outputs.values()].filter(p => p.state === "connected" && isLogicInput(p));
        if (matches.length === 1) {
          wm.Output.value = matches[0].id;
          textIfChanged("wmInputStatus","");
        } else {
          textIfChanged("wmInputStatus",matches.length ? "Several destinations have this name. Choose one from the list." :
            "Logic Pro Virtual In was not found. "+enableLogicInput+" Then choose Use Logic Pro Virtual In again.");
        }
        syncCamera();
      } else if (wm.Role.value === "synth") {
        textIfChanged("wmInputStatus",wm.Input.children.length > 1 ? "Select the keyboard for this synth." :
          "No connected MIDI inputs found. You can play with the camera.");
      } else {
        textIfChanged("wmInputStatus",wm.Output.children.length > 1 ? (wm.Output.value ? "" : "Choose where to send the camera MIDI.") :
          "No connected MIDI outputs found. "+enableLogicInput);
      }
    } catch {
      if (epoch === midiRequest && !directDebt) textIfChanged("wmInputStatus","MIDI access unavailable. Allow MIDI for this site in your browser, then scan again.");
    }
  }
  wm.FindInput.addEventListener("click",() => findMusicPorts(false));
  wm.UseLogic.addEventListener("click",() => findMusicPorts(true));
  function recoverMusicInput(s, reason) {
    if (s.inputOnly) stopMusic();
    else detachMusicInput(s);
    textIfChanged("wmInputStatus",reason + (s.inputOnly
      ? " Select another MIDI input and press Play selected MIDI input without browser camera."
      : " The camera session stays active. Stop Webcam Music before choosing another input."));
  }
  function detachMusicInput(s) {
    if (!s?.port) return;
    const port = s.port; s.port = null;
    port.removeEventListener("midimessage",s.onMIDI);
    s.synth?.releaseKeyboard();
    port.close().catch(() => {});
  }
  function pairedEffectName(lane) {
    const rows = targets(43 + lane);
    if(!rows.length) return mappingLabels.get(43 + lane) || (lane===3 ? "Sustain · Mac assignment" : "Mac control " + (lane+1));
    return rows.map(row=>{
      if(row[1]===2)return "Pitch bend";
      if(row[1]===3)return "Sustain";
      const names={1:"Vibrato / modulation",7:"Volume",11:"Expression",74:"Filter"};
      return row[1]===1 && names[row[3]] ? names[row[3]] + " · CC" + row[3] : targetText(row);
    }).join(" / ");
  }
  function syncLinkedEffects(solo,role,two) {
    const excluded = two ? [wm.Lane.value,wm.Second.value] : [wm.Lane.value];
    let available=0;
    for(let lane=0;lane<4;lane++){
      const box=get("wmLink"+lane),offer=!solo && role==="helper" && has("pedals",lane) && !excluded.includes(String(lane));
      get("wmLinkRow"+lane).hidden=!offer;
      if(!offer)box.checked=false;
      box.disabled=!offer || Boolean(webcamSession || cameraPending || cameraStream);
      if(offer){available++;textIfChanged("wmLinkName"+lane,pairedEffectName(lane));}
    }
    get("wmLinked").hidden=available===0;
  }
  function pairedHandTracking() {
    return document.body?.dataset?.handStudio === "true" && !soloWebcam && admitted && isWebcamMusic();
  }
  function startMusic(inputOnly = false) {
    const hands = Number(wm.Hands.value || "1"), role = wm.Role.value, tone = wm.Tone.value || "flute";
    if (![1,2].includes(hands) || !["notes","helper","synth"].includes(role) || !["flute","bass","lead"].includes(tone)) return false;
    const input = role === "synth" && wm.Input.value && webcamMIDI?.inputs.get(wm.Input.value);
    if (inputOnly && (!input || input.state !== "connected")) return false;
    const direct = soloWebcam && !ws && role !== "synth";
    const keys = direct ? wmScale : Array.from({length:25},(_,i) => i).filter(i => has("piano",i)).slice(0,8);
    const lanes = [wm.Lane.value,wm.Second.value].slice(0,hands).map(id => /^[0-4]$/.test(id) ? Number(id) : -1);
    if (role === "notes" && !direct && (!admitted || !keys.length)) return false;
    if (role === "helper" && ((!direct && !admitted) || lanes.some(i => i < 0 || (direct ? !directEffects[i] : !has("pedals",i))) || new Set(lanes).size !== hands)) {
      textIfChanged("wmStatus","Choose a different assigned control for each hand, or choose one hand."); return false;
    }
    const s = {hands,role,keys,lanes,inputOnly,track:webcamZones(hands),synth:null,port:null,timer:null,lastAnalysis:-Infinity};
    s.linkedLanes = role==="helper" && !soloWebcam ? [0,1,2,3].filter(lane => has("pedals",lane) && !lanes.includes(lane) && get("wmLink"+lane).checked) : [];
    s.usesLandmarks = !inputOnly && pairedHandTracking() && get("wmTracking")?.value === "hands";
    if (direct) {
      const choice = selectedOutput();
      if (outputCheck || directDebt || !choice) {
        textIfChanged("wmStatus",directDebt ? "Retry the original MIDI release before starting." : "Find MIDI devices and choose an output and channel first."); return false;
      }
      s.direct=directMusic(choice.port,choice.channel-1);
    }
    if (role === "synth") {
      try {
        s.synth = webcamSynth(tone,inputOnly ? 0 : hands,count =>
          textIfChanged("wmVoiceNotice",count ? "All "+count+" keyboard voices are in use. Release a key or sustain pedal, then play the note again." : ""));
      }
      catch { textIfChanged("wmStatus","Audio could not start on this device."); return false; }
    }
    webcamSession = s;
    if (s.synth) {
      s.synth.resume().catch(() => { if (webcamSession === s) stopCameraExplicit("Audio unavailable. Start again explicitly."); });
      const port = input;
      if (port && port.state === "connected") {
        s.port = port;
        s.onMIDI = e => { if (webcamSession === s && s.port === port && (s.inputOnly || (!cameraPending && cameraStream))) s.synth.midi(e.data); };
        port.addEventListener("midimessage",s.onMIDI);
        port.open().catch(() => {
          if (webcamSession !== s || s.port !== port) return;
          recoverMusicInput(s,"MIDI input could not open.");
          syncCamera();
        });
      }
    }
    if (!direct && role === "notes") pianoEnabled = true;
    if (!direct && role === "helper") pedalEnabled = true;
    textIfChanged("wmStatus",inputOnly ? "Playing the selected MIDI input. Browser camera off." : s.usesLandmarks ? "Loading the local hand model…" : "Calibrating. Keep the playing area empty.");
    return true;
  }
  function stopMusic(message = "Stopped.") {
    finishOutputCheck();
    const s = webcamSession; webcamSession = null; midiRequest++;
    if (!s) return;
    if (s.timer !== null) clearTimeout(s.timer);
    clearTimeout(s.poseTimer);
    s.detector?.close();
    const overlay = get("wmPoseOverlay");
    if (overlay) overlay.hidden = true;
    get("wmJamGuide")?.replaceChildren();
    if (get("wmStageHint")) textIfChanged("wmStageHint","");
    detachMusicInput(s); s.synth?.stop();
    if (s.direct && !s.direct.release()) directDebt = s.direct;
    showDirectRecovery();
    textIfChanged("wmHandNotes",""); textIfChanged("wmVoiceNotice","");
    textIfChanged("wmStatus",message);
  }
  const musicFirstFrameMS = 8000, musicReleaseMS = 150, musicStopMS = 3000;
  function checkSoloFrames(s,now) {
    const starting = cameraAt === null;
    const elapsed = now - (starting ? cameraStartedAt : cameraAt);
    if (elapsed >= (starting ? musicFirstFrameMS : musicStopMS)) {
      stopCamera(starting
        ? "The camera opened but sent no video. Check the selected camera and keep this page visible, then choose Start Webcam Music."
        : "The camera stopped sending video. Check the selected camera, then choose Start Webcam Music.");
      return false;
    }
    if (!starting && elapsed >= musicReleaseMS && !s.framePaused) {
      s.framePaused = true;
      if (s.direct && !s.direct.release()) {
        stopCamera("Could not release the camera MIDI output. Check the original output and retry its release.");
        return false;
      }
      s.synth?.off("hand0"); s.synth?.off("hand1");
      s.lastLeft = s.lastRight = null;
      textIfChanged("wmHandNotes","");
      if (s.guideBands) showJamGuide(s,{hands:[],ready:false});
      s.track.afterGap();
      textIfChanged("wmStatus","Waiting for fresh video. Clear the playing area to resume.");
    }
    return true;
  }
  function musicWatchdog(s) {
    if (!soloWebcam) return; // Paired sessions use their transport's release and disconnect deadlines.
    if (s.timer !== null) clearTimeout(s.timer);
    const deadline = cameraAt === null ? cameraStartedAt + musicFirstFrameMS
      : cameraAt + (s.framePaused ? musicStopMS : musicReleaseMS);
    s.timer = setTimeout(() => {
      if (webcamSession === s && checkSoloFrames(s,performance.now())) musicWatchdog(s);
    },Math.max(1,deadline-performance.now()));
  }
  function musicNotes(mask) {
    if (mask === pianoDesired || pianoEmergency || releasingAll) return;
    if (!mask) { releasePiano(); return; }
    const lost = pianoDesired & ~mask;
    // Remove any unsubmitted onset for a hand that has already left the frame.
    for (const edge of pianoQueue) edge.mask &= ~lost;
    pianoOwners.clear();
    for (let i=0; i<25; i++) if (mask & (1<<i)) pianoOwners.set("camera-"+i,i);
    pianoChanged();
  }
  function musicHelpers(s,hands,now) {
    let mask = 0;
    hands.forEach((h,i) => {
      if (!h) return;
      const applyLane=lane=>{
        if (lane === 3 && h.height < (pedalMask & 8 ? 0.45 : 0.55)) return;
        mask |= 1<<lane;
        if (lane < 3) pedalPositions[lane] = Math.round(100*h.height);
      };
      applyLane(s.lanes[i]);
      if(i===0)for(const lane of s.linkedLanes)applyLane(lane);
    });
    if (pedalEmergency || releasingAll) return;
    if (!mask) { if (pedalMask) releasePedals(); return; }
    if (mask !== pedalMask) {
      const lost = pedalMask & ~mask;
      for (const edge of pedalQueue) {
        edge.snapshot.mask &= ~lost;
        for (let lane=0;lane<4;lane++) if (lost & (1<<lane)) edge.snapshot.levels[lane] = 0;
      }
      pedalMask = mask;
      if (pedalQueue.length >= 8) { closeForRecovery("Camera control backlog."); return; }
      pedalQueue.push({snapshot:pedalSnapshot(),at:now}); tick();
    } else {
      const edge = pedalQueue.at(-1);
      if (edge?.snapshot.mask === mask) edge.snapshot = pedalSnapshot();
      pedalDirty = true;
    }
  }
  function playSynthZone(synth,hand,owner) {
    if (hand) return synth.on(owner,wmScale[hand.key],0.72);
    synth.off(owner); return null;
  }
  function drawPairedHands(hands,width,height) {
    const overlay = get("wmPoseOverlay"), ctx = overlay?.getContext?.("2d");
    if (!ctx || !width || !height) return;
    if (overlay.width !== width || overlay.height !== height) { overlay.width=width; overlay.height=height; }
    ctx.clearRect(0,0,width,height);
    for (const hand of hands) {
      ctx.fillStyle = hand.slot === 0 ? "#99f8c6" : "#ffc489";
      for (const point of hand.landmarks) {
        ctx.beginPath(); ctx.arc(point.x*width,point.y*height,Math.max(2,width/160),0,2*Math.PI); ctx.fill();
      }
    }
    overlay.hidden = false;
  }
  // The guide follows the same key limits as the paired transport. Synth labels use
  // its local scale; Jam labels name only notes explicitly advertised by the Mac.
  function showJamGuide(s,observations) {
    const guide=get("wmJamGuide"), hint=get("wmStageHint");
    if (!guide || !hint || !s || s.inputOnly) return;
    const isHelper=s.role==="helper", count=s.role==="notes" ? s.keys.length : wmScale.length;
    if (!s.guideBands) {
      const bands=[];
      if (!isHelper) {
        const keyForDegree=degree=>Math.round(degree*(count-1)/7);
        const add=(key,minY,maxY)=>{
          const previous=bands[bands.length-1];
          if(previous && previous.key===key)previous.minY=minY;
          else bands.push({key,minY,maxY});
        };
        if (s.usesLandmarks) {
          for (const lane of s.poseLanes) add(keyForDegree(lane.degree),lane.minY,lane.maxY);
        } else {
          for(let key=0;key<count;key++)add(key,1-(key+1)/count,1-key/count);
        }
        for (const band of bands) {
          const el=document.createElement("div"),label=document.createElement("span");
          el.className="band";el.style.top=(band.minY*100)+"%";el.style.height=((band.maxY-band.minY)*100)+"%";
          if(s.role==="synth" || s.direct)band.name=midiNoteName(wmScale[band.key]);
          else {
            const key=s.keys[band.key], rows=targets(17+key);
            band.name=rows.length===1 && rows[0][1]===0 ? midiNoteName(rows[0][3]) : "Jam key "+(key+1);
          }
          label.textContent=band.name;el.appendChild(label);band.el=el;
        }
      }
      s.guideBands=bands;guide.replaceChildren(...bands.map(b=>b.el));
    }
    const live=observations.hands, landmarks=observations.landmarks||[];
    const active=new Set(live.filter(Boolean).map(h=>h.key));
    const hover=new Set(landmarks.filter(h=>Number.isInteger(h.degree)).map(h=>Math.round(h.degree*(count-1)/7)));
    for(const b of s.guideBands) {
      const state=active.has(b.key)?"playing":hover.has(b.key)?"ready":"";
      if(b.state!==state){b.el.setAttribute("data-state",state);b.state=state;}
    }
    let prompt;
    if(isHelper) {
      prompt=s.lanes.map((lane,i)=>{
        const name=s.direct?directEffects[lane].name : [lane,...(i===0?s.linkedLanes:[])].map(pairedEffectName).join(" + ");
        const h=live[i];return (s.hands===2?(i?"R · ":"L · "):"")+name+(h?" "+Math.round(h.height*100)+"%":" ↑↓");
      }).join(" / ");
    } else {
      const selected=s.guideBands.filter(b=>active.has(b.key)).map(b=>b.name);
      const preview=s.guideBands.filter(b=>hover.has(b.key)).map(b=>b.name);
      prompt=selected.length ? selected.join(" + ")+" · playing" :
        preview.length ? preview.join(" + ")+" · pinch to play" :
        s.usesLandmarks ? "Show palm · pinch to play" : observations.ready ? "Enter a lane to play" : "Clear the camera to calibrate";
    }
    textIfChanged("wmStageHint",prompt);
  }
  function releaseStalePose(s,width,height) {
    if (s!==webcamSession || s.poseExpired) return;
    s.poseExpired=true;
    const lost=s.mapPose.reset();
    drawPairedHands([],width,height);
    applyMusicObservation(s,lost,performance.now());
    if (s===webcamSession) textIfChanged("wmStatus","Waiting for a fresh hand position. Open your hand to play again.");
  }
  function watchPose(s,observations,width,height) {
    const staleAt=s.lastPose+150;
    const checkAt=Math.min(staleAt,observations.nextNoteExpiry);
    s.poseTimer=setTimeout(()=>{
      if(s!==webcamSession || s.poseExpired)return;
      const now=performance.now();
      if(now>=staleAt) { releaseStalePose(s,width,height); return; }
      const trimmed=s.mapPose.expireMissing(now);
      if(trimmed)applyMusicObservation(s,trimmed,now);
      if(s===webcamSession)watchPose(s,trimmed||observations,width,height);
    },Math.max(1,Math.ceil(checkAt-performance.now())));
  }
  function musicFrame(s,now,frameTime) {
    if (now - s.lastAnalysis < 1000/18) return;
    if (s.usesLandmarks) {
      if (s.posePending) {
        if (now-s.poseRequestedAt>=3000) stopCameraExplicit("Hand tracking did not respond. Retry or choose Background zones.");
        return;
      }
      const width=cameraVideo.videoWidth, height=cameraVideo.videoHeight;
      if (!(width>0 && height>0)) return;
      s.posePending=true;s.poseRequestedAt=now;s.lastAnalysis=now;
      s.detector.detect(cameraVideo,now).then(result=>{
        if (s!==webcamSession) return;
        s.posePending=false;
        const finished=performance.now();
        if (finished-frameTime>=150) {
          if(s.lastPose!==undefined && finished-s.lastPose>=150)releaseStalePose(s,width,height);
          if (finished-(s.lastPose??cameraStartedAt)>=3000) stopCameraExplicit("Hand tracking is too slow on this device. Choose Background zones or retry.");
          return;
        }
        if (s.lastPose!==undefined && frameTime<=s.lastPose) return;
        clearTimeout(s.poseTimer);
        // Observation age and capture cadence each use their own timestamps.
        if (s.lastPose!==undefined && frameTime-s.lastPose>=150) releaseStalePose(s,width,height);
        if (s!==webcamSession) return;
        s.lastPose=frameTime;s.poseExpired=false;
        const frame=s.mapPose(result,{width,height,timestamp:frameTime});
        const observations=s.mapPose.expireMissing(finished) || frame;
        drawPairedHands(observations.landmarks,width,height);
        applyMusicObservation(s,observations,finished);
        if (s!==webcamSession) return;
        // A lively video can outlast a busy inference worker. Release stale hand output independently.
        watchPose(s,observations,width,height);
      }).catch(()=>{if(s===webcamSession)stopCameraExplicit("Hand tracking stopped. Retry or choose Background zones.");});
      return;
    }
    s.lastAnalysis=now;
    cameraContext.drawImage(cameraVideo,0,0,32,24);
    const observations=s.track(cameraContext.getImageData(0,0,32,24).data,s.role === "notes" ? s.keys.length : s.role === "helper" ? 1 : wmScale.length);
    if (performance.now()-frameTime >= 150) { stopCameraExplicit("Camera analysis overdue. Start again explicitly."); return; }
    applyMusicObservation(s,observations,now);
  }
  function applyMusicObservation(s,observations,now) {
    const {hands,ready,obstructed} = observations;
    if (s.direct) {
      try { s.direct.update(s,hands); }
      catch { stopCameraExplicit("MIDI output unavailable. Check release before restarting."); return; }
    } else if (s.role === "synth") {
      const left = playSynthZone(s.synth,hands[0],"hand0");
      const right = s.hands === 2 ? playSynthZone(s.synth,hands[1],"hand1") : null;
      if (s.lastLeft !== left || s.lastRight !== right) {
        s.lastLeft = left; s.lastRight = right;
        const label = note => note === null ? "—" : midiNoteName(note);
        textIfChanged("wmHandNotes",left === null && right === null ? "" : s.hands === 1 ?
          "Hand · "+label(left) : "Left · "+label(left)+"   Right · "+label(right));
      }
    }
    else if (s.role === "notes") musicNotes(hands.reduce((mask,h) => h ? mask | 1<<s.keys[h.key] : mask,0));
    else musicHelpers(s,hands,now);
    if (webcamSession !== s) return;
    showJamGuide(s,observations);
    const count = hands.filter(Boolean).length;
    if (s.usesLandmarks) {
      const detected = observations.landmarks.length;
      textIfChanged("wmStatus",observations.ambiguous ? "Separate your hands so each player slot can track independently." :
        !detected ? "Looking for an open hand." : detected+" hand"+(detected===1?"":"s")+" detected · "+
        (s.role==="helper" ? "Move up or down to control your instrument." : count ? "Playing "+count+"." : observations.framingHint==="center"?"Move your palm toward the center.":observations.framingHint==="closer"?"Bring your palm closer to the camera.":"Open your hand, then pinch to play."));
      return;
    }
    textIfChanged("wmStatus",!ready ? "Calibrating. Keep the playing area empty." : observations.waitingForClear ? "Video resumed. Clear the playing area before playing again." : obstructed ? "Scene changed. Clear the zones or stop and recalibrate." :
      count ? "Playing · "+count+"/"+s.hands+" zones active" : "Ready · bring a hand into a zone.");
  }
  wm.Solo.addEventListener("click",() => {
    if (standaloneWebcam || ws || cameraInFlight && !soloWebcam) return;
    stopCamera("Camera off."); soloWebcam = !soloWebcam; webcamMenuKey = ""; syncCamera();
    if (!soloWebcam) cameraPanel.open=false;
  });
  wm.InputPlay.addEventListener("click",() => {
    if (webcamSession?.inputOnly) { stopMusic(); syncCamera(); return; }
    if (!isWebcamMusic() || document.hidden || !wm.Input.value || wm.Role.value !== "synth" || webcamSession || cameraPending || cameraInFlight || cameraStream || releasingAll || pending || workloadMask() !== 0) return;
    if (startMusic(true)) syncCamera();
  });
  for (const c of [wm.Hands,wm.Role,wm.Lane,wm.Second,wm.Input,wm.Output,wm.Channel]) c.addEventListener("change",() => {
    midiRequest++;
    finishOutputCheck();
    if (!directDebt) textIfChanged("wmInputStatus","");
    syncCamera();
  });
  const cameraMedia=()=>window.isSecureContext===true&&typeof navigator!=="undefined"&&navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==="function"?navigator.mediaDevices:null;
  const cameraMode=()=>isWebcamMusic()||Boolean(ws&&admitted&&caps&&(caps.pedals&7)&&currentView==="play"&&playMode==="camera");
  const canEditCameraProfile=()=>!isWebcamMusic()&&cameraMode()&&!cameraHelper&&!cameraInFlight&&!cameraStream&&!releasingAll&&workloadMask()===0;
  const validCameraGain=v=>typeof v==="number"&&[.5,1,1.5,2].includes(v);
  function validCameraProfile(p){return p&&typeof p==="object"&&!Array.isArray(p)&&((p.version===1&&Object.keys(p).sort().join(",")==="calibration,facing,invert,light,metric,region,sensitivity,version,zoom")||(p.version===2&&Object.keys(p).sort().join(",")==="calibration,extraInvert,extraMetric,facing,gains,invert,light,metric,region,sensitivity,version,zoom"&&Array.isArray(p.gains)&&p.gains.length===3&&p.gains.every(validCameraGain)&&Array.isArray(p.extraInvert)&&p.extraInvert.length===2&&p.extraInvert.every(v=>typeof v==="boolean")&&Array.isArray(p.extraMetric)&&p.extraMetric.length===2&&p.extraMetric.every(v=>["amount","x","y"].includes(v))))&&["quiet","direct"].includes(p.calibration)&&["user","environment"].includes(p.facing)&&typeof p.invert==="boolean"&&typeof p.light==="boolean"&&["amount","x","y"].includes(p.metric)&&["full","center","left","right"].includes(p.region)&&["normal","fine","low"].includes(p.sensitivity)&&(p.zoom===null||typeof p.zoom==="number"&&Number.isFinite(p.zoom)&&p.zoom>0&&p.zoom<=100);}
  function applyCameraProfile(p){cameraCalibration.value=p.calibration;cameraFacing.value=p.facing;cameraDevice.value="";cameraInvert.checked=p.invert;cameraLight.checked=p.light;cameraMetric.value=p.metric;cameraRegion.value=p.region;cameraSensitivity.value=p.sensitivity;cameraDesiredZoom.value=p.zoom===null?"":String(p.zoom);cameraGains.forEach((el,i)=>el.value=String(p.version===2?p.gains[i]:1));cameraExtraInvert.forEach((el,i)=>el.checked=p.version===2?p.extraInvert[i]:false);cameraExtraMetric.forEach((el,i)=>el.value=p.version===2?p.extraMetric[i]:i===0?"x":"y");}
  cameraSave.addEventListener("click",()=>{if(!canEditCameraProfile())return;
    const raw=cameraDesiredZoom.value.trim(),p={version:2,gains:cameraGains.map(el=>Number(el.value||"1")),extraInvert:cameraExtraInvert.map(el=>el.checked===true),extraMetric:cameraExtraMetric.map((el,i)=>el.value||(i===0?"x":"y")),calibration:cameraCalibration.value||"quiet",facing:cameraFacing.value||"environment",invert:cameraInvert.checked===true,light:cameraLight.checked===true,metric:cameraMetric.value||"amount",region:cameraRegion.value||"full",sensitivity:cameraSensitivity.value||"normal",zoom:raw===""?null:Number(raw)};
    if(!validCameraProfile(p)){cameraProfileStatus.textContent="Invalid sensor settings.";return;}
    try{window.localStorage.setItem(cameraProfileKey,JSON.stringify(p));cameraProfileStatus.textContent="Sensor settings saved on this browser.";}catch{cameraProfileStatus.textContent="Local storage unavailable.";}
  });
  cameraLoad.addEventListener("click",()=>{if(!canEditCameraProfile())return;
    try{const raw=window.localStorage.getItem(cameraProfileKey);if(typeof raw!=="string"||raw.length>1024)throw Error();const p=JSON.parse(raw);if(!validCameraProfile(p))throw Error();applyCameraProfile(p);cameraProfileStatus.textContent="Settings loaded. Review and start explicitly.";}catch{cameraProfileStatus.textContent="No valid saved sensor settings.";}
  });
  cameraReset.addEventListener("click",()=>{if(!canEditCameraProfile())return;
    applyCameraProfile({version:1,calibration:"quiet",facing:"environment",invert:false,light:false,metric:"amount",region:"full",sensitivity:"normal",zoom:null});
    try{window.localStorage.removeItem(cameraProfileKey);cameraProfileStatus.textContent="Sensor settings reset.";}catch{cameraProfileStatus.textContent="Reset for this page only; storage unavailable.";}
  });
  function syncCamera(){
    musicControls();
    const music=isWebcamMusic(), helper=cameraMode(), host=music?"music":helper?"play":"connection";
    if(host!==cameraHost){
      get(music?"wmCameraHost":helper?"webCameraPlayHost":"webCameraConnectionHost").appendChild(cameraPanel);
      cameraHost=host;
      if(music) cameraPanel.open=true;
    }
    get("webCameraPlayHost").hidden=!helper||music;
    textIfChanged("webCameraSummary",helper?"Camera source and controls":"Browser camera check (optional)");
    textIfChanged("webCameraStart",music?"Start Webcam Music":helper?"Start motion helper":"Start camera check");
    textIfChanged("webCameraDescription",music?(pairedHandTracking() && get("wmTracking")?.value==="hands" ? "Open your hand, then pinch to play. Helper follows your palm height." : "Background zones compare this picture with an empty scene."):helper?"Local video is analyzed for image motion. Only the assigned helper level is sent to the Mac. No recording, hand recognition or depth.":"Local camera preview only. No hand recognition, depth or MIDI output in this check. Stop before pairing. Nothing is recorded or sent to the Mac.");
    const targetKey=String(caps?.pedals??0);
    if(targetKey!==cameraTargetKey){cameraTarget.replaceChildren(...Array.from({length:3},(_,i)=>i).filter(i=>has("pedals",i)).map(i=>{const o=document.createElement("option");o.value=String(i);o.textContent=["Expression","Volume","Wah / filter"][i];return o;}));cameraTarget.value=String(Array.from({length:3},(_,i)=>i).find(i=>has("pedals",i))??0);for(const extra of cameraExtra){const off=document.createElement("option");off.value="";off.textContent="Off";extra.replaceChildren(off,...Array.from({length:3},(_,i)=>i).filter(i=>has("pedals",i)).map(i=>{const o=document.createElement("option");o.value=String(i);o.textContent=["Expression","Volume","Wah / filter"][i];return o;}));extra.value="";}cameraTargetKey=targetKey;}
    for(const control of [cameraTarget,...cameraExtra,...cameraExtraMetric,...cameraGains,...cameraExtraInvert,cameraMetric,cameraSensitivity,cameraRegion,cameraLight,cameraInvert,cameraCalibration,cameraDesiredZoom])control.disabled=cameraHelper||cameraInFlight||!helper;
    for(const b of [cameraSave,cameraLoad,cameraReset])b.disabled=!canEditCameraProfile();
    const missingOutput=music&&soloWebcam&&!ws&&wm.Role.value!=="synth"&&(!selectedOutput()||Boolean(directDebt));
    cameraStart.disabled=missingOutput||Boolean(outputCheck)||Boolean(webcamSession)||(!!ws&&!helper)||!cameraMedia()||cameraInFlight||!!cameraStream||document.hidden||(helper&&(releasingAll||pending||workloadMask()!==0||typeof cameraVideo.requestVideoFrameCallback!=="function"));
    if(!cameraStream&&!cameraPending){
      if(window.isSecureContext!==true) textIfChanged("webCameraStatus","Camera unavailable at this address. On a phone or tablet, open the trusted HTTPS Controller URL from the Mac. On this Mac, reopen Webcam Music from the app.");
      else if(!cameraMedia()) textIfChanged("webCameraStatus","Camera capture is unavailable in this browser. Open the player in a browser with camera support.");
      else if(helper&&typeof cameraVideo.requestVideoFrameCallback!=="function") textIfChanged("webCameraStatus","This browser cannot track live video frames. Open the player in a current browser.");
    }
    cameraStop.disabled=!cameraPending&&!cameraStream;
    cameraFacing.disabled=(!!ws&&!helper)||cameraInFlight||!!cameraStream;
    cameraDevice.disabled=cameraFacing.disabled||cameraDevices.length===0;
    cameraZoom.hidden=!!ws||!cameraStream||!cameraZoomRange;
    cameraZoom.disabled=cameraZoom.hidden||cameraZoomPending;
    const musicHost = get("webcamMusicHost");
    const playing = Boolean(music && webcamSession && !webcamSession.inputOnly && (cameraPending || cameraStream));
    const wasPlaying = musicHost.getAttribute("data-playing") === "true";
    if (playing !== wasPlaying) {
      musicHost.setAttribute("data-playing", String(playing));
      if (playing && cameraStop.getClientRects?.().length) {
        const inset = get("remoteBar").getBoundingClientRect().height + 8;
        window.scrollBy(0, cameraStop.getBoundingClientRect().top - inset);
      }
    }
  }
  function sizeMusicVideo(width,height){
    if(!webcamSession||!(width>0&&height>0))return;
    get("wmVideoStage").style.setProperty?.("--camera-aspect",String(width/height));
  }
  cameraVideo.addEventListener("resize",()=>sizeMusicVideo(cameraVideo.videoWidth,cameraVideo.videoHeight));
  function disposeCamera(stream){if(stream)for(const track of stream.getTracks()){try{track.stop();}catch{}}}
  function stopCamera(message="Camera off."){
    clearCameraSetupTimer();stopMusic("");
    if(cameraFrameId!==null){try{cameraVideo.cancelVideoFrameCallback?.(cameraFrameId);}catch{}}cameraFrameId=null;
    cameraHelper=false;cameraLane=-1;cameraConfig=null;cameraBaseline=0;cameraArmed=false;cameraGeometry=null;cameraTrackSettings=null;cameraContext=null;cameraSamples=null;cameraAt=null;cameraMediaTime=-Infinity;cameraQuiet=0;cameraMotionStatus.textContent="Off.";
    cameraEpoch++;cameraPending=false;cameraZoomPending=false;cameraZoomRange=null;
    const previous=cameraStream;cameraStream=null;
    cameraVideo.srcObject=null;cameraVideo.hidden=true;get("wmVideoStage").style.removeProperty?.("--camera-aspect");disposeCamera(previous);
    cameraStatus.textContent=message;syncCamera();
  }
  function showCameraChoices(devices){
    const selected=cameraDevice.value;
    cameraDevices=devices.filter(d=>d.kind==="videoinput"&&typeof d.deviceId==="string"&&d.deviceId.length>0).slice(0,32);
    cameraDevice.replaceChildren();
    const defaultOption=document.createElement("option");defaultOption.value="";defaultOption.textContent="Default camera";cameraDevice.appendChild(defaultOption);
    cameraDevices.forEach((d,i)=>{const o=document.createElement("option");o.value=d.deviceId;o.textContent=(typeof d.label==="string"&&d.label?d.label:"Camera "+(i+1)).slice(0,120);cameraDevice.appendChild(o);});
    cameraDevice.value=cameraDevices.some(d=>d.deviceId===selected)?selected:"";
  }
  get("wmTracking")?.addEventListener("change",syncCamera);
  cameraFacing.addEventListener("change",()=>{cameraDevice.value="";});
  function stopCameraExplicit(message){if(cameraHelper&&admitted){releaseMyControls();cameraStatus.textContent=message;}else stopCamera(message);}
  cameraPanel.addEventListener("toggle",()=>{if(cameraPanel.open===false&&(cameraStream||cameraPending))stopCameraExplicit("Camera panel closed.");});
  cameraStart.addEventListener("click",async()=>{
    const media=cameraMedia();
    const helper=cameraMode();
    if(outputCheck||webcamSession||!media||(ws&&!helper)||cameraInFlight||cameraStream||document.hidden)return;
    if(helper&&(releasingAll||pending||workloadMask()!==0||typeof cameraVideo.requestVideoFrameCallback!=="function"))return;
    const facing=cameraFacing.value||"environment",id=cameraDevice.value;
    if(!["user","environment"].includes(facing)||id&&!cameraDevices.some(d=>d.deviceId===id))return;
    if(isWebcamMusic()){
      if(!startMusic())return;
      cameraConfig={desiredZoom:null};cameraHelper=true;
    }else if(helper){const lane=Number(cameraTarget.value);if(!Number.isInteger(lane)||lane<0||lane>2||!has("pedals",lane))return;
      const metric=cameraMetric.value||"amount",sensitivity=cameraSensitivity.value||"normal",region=cameraRegion.value||"full",calibration=cameraCalibration.value||"quiet";
      if(!["amount","x","y"].includes(metric)||!["normal","fine","low"].includes(sensitivity)||!["full","center","left","right"].includes(region)||!["quiet","direct"].includes(calibration))return;
      const gain=i=>{const v=cameraGains[i].value||"1";return ["0.5","1","1.5","2"].includes(v)?Number(v):null;};
      if(gain(0)===null)return;
      const assignments=[{lane,metric,gain:gain(0),invert:cameraInvert.checked===true}];
      for(let i=0;i<cameraExtra.length;i++){const raw=cameraExtra[i].value;if(raw==="")continue;const extra=Number(raw),kind=cameraExtraMetric[i].value|| (i===0?"x":"y");
        if(!/^[0-2]$/.test(raw)||!has("pedals",extra)||assignments.some(a=>a.lane===extra)||!["amount","x","y"].includes(kind)){cameraMotionStatus.textContent="Choose distinct assigned helpers.";return;}const g=gain(i+1);if(g===null)return;assignments.push({lane:extra,metric:kind,gain:g,invert:cameraExtraInvert[i].checked===true});}
      const requested=cameraDesiredZoom.value.trim(),desiredZoom=requested===""?null:Number(requested);
      if(desiredZoom!==null&&(!Number.isFinite(desiredZoom)||desiredZoom<=0))return;
      cameraConfig={metric,assignments,mask:assignments.reduce((m,a)=>m|(1<<a.lane),0),sensitivity,region,light:cameraLight.checked===true,invert:cameraInvert.checked===true,calibration,desiredZoom};cameraArmed=calibration==="direct";cameraHelper=true;cameraLane=lane;pedalEnabled=true;}
    const epoch=++cameraEpoch;cameraPending=true;cameraInFlight=true;cameraStatus.textContent="Requesting local camera…";syncCamera();
    let stream=null,loadingModel=false;
    try{
      if(webcamSession?.usesLandmarks){
        const session=webcamSession;
        loadingModel=true;
        cameraInFlight=false;
        cameraStatus.textContent="Loading the local hand model…";
        cameraSetupTimer=setTimeout(()=>{if(epoch===cameraEpoch)stopCameraExplicit("Hand model load timed out. Retry or choose Background zones.");},60000);
        const music=await import("/gesture/music.mjs");
        if(epoch!==cameraEpoch || webcamSession!==session || !cameraMode() || document.hidden)return;
        session.detector=music.createPairedHandDetector(session.hands);
        await session.detector.ready;
        if(epoch!==cameraEpoch || webcamSession!==session || !cameraMode() || document.hidden)return;
        clearCameraSetupTimer();
        const count=session.role==="notes" ? session.keys.length : wmScale.length;
        if(get("wmJamGuide")) session.poseLanes=music.getGestureLegend().lanes;
        session.mapPose=music.createPairedGestureMapper(session.hands,session.role,count);
        cameraStatus.textContent="Requesting local camera…";
        textIfChanged("wmStatus","Show an open hand.");
        loadingModel=false;
        cameraInFlight=true;
      }
      // Only a pending permission request must block another acquisition.
      try{
        stream=await media.getUserMedia({audio:false,video:{...(id?{deviceId:{exact:id}}:webcamSession?{facingMode:{ideal:facing},frameRate:{ideal:24,max:30}}:{facingMode:{exact:facing}}),width:{ideal:640},height:{ideal:480}}});
      }finally{cameraInFlight=false;}
      if(epoch!==cameraEpoch||(helper?!cameraMode():!!ws)||document.hidden){disposeCamera(stream);return;}
      const tracks=stream.getVideoTracks();
      if(tracks.length!==1||stream.getTracks().length!==1||tracks[0].readyState==="ended")throw Error("Invalid camera stream");
      const track=tracks[0];cameraStream=stream;cameraVideo.srcObject=stream;cameraVideo.hidden=false;
      if(webcamSession){
        cameraVideo.play().catch(() => {
          if(epoch===cameraEpoch && cameraStream===stream)
            stopCameraExplicit("Camera video playback could not start. Allow video playback for this page, then choose Start Webcam Music.");
        });
      }
      const cameraLost = reason => {
        if(epoch!==cameraEpoch)return;
        if(cameraHelper&&admitted)closeForRecovery(reason);
        else stopCamera(reason+" Start explicitly again.");
      };
      track.addEventListener("ended",()=>cameraLost("Camera ended."));
      track.addEventListener("mute",()=>cameraLost("Camera muted."));
      if(track.muted===true)throw Error("Camera muted");
      const zoom=typeof track.getCapabilities==="function"?track.getCapabilities().zoom:null;
      const currentZoom=zoom ? track.getSettings?.().zoom : null;
      if(zoom&&typeof track.applyConstraints==="function"&&(helper||(Number.isFinite(currentZoom)&&
         currentZoom>=zoom.min&&currentZoom<=zoom.max))&&Number.isFinite(zoom.min)&&Number.isFinite(zoom.max)&&zoom.min>0&&zoom.max>zoom.min){
        cameraZoomRange={min:zoom.min,max:zoom.max,step:Number.isFinite(zoom.step)&&zoom.step>0?zoom.step:0.1};
        cameraZoom.min=String(zoom.min);cameraZoom.max=String(zoom.max);cameraZoom.step=String(cameraZoomRange.step);
        if(Number.isFinite(currentZoom))cameraZoom.value=String(currentZoom);
      }
      if(helper&&cameraConfig?.desiredZoom!==null){
        const requested=cameraConfig.desiredZoom;
        if(!cameraZoomRange||requested<cameraZoomRange.min||requested>cameraZoomRange.max||typeof track.applyConstraints!=="function")throw Error("Requested zoom unavailable");
        cameraSetupTimer=setTimeout(()=>{if(epoch===cameraEpoch)stopCameraExplicit("Camera zoom setup timed out. Stop and restart explicitly.");},3000);
        try{await track.applyConstraints({advanced:[{zoom:requested}]});}
        catch(error){if(epoch!==cameraEpoch)return;throw error;}
        if(epoch===cameraEpoch)clearCameraSetupTimer();
        if(epoch!==cameraEpoch||!cameraMode()||cameraStream!==stream||document.hidden)return;
        const actual=track.getSettings?.().zoom;
        if(!Number.isFinite(actual)||actual<cameraZoomRange.min||actual>cameraZoomRange.max||Math.abs(actual-requested)>0.001)throw Error("Requested zoom not confirmed");
        cameraZoom.value=String(actual);
      }
      const settings=track.getSettings?.()??{};
      sizeMusicVideo(settings.width,settings.height);
      if(helper)cameraTrackSettings={zoom:Number.isFinite(settings.zoom)?settings.zoom:null,deviceId:typeof settings.deviceId==="string"?settings.deviceId:null,facingMode:typeof settings.facingMode==="string"?settings.facingMode:null};
      cameraPending=false;const actualFacing=settings.facingMode;
      const sourceName = typeof track.label === "string" ? track.label.trim().slice(0,120) : "";
      const cameraName = sourceName || (actualFacing === "user" ? "Front camera" : actualFacing === "environment" ? "Rear camera" : "Default camera");
      cameraStatus.textContent="Camera in use · "+cameraName+(webcamSession?". Webcam Music active.":helper?". Motion helper · zoom locked while armed.":". Stop before pairing.");syncCamera();
      if(helper){
        if(!webcamSession?.usesLandmarks){
          const canvas=document.createElement("canvas");canvas.width=webcamSession?32:16;canvas.height=webcamSession?24:12;
          cameraContext=canvas.getContext("2d",{willReadFrequently:true});if(!cameraContext)throw Error("Canvas unavailable");
        }
        cameraStartedAt=performance.now();if(webcamSession)musicWatchdog(webcamSession);
        cameraMotionStatus.textContent="Waiting for local video frames…";
        cameraFrameId=cameraVideo.requestVideoFrameCallback((now,meta)=>cameraFrame(epoch,now,meta));
      }
      if(typeof media.enumerateDevices==="function"){
        // Inventory is best effort and must never hold the capture request fence.
        Promise.resolve().then(()=>media.enumerateDevices()).then(devices=>{if(epoch===cameraEpoch&&cameraStream===stream){showCameraChoices(devices);syncCamera();}}).catch(()=>{});
      }
    } catch (error) {
      if(cameraStream!==stream)disposeCamera(stream);
      if(epoch===cameraEpoch){
        let message = "Camera denied or unavailable. Check the camera and browser permission.";
        if(loadingModel) message="Hand tracking could not load. Retry or choose Background zones.";
        else if(error?.name==="NotAllowedError") message="Camera permission denied. Allow Camera for this site in your browser settings and try again.";
        else if(error?.name==="NotFoundError") message="No matching camera found. Connect a camera or choose another camera direction.";
        else if(error?.name==="NotReadableError") message="Camera could not start. Check whether another app is using it and try again.";
        else if(helper&&!isWebcamMusic()) message="Camera or requested zoom unavailable. Check browser permission and zoom range.";
        stopCameraExplicit(message);
      }
    }
    finally{syncCamera();}
  });
  cameraStop.addEventListener("click",()=>stopCameraExplicit("Camera off."));
  function requestCameraFrame(epoch){
    if(epoch===cameraEpoch&&cameraHelper)
      cameraFrameId=cameraVideo.requestVideoFrameCallback((time,metadata)=>cameraFrame(epoch,time,metadata));
  }
  function cameraFrame(epoch,callbackTime,metadata){
    if(epoch!==cameraEpoch||!cameraHelper||!cameraMode()||!cameraStream)return;
    const track=cameraStream.getVideoTracks()[0];
    const soloMusic = soloWebcam && webcamSession;
    if(!track||track.readyState==="ended"||track.muted===true){
      if(soloMusic) stopCamera("Camera unavailable. Check the selected camera, then choose Start Webcam Music.");
      else close("Camera unavailable. Reconnect explicitly.");
      return;
    }
    cameraFrameId=null;
    const now=performance.now(),mediaTime=metadata?.mediaTime;
    if(soloMusic){if(!checkSoloFrames(soloMusic,now))return;}
    else if((cameraAt!==null&&now-cameraAt>=150)||(cameraAt===null&&now-cameraStartedAt>=3000)){close("Camera frames stopped. Reconnect explicitly.");return;}
    try{
      if(!Number.isFinite(callbackTime)||callbackTime>now||!Number.isFinite(mediaTime)||mediaTime<0||mediaTime<cameraMediaTime)throw Error("Invalid video timing");
      const captureTime=metadata.captureTime;
      if(captureTime!==undefined&&(!Number.isFinite(captureTime)||captureTime<0||captureTime>now))throw Error("Invalid capture timestamp");
      if(now-callbackTime>=150||(captureTime!==undefined&&now-captureTime>=150)){
        if(!soloMusic)throw Error("Stale camera frame");
        // Never extend the stream lifetime or sound a note using queued stale video.
        requestCameraFrame(epoch);
        return;
      }
      const width=metadata.width,height=metadata.height;
      if(width!==undefined||height!==undefined){
        if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||width>8192||height>8192)throw Error("Invalid frame geometry");
        if(cameraGeometry&&(cameraGeometry[0]!==width||cameraGeometry[1]!==height))throw Error("Camera geometry changed");
        if(!cameraGeometry)cameraGeometry=[width,height];
      }
      const settings=track.getSettings?.()??{},locked=cameraTrackSettings;
      if(locked&&((locked.zoom!==null&&(!Number.isFinite(settings.zoom)||Math.abs(settings.zoom-locked.zoom)>.001))||(locked.deviceId!==null&&settings.deviceId!==locked.deviceId)||(locked.facingMode!==null&&settings.facingMode!==locked.facingMode)))throw Error("Camera settings changed");
      if(webcamSession && mediaTime>cameraMediaTime){
        const s=webcamSession;
        cameraMediaTime=mediaTime;cameraAt=now;s.framePaused=false;musicWatchdog(s);
        musicFrame(s,now,Math.min(callbackTime,captureTime ?? callbackTime));
      }else if(!webcamSession && mediaTime>cameraMediaTime){
        cameraContext.drawImage(cameraVideo,0,0,16,12);
        const bytes=cameraContext.getImageData(0,0,16,12).data;
        if(bytes.length!==768)throw Error("Invalid video frame");
        const hasPrevious=cameraSamples!==null;
        if(!hasPrevious)cameraSamples={luma:new Float64Array(192),diffs:new Float64Array(192)};
        const {luma,diffs}=cameraSamples;
        for(let i=0;i<luma.length;i++){
          const offset=i*4;
          const sample=bytes[offset]*.299+bytes[offset+1]*.587+bytes[offset+2]*.114;
          if(!Number.isFinite(sample))throw Error("Invalid pixel");
          diffs[i]=sample-luma[i];
          luma[i]=sample;
        }
        cameraMediaTime=mediaTime;cameraAt=now;
        if(hasPrevious){
          // Motion centroid, not hand/pose recognition. Neutral is independent of inversion.
          const cfg=cameraConfig;if(!cfg)throw Error("Missing camera configuration");
          const xStart=cfg.region==="right"?8:cfg.region==="center"?4:0;
          const xEnd=cfg.region==="left"?8:cfg.region==="center"?12:16;
          const yStart=cfg.region==="center"?3:0,yEnd=cfg.region==="center"?9:12;
          const count=(xEnd-xStart)*(yEnd-yStart);
          let shift=0,total=0,weightedX=0,weightedY=0;
          if(cfg.light){
            for(let y=yStart;y<yEnd;y++)for(let x=xStart;x<xEnd;x++)shift+=diffs[y*16+x];
            shift/=count;
          }
          for(let y=yStart;y<yEnd;y++)for(let x=xStart;x<xEnd;x++){
            const weight=Math.abs(diffs[y*16+x]-shift)/255;total+=weight;weightedX+=weight*(x+.5)/16;weightedY+=weight*(1-(y+.5)/12);
          }
          const amount=total/count,threshold=cfg.sensitivity==="fine"?.012:cfg.sensitivity==="low"?.05:.025;
          const span=cfg.sensitivity==="fine"?.10:cfg.sensitivity==="low"?.35:.20;
          const strength=Math.round(Math.max(0,Math.min(1,(amount-threshold)/span))*100);
          if(!cameraArmed){
            cameraBaseline=strength===0?Math.min(3,cameraBaseline+1):0;
            cameraArmed=cameraBaseline>=3;
            textIfChanged("webCameraMotionStatus",cameraArmed?"Calibrated · move to control":"Keep camera and scene still · "+cameraBaseline+"/3");
            tick();
            requestCameraFrame(epoch);
            return;
          }
          const active=strength>0;
          const valueFor=a=>{if(!active)return 0;const raw=a.metric==="x"?weightedX/total*100:a.metric==="y"?weightedY/total*100:strength;const v=Math.round(Math.max(0,Math.min(100,raw*a.gain)));return a.invert?100-v:v;};
          if(performance.now()-now>=150){close("Camera analysis overdue. Reconnect explicitly.");return;}
          if(active){cameraQuiet=0;
            if(cameraReleaseAt===null&&!pedalMask&&!pedalBusy()){
              for(const a of cfg.assignments)pedalPositions[a.lane]=valueFor(a);
              pedalMask=cfg.mask;pedalQueue.push({snapshot:pedalSnapshot(),at:now});pedalDirty=false;syncPedals();tick();
            }else if(pedalMask===cfg.mask){
              for(const a of cfg.assignments)pedalPositions[a.lane]=valueFor(a);
              // Continuous camera values may coalesce, but never extend the original onset deadline.
              if(pedalSentMask===0&&pedalQueue.length===1&&pedalQueue[0].snapshot.mask===cfg.mask)pedalQueue[0].snapshot=pedalSnapshot();
              else pedalDirty=true;
            }
          }else if(++cameraQuiet>=1&&pedalMask){
            if(pedalSentMask===0&&pendingKind!=="pedalboard"){pedalMask=0;pedalQueue=[];pedalDirty=false;}
            else if(cameraQuiet>=2){cameraReleaseAt=now;releasePedals();}
          }
          textIfChanged("webCameraMotionStatus",cfg.assignments.map(a=>["Expression","Volume","Wah / filter"][a.lane]+": "+valueFor(a)+"%").join(" · ")+" · "+(pedalMask?"helper active":"neutral"));
          tick();
        }
      }
      requestCameraFrame(epoch);
    }catch{
      if(soloMusic) stopCamera("Camera video timing, settings or frame data changed. Check the camera, then choose Start Webcam Music.");
      else close("Camera processing unavailable. Reconnect explicitly.");
    }
  }

  cameraZoom.addEventListener("change",async()=>{
    if(!cameraStream||!cameraZoomRange||cameraZoomPending||ws)return;
    const value=Number(cameraZoom.value),range=cameraZoomRange,epoch=cameraEpoch,track=cameraStream.getVideoTracks()[0];
    if(!Number.isFinite(value)||value<range.min||value>range.max||typeof track.applyConstraints!=="function")return;
    cameraZoomPending=true;syncCamera();
    try{
      await track.applyConstraints({advanced:[{zoom:value}]});
      if(epoch!==cameraEpoch)return;
      const actual=track.getSettings?.().zoom;
      if(Number.isFinite(actual)&&actual>=range.min&&actual<=range.max){cameraZoom.value=String(actual);cameraStatus.textContent="Camera active locally · "+actual.toFixed(2)+"×";}
      else {cameraZoomRange=null;cameraStatus.textContent="Camera active locally · zoom could not be verified.";}
    }catch{if(epoch===cameraEpoch){cameraZoomRange=null;cameraStatus.textContent="Camera active locally · zoom unavailable.";}}
    finally{if(epoch===cameraEpoch){cameraZoomPending=false;syncCamera();}}
  });
  const motionStart=get("motionStart"), motionStop=get("motionStop"), meter=get("tiltMeter"), motionStatus=get("motionStatus");
  let mode="idle", sample=null, neutral=null, sampleAt=0, sentAt=-1, permissionEpoch=0, waitingSince=0, pendingKind=null;
  let lastTouchSend=-Infinity,lastTiltSend=-Infinity;
  let touchQueue=[],touchSent=false,paceTimer=null;
  function touchBusy(){return pointer!==null||touchQueue.length!==0||touchSent||pendingKind==="touch"||pendingKind==="release";}
  function queueTouch(kind,axes){
    if(touchQueue.length>=8){close("Touch input backlog. Reconnect explicitly.");return;}
    touchQueue.push({kind,axes,at:performance.now()});syncControls();tick();
  }
  function sendTouchEdge(){const edge=touchQueue.shift();send(edge.kind,edge.axes);}
  let caps=null,experimentalWorkload=false,workloadRefusal="";
  const groupNeutralHandshake="__GROUP_NEUTRAL__"==="enabled";
  let groupReady=null;
  let releasingAll=false,releaseAllTimer=null;
  let currentView="connection",ackSamples=[];
  let playMode="all",pendingPlayMode=null,modeOptionsKey="",combinedVisible=false;
  const viewNames=["play","setup","connection"];
  const navId=v=>"nav"+v[0].toUpperCase()+v.slice(1);
  function navigationBusy(){return Boolean(webcamSession)||releasingAll||pending||workloadMask()!==0;}
  const panelIDs=["touchSection","drumSection","pianoSection","pedalSection","tiltSection","inertialSection"];
  const panelNames=["XY touch","Drum pads","Piano","Pedalboard","Tilt","Motion dynamics"];
  const layoutKey="tihulu.remote.presentation.v1";
  const defaultLayout=()=>({version:1,order:[...panelIDs],wide:["pianoSection","pedalSection"],size:"normal"});
  function validLayout(value){
    if(!value||typeof value!=="object"||Array.isArray(value)||
       Object.keys(value).sort().join(",")!=="order,size,version,wide"||value.version!==1)return false;
    return Array.isArray(value.order)&&value.order.length===panelIDs.length&&
      new Set(value.order).size===panelIDs.length&&value.order.every(id=>panelIDs.includes(id))&&
      Array.isArray(value.wide)&&value.wide.length<=panelIDs.length&&new Set(value.wide).size===value.wide.length&&
      value.wide.every(id=>panelIDs.includes(id))&&["normal","compact","large"].includes(value.size);
  }
  function loadLayout(){
    try{const raw=window.localStorage?.getItem(layoutKey);
      if(typeof raw==="string"&&raw.length<=1024){const data=JSON.parse(raw);if(validLayout(data))return data;}
    }catch{}
    return defaultLayout();
  }
  // The additional preferences are independent of the v1 panel layout.
  // Existing saved layouts require no migration or rewriting.
  const detailKey="tihulu.remote.panel-details.v1";
  const sizedPanels=["touchSection","drumSection","pianoSection","pedalSection"];
  const gridPanels=["drumSection","pedalSection"];
  const indices=n=>Array.from({length:n},(_,i)=>i);
  const customIDs=[...indices(8).map(i=>"d"+i),...indices(6).map(i=>"p"+i)];
  const defaultDetails=()=>({version:1,sizes:{},columns:{},holds:[],drumOrder:indices(8),pedalOrder:indices(6),custom:[],customColumns:"2",customAliases:{},sliderDefaults:[100,100,0],vertical:[]});
  function validOrder(order,n){
    return Array.isArray(order)&&order.length===n&&new Set(order).size===n&&order.every(i=>Number.isInteger(i)&&i>=0&&i<n);
  }
  function validAlias(v){
    return typeof v==="string"&&v.length>=1&&v.length<=32&&v.trim()===v&&
      !/[\p{Cc}\p{Cf}]/u.test(v)&&/[^\p{White_Space}]/u.test(v);
  }
  function validDetails(d){
    const record=v=>v&&typeof v==="object"&&!Array.isArray(v);
    return record(d)&&Object.keys(d).every(k=>["columns","sizes","version","holds","drumOrder","pedalOrder","custom","customColumns","customAliases","sliderDefaults","vertical"].includes(k))&&d.version===1&&
      (d.sliderDefaults===undefined||(Array.isArray(d.sliderDefaults)&&d.sliderDefaults.length===3&&d.sliderDefaults.every(v=>Number.isInteger(v)&&v>=0&&v<=100)))&&
      (d.vertical===undefined||(Array.isArray(d.vertical)&&d.vertical.length<=3&&new Set(d.vertical).size===d.vertical.length&&d.vertical.every(i=>[0,1,2].includes(i))))&&
      (d.customColumns===undefined||["1","2","3"].includes(d.customColumns))&&
      (d.customAliases===undefined||(record(d.customAliases)&&Object.keys(d.customAliases).length<=8&&
        Array.isArray(d.custom)&&Object.entries(d.customAliases).every(([id,v])=>customIDs.includes(id)&&d.custom.includes(id)&&validAlias(v))))&&
      (d.custom===undefined||(Array.isArray(d.custom)&&d.custom.length<=8&&new Set(d.custom).size===d.custom.length&&d.custom.every(id=>customIDs.includes(id))))&&
      (d.drumOrder===undefined||validOrder(d.drumOrder,8))&&(d.pedalOrder===undefined||validOrder(d.pedalOrder,6))&&
      (d.holds===undefined||(Array.isArray(d.holds)&&d.holds.length<=3&&new Set(d.holds).size===d.holds.length&&d.holds.every(i=>[3,4,5].includes(i))))&&
      record(d.sizes)&&Object.entries(d.sizes).every(([k,v])=>sizedPanels.includes(k)&&["compact","normal","large"].includes(v))&&
      record(d.columns)&&Object.entries(d.columns).every(([k,v])=>gridPanels.includes(k)&&["2","3","4"].includes(v));
  }
  function loadDetails(){
    try{const raw=window.localStorage?.getItem(detailKey);
      if(typeof raw==="string"&&raw.length<=4096){const d=JSON.parse(raw);if(validDetails(d))return {...defaultDetails(),...d};}
    }catch{}
    return defaultDetails();
  }
  let details=loadDetails();
  let layout=loadLayout(),layoutMessage="",layoutOptionsKey="",layoutSyncKey="";
  let layoutDrag=null,layoutHandles=[],layoutHandleEpoch=0,gridOptionsKey="",customOptionsKey="",customActive=[],sliderOptionsKey="",sliderValueKey="",aliasInputKey="";
  function availablePanels(){
    if(!caps)return [];
    const available=[caps.touch,Boolean(caps.drums),Boolean(caps.piano),Boolean(caps.pedals),caps.tilt,caps.acceleration||caps.rotation];
    return layout.order.filter(id=>available[panelIDs.indexOf(id)]);
  }
  // A heartbeat has no musical ownership. Keep idle editing usable even
  // when the existing liveness ACK is outstanding; never change scheduling.
  function canEditLayout(){
    return admitted&&caps&&currentView==="setup"&&!releasingAll&&
      workloadMask()===0&&(!pending||pendingKind==="heartbeat");
  }
  function applyLayout(){
    const play=get("playView");
    // Keep visual and keyboard/screen-reader navigation order consistent.
    // Only called at initialization or an admitted idle editor action.
    customActive=details.custom.filter(customMapped);
    if(customActive.length)play.appendChild(get("customSection"));
    for(const [index,id] of layout.order.entries()){
      const element=get(id);
      element.style.order=String(index);
      element.setAttribute("data-wide",String(layout.wide.includes(id)));
      element.setAttribute("data-size",details.sizes[id]??layout.size);
      play.appendChild(element);
    }
    play.setAttribute("data-size",layout.size);
    get("drumGrid").setAttribute("data-columns",details.columns.drumSection??"auto");
    get("pedalGrid").setAttribute("data-columns",details.columns.pedalSection??"auto");
    for(const i of details.drumOrder)get("drumGrid").appendChild(get("drum"+i));
    for(const i of details.pedalOrder)get("pedalGrid").appendChild(get("pedalCell"+i));
    get("customGrid").setAttribute("data-columns",details.customColumns);
    for(const id of customActive)get("customGrid").appendChild(customNode(id));
    get("customSection").style.order=customActive.length?"-1":"6";
    if(!customActive.length)play.appendChild(get("customSection"));
    for(const i of [0,1,2]){
      const vertical=details.vertical.includes(i),slider=get("pedalLevel"+i);
      slider.setAttribute("data-vertical",String(vertical));
      slider.setAttribute("aria-orientation",vertical?"vertical":"horizontal");
    }
    syncSections();syncPedals();syncCustom();renderMapping();
  }
  function clearLayoutDrag(){
    layoutDrag=null;
    for(const h of layoutHandles)h.button.setAttribute("data-target","false");
  }
  function dragTarget(y){
    if(!Number.isFinite(y)||!layoutHandles.length)return null;
    // The handles are a small fixed list; no host-provided geometry.
    for(const h of layoutHandles){
      const rect=h.button.getBoundingClientRect();
      if(!Number.isFinite(rect.top)||!Number.isFinite(rect.height)||rect.height<=0)return null;
      if(y<=rect.top+rect.height/2)return h.id;
    }
    return layoutHandles.at(-1).id;
  }
  function rebuildLayoutHandles(available){
    clearLayoutDrag();
    const epoch=++layoutHandleEpoch;
    const currentHandle=()=>epoch===layoutHandleEpoch;
    layoutHandles=available.map(id=>{
      const button=document.createElement("button");
      button.type="button";button.textContent="↕ "+panelNames[panelIDs.indexOf(id)];
      button.setAttribute("aria-label","Reorder "+panelNames[panelIDs.indexOf(id)]);
      button.addEventListener("click",()=>{
        if(!currentHandle()||!canEditLayout())return;
        get("layoutPanel").value=id;syncLayout();
      });
      button.addEventListener("pointerdown",e=>{
        if(!currentHandle()||!canEditLayout()||layoutDrag||e.button!==0||!Number.isFinite(e.clientY))return;
        e.preventDefault();
        try{button.setPointerCapture(e.pointerId);}catch{return;}
        layoutDrag={id,pointer:e.pointerId,connection:ws,startY:e.clientY,target:id};
        button.setAttribute("data-target","true");
      });
      button.addEventListener("pointermove",e=>{
        if(!currentHandle()||layoutDrag?.pointer!==e.pointerId||layoutDrag.id!==id)return;
        if(!canEditLayout()||layoutDrag.connection!==ws){clearLayoutDrag();return;}
        e.preventDefault();
        layoutDrag.target=dragTarget(e.clientY)??id;
        for(const h of layoutHandles)h.button.setAttribute("data-target",String(h.id===layoutDrag.target));
      });
      button.addEventListener("pointerup",e=>{
        const drag=layoutDrag;
        if(!currentHandle()||drag?.pointer!==e.pointerId||drag.id!==id)return;
        clearLayoutDrag();
        if(!canEditLayout()||drag.connection!==ws||!Number.isFinite(e.clientY))return;
        if(Math.abs(e.clientY-drag.startY)<8){get("layoutPanel").value=id;syncLayout();return;}
        const target=dragTarget(e.clientY);
        if(target)movePanelTo(id,target);
      });
      for(const event of ["pointercancel","lostpointercapture"])button.addEventListener(event,e=>{
        if(currentHandle()&&layoutDrag?.pointer===e.pointerId&&layoutDrag.id===id)clearLayoutDrag();
      });
      return {id,button};
    });
    get("layoutDragList").replaceChildren(...layoutHandles.map(h=>h.button));
  }
  function movePanelTo(id,target){
    if(!canEditLayout())return;
    const available=availablePanels(),from=available.indexOf(id),to=available.indexOf(target);
    if(from<0||to<0||from===to)return;
    clearLayoutDrag();
    available.splice(from,1);available.splice(to,0,id);
    // Dormant panels retain their saved positions.
    let next=0;const visible=new Set(available);
    layout.order=layout.order.map(p=>visible.has(p)?available[next++]:p);
    get("layoutPanel").value=id;
    layoutMessage="Layout changed. Save to retain it.";applyLayout();syncLayout();
  }
  function customMapped(id){
    return customIDs.includes(id)&&has(id[0]==="d"?"drums":"pedals",Number(id[1]));
  }
  function customNode(id){return get((id[0]==="d"?"drum":"pedalCell")+id[1]);}
  function customLabel(id){return labelFor((id[0]==="d"?9:43)+Number(id[1]));}
  function localAlias(id){return customActive.includes(id)?(details.customAliases[id]??""):"";}
  function customEditorLabel(id){const original=customLabel(id);return details.customAliases[id]?details.customAliases[id]+" · "+original:original;}
  function syncCustom(){
    const drums=Boolean(caps)&&playMode!=="stick"&&modeAllows("drums")&&customActive.some(id=>id[0]==="d");
    const pedals=Boolean(caps)&&modeAllows("pedals")&&customActive.some(id=>id[0]==="p"&&synthVisible(Number(id[1])));
    for(const id of customActive)customNode(id).hidden=!modeAllows(id[0]==="d"?"drums":"pedals")||!customMapped(id)||(id[0]==="p"&&!synthVisible(Number(id[1])));
    get("customSection").hidden=!drums&&!pedals;
    for(const [id,visible,enabled,label] of [["customDrumEnable",drums,drumEnabled,"drum pads"],["customPedalEnable",pedals,pedalEnabled,"pedalboard"]]){
      const b=get(id);b.hidden=!visible;b.disabled=!visible||!admitted||releasingAll;
      const title=(enabled?"Disable ":"Enable ")+label;
      if(b.textContent!==title)b.textContent=title;
    }
    for(const [id,visible,enabled] of [["customDrumRelease",drums,drumEnabled],["customPedalRelease",pedals,pedalEnabled]]){
      const b=get(id);b.hidden=!visible;b.disabled=!visible||!admitted||releasingAll||!enabled||currentView!=="play";
    }
  }
  function syncCustomEditor(editable){
    const columns=get("customColumns");columns.disabled=!editable;columns.value=details.customColumns;
    const available=customIDs.filter(id=>customMapped(id)&&!details.custom.includes(id));
    const chosen=details.custom;
    const chosenLabel=id=>customMapped(id)?customEditorLabel(id):((id[0]==="d"?"Pad ":"Pedal ")+(Number(id[1])+1)+" (not mapped)");
    const key=JSON.stringify([available,chosen,available.map(customLabel),chosen.map(chosenLabel)]);
    if(key!==customOptionsKey){
      for(const [id,ids] of [["customAddChoice",available],["customChoice",chosen]]){
        const control=get(id),before=control.value;
        control.replaceChildren(...ids.map(value=>{
          const option=document.createElement("option");option.value=value;option.textContent=id==="customChoice"?chosenLabel(value):customLabel(value);return option;
        }));
        control.value=ids.includes(before)?before:(ids[0]??"");
      }
      customOptionsKey=key;
    }
    const index=chosen.indexOf(get("customChoice").value),canAdd=editable&&details.custom.length<8&&available.includes(get("customAddChoice").value);
    get("customAddChoice").disabled=!editable||!available.length||details.custom.length>=8;
    get("customChoice").disabled=!editable||index<0;
    get("customAdd").disabled=!canAdd;
    get("customRemove").disabled=!editable||index<0;
    get("customUp").disabled=!editable||index<=0;
    get("customDown").disabled=!editable||index<0||index===chosen.length-1;
    const alias=get("customAlias"),selected=chosen[index],aliasKey=JSON.stringify([selected,details.customAliases[selected]??""]);
    if(aliasInputKey!==aliasKey){aliasInputKey=aliasKey;alias.value=details.customAliases[selected]??"";}
    alias.disabled=get("customAliasApply").disabled=!editable||index<0;
    get("customAliasClear").disabled=!editable||index<0||!details.customAliases[selected];
  }
  function changeCustomAlias(clear){
    const id=get("customChoice").value,input=get("customAlias"),value=input.value.trim();
    if(!canEditLayout()||!details.custom.includes(id))return;
    if(!clear&&!validAlias(value)){layoutMessage="Use 1–32 printable characters for the local label.";syncLayout();return;}
    if(clear)delete details.customAliases[id];else details.customAliases[id]=value;
    aliasInputKey="";clearLayoutDrag();layoutMessage="Local label changed. Save to retain it.";applyLayout();syncLayout();
  }
  function changeCustomColumns(){
    const control=get("customColumns"),value=control.value;
    if(!canEditLayout()||!["1","2","3"].includes(value)){control.value=details.customColumns;return;}
    details.customColumns=value;clearLayoutDrag();layoutMessage="Custom panel changed. Save to retain it.";applyLayout();syncLayout();
  }
  function changeCustom(action){
    if(!canEditLayout())return;
    const id=get(action==="add"?"customAddChoice":"customChoice").value;
    if(!customIDs.includes(id))return;
    const chosen=details.custom,index=chosen.indexOf(id);
    if(action==="add"){
      if(!customMapped(id)||details.custom.includes(id)||details.custom.length>=8)return;
      details.custom.push(id);
    }else if(action==="remove"){
      if(index<0)return;details.custom=details.custom.filter(x=>x!==id);delete details.customAliases[id];
    }else if(action==="up"||action==="down"){
      const next=index+(action==="up"?-1:1);
      if(index<0||next<0||next>=chosen.length)return;
      [chosen[index],chosen[next]]=[chosen[next],chosen[index]];
    }else{return;}
    clearLayoutDrag();layoutMessage="Custom panel changed. Save to retain it.";applyLayout();syncLayout();
  }
  function syncSliderEditor(editable){
    const available=[0,1,2].filter(i=>has("pedals",i)),choice=get("sliderChoice");
    get("sliderEditor").hidden=!available.length;
    const key=JSON.stringify([available,available.map(i=>labelFor(43+i))]);
    if(key!==sliderOptionsKey){
      const old=choice.value;
      choice.replaceChildren(...available.map(i=>{
        const option=document.createElement("option");option.value=String(i);option.textContent=labelFor(43+i);return option;
      }));
      choice.value=available.map(String).includes(old)?old:(available.length?String(available[0]):"");
      sliderOptionsKey=key;
    }
    const index=available.map(String).indexOf(choice.value),i=index<0?null:available[index];
    const allowed=editable&&i!==null;
    choice.disabled=!allowed;
    get("sliderDirection").disabled=get("sliderDefault").disabled=get("sliderApply").disabled=!allowed;
    // Keep an in-progress numeric edit intact across idle heartbeat ACKs.
    const valueKey=JSON.stringify([i,i===null?null:details.sliderDefaults[i],i!==null&&details.vertical.includes(i)]);
    if(valueKey!==sliderValueKey){
      get("sliderDefault").value=i===null?"":String(details.sliderDefaults[i]);
      get("sliderDirection").value=i!==null&&details.vertical.includes(i)?"vertical":"horizontal";
      sliderValueKey=valueKey;
    }
  }
  function applySliderSettings(){
    if(!canEditLayout())return;
    const raw=get("sliderChoice").value,i=Number(raw),levelRaw=get("sliderDefault").value,
      level=Number(levelRaw),direction=get("sliderDirection").value;
    if(!["0","1","2"].includes(raw)||!has("pedals",i)||
       !/^(0|[1-9][0-9]{0,2})$/.test(levelRaw)||!Number.isInteger(level)||level>100||
       !["horizontal","vertical"].includes(direction))return;
    clearLayoutDrag();details.sliderDefaults[i]=level;pedalPositions[i]=level;
    details.vertical=details.vertical.filter(v=>v!==i);
    if(direction==="vertical")details.vertical.push(i);
    layoutMessage="Slider settings changed. Save to retain them.";applyLayout();syncLayout();
  }
  function gridChoice(){
    const panel=get("layoutPanel").value;
    if(panel==="drumSection"&&caps?.drums)return {kind:"drums",order:"drumOrder",label:9};
    if(panel==="pedalSection"&&caps?.pedals)return {kind:"pedals",order:"pedalOrder",label:43};
    return null;
  }
  function visibleGrid(choice){return choice?details[choice.order].filter(i=>has(choice.kind,i)&&!customActive.includes((choice.kind==="drums"?"d":"p")+i)):[];}
  function syncGridEditor(editable){
    const choice=gridChoice(),available=visibleGrid(choice),control=get("gridControl");
    get("gridOrderEditor").hidden=!choice;
    const key=choice?JSON.stringify([choice.kind,available,available.map(i=>labelFor(choice.label+i))]):"";
    if(key!==gridOptionsKey){
      const before=control.value;
      control.replaceChildren(...available.map(i=>{
        const option=document.createElement("option");
        option.value=String(i);option.textContent=labelFor(choice.label+i);return option;
      }));
      control.value=available.map(String).includes(before)?before:(available.length?String(available[0]):"");
      gridOptionsKey=key;
    }
    const index=available.map(String).indexOf(control.value);
    control.disabled=!editable||index<0;
    get("gridControlUp").disabled=!editable||index<=0;
    get("gridControlDown").disabled=!editable||index<0||index===available.length-1;
  }
  function moveGridControl(delta){
    if(!canEditLayout())return;
    const choice=gridChoice(),available=visibleGrid(choice);
    const index=available.map(String).indexOf(get("gridControl").value);
    if(!choice||index<0||index+delta<0||index+delta>=available.length)return;
    clearLayoutDrag();
    [available[index],available[index+delta]]=[available[index+delta],available[index]];
    const mapped=new Set(available);let offset=0;
    details[choice.order]=details[choice.order].map(i=>mapped.has(i)?available[offset++]:i);
    layoutMessage="Control order changed. Save to retain it.";applyLayout();syncLayout();
  }
  function syncLayout(){
    const visible=Boolean(caps)&&currentView==="setup";
    get("layoutSection").hidden=!visible;
    // The play/ACK hot path must not rebuild editor options or write
    // layout attributes on every performance sample.
    if(!visible){
      if(layoutDrag)clearLayoutDrag();
      layoutSyncKey="";
      // On disconnection retire detached handlers as well as drag state.
      if(!caps&&layoutHandles.length){
        layoutHandleEpoch++;layoutHandles=[];layoutOptionsKey="";
        get("layoutDragList").replaceChildren();
        get("layoutPanel").replaceChildren();
      }
      if(!caps&&gridOptionsKey){gridOptionsKey="";get("gridControl").replaceChildren();}
      if(!caps&&customOptionsKey){customOptionsKey="";aliasInputKey="";get("customAlias").value="";get("customAddChoice").replaceChildren();get("customChoice").replaceChildren();}
      if(!caps&&sliderOptionsKey){sliderOptionsKey="";sliderValueKey="";get("sliderChoice").replaceChildren();}
      return;
    }
    const panel=get("layoutPanel"),available=availablePanels(),key=available.join(",");
    if(key!==layoutOptionsKey){
      const previous=panel.value;
      // Known fixed identifiers/labels only; no host text enters markup.
      panel.replaceChildren(...available.map(id=>{
        const option=document.createElement("option");
        option.value=id;option.textContent=panelNames[panelIDs.indexOf(id)];return option;
      }));
      panel.value=available.includes(previous)?previous:(available[0]||"");
      layoutOptionsKey=key;
      rebuildLayoutHandles(available);
    }
    const editable=Boolean(canEditLayout()),selected=panel.value,index=available.indexOf(selected);
    if(!editable&&layoutDrag)clearLayoutDrag();
    syncGridEditor(editable);syncCustomEditor(editable);syncSliderEditor(editable);
    const stateKey=JSON.stringify([editable,key,selected,layout.wide,layout.size,details,layoutMessage]);
    if(stateKey===layoutSyncKey)return;
    layoutSyncKey=stateKey;
    panel.disabled=!editable||available.length===0;
    for(const h of layoutHandles)h.button.disabled=!editable;
    get("layoutUp").disabled=!editable||index<=0;
    get("layoutDown").disabled=!editable||index<0||index===available.length-1;
    get("layoutWide").disabled=!editable||index<0;
    get("layoutWide").setAttribute("aria-pressed",String(layout.wide.includes(selected)));
    get("layoutSize").value=layout.size;get("layoutSize").disabled=!editable;
    get("panelSize").value=details.sizes[selected]??"inherit";
    get("panelSize").disabled=!editable||!sizedPanels.includes(selected)||index<0;
    get("panelColumns").value=details.columns[selected]??"auto";
    get("panelColumns").disabled=!editable||!gridPanels.includes(selected)||index<0;
    get("pedalBehavior").hidden=!Boolean(caps?.pedals&56);
    for(const i of [3,4,5]){
      const control=get("pedalMode"+i);
      control.value=details.holds.includes(i)?"hold":"toggle";
      control.disabled=!editable||!has("pedals",i);
    }
    get("layoutSave").disabled=get("layoutReset").disabled=!editable;
    textIfChanged("layoutStatus",!editable&&caps?"Release and disable controls to edit.":layoutMessage);
  }
  function changePanelOrder(delta){
    if(!canEditLayout())return;
    const available=availablePanels(),id=get("layoutPanel").value,index=available.indexOf(id);
    if(index<0||index+delta<0||index+delta>=available.length)return;
    movePanelTo(id,available[index+delta]);
  }
  function changePanelWidth(){
    if(!canEditLayout())return;
    const id=get("layoutPanel").value;if(!availablePanels().includes(id))return;
    clearLayoutDrag();
    layout.wide=layout.wide.includes(id)?layout.wide.filter(x=>x!==id):[...layout.wide,id];
    layoutMessage="Layout changed. Save to retain it.";applyLayout();syncLayout();
  }
  function changeLayoutSize(){
    if(!canEditLayout()||!["normal","compact","large"].includes(get("layoutSize").value)){syncLayout();return;}
    clearLayoutDrag();
    layout.size=get("layoutSize").value;
    layoutMessage="Layout changed. Save to retain it.";applyLayout();syncLayout();
  }
  function changePanelDetail(kind){
    const id=get("layoutPanel").value;
    if(!canEditLayout()||!availablePanels().includes(id))return;
    const sizing=kind==="sizes",control=get(sizing?"panelSize":"panelColumns"),value=control.value;
    if(!(sizing?sizedPanels:gridPanels).includes(id))return;
    const choices=sizing?["inherit","compact","normal","large"]:["auto","2","3","4"];
    if(!choices.includes(value))return;
    clearLayoutDrag();
    if(value===choices[0])delete details[kind][id];else details[kind][id]=value;
    layoutMessage="Layout changed. Save to retain it.";applyLayout();syncLayout();
  }
  function changePedalBehavior(i){
    if(!canEditLayout()||![3,4,5].includes(i)||!has("pedals",i))return;
    const value=get("pedalMode"+i).value;
    if(!["hold","toggle"].includes(value))return;
    clearLayoutDrag();
    details.holds=details.holds.filter(x=>x!==i);
    if(value==="hold")details.holds.push(i);
    layoutMessage="Pedal behavior changed. Save to retain it.";applyLayout();syncLayout();
  }
  function saveLayout(){
    if(!canEditLayout()||!validLayout(layout)||!validDetails(details))return;
    try{
      window.localStorage.setItem(layoutKey,JSON.stringify(layout));
      window.localStorage.setItem(detailKey,JSON.stringify(details));
      layoutMessage="Saved on this browser.";
    }catch{layoutMessage="Storage unavailable or incomplete. Current layout remains in this page.";}
    syncLayout();
  }
  function resetLayout(){
    if(!canEditLayout())return;
    clearLayoutDrag();
    layout=defaultLayout();details=defaultDetails();pedalPositions=[...details.sliderDefaults];sliderValueKey="";aliasInputKey="";
    try{window.localStorage.removeItem(layoutKey);window.localStorage.removeItem(detailKey);layoutMessage="Default layout restored.";}
    catch{layoutMessage="Default layout restored for this page; saved data could not be removed.";}
    applyLayout();syncLayout();
  }
  const playModes=[
    ["all","All assigned controls",[]],
    ["xy","XY / pitch bend (as mapped)",["touch"]],
    ["piano","Piano / note strips",["piano"]],
    ["chord","Chord pads",["piano"]],
    ["arp","Arpeggiator",["piano"]],
    ["seq","Step sequencer",["piano"]],
    ["drums","Drum pads",["drums"]],
    ["stick","Air stick (motion to drum pad)",["drums"]],
    ["pedals","Pedals / effects",["pedals"]],
    ["webcam","Webcam Music · hands",[]],
    ["camera","Camera motion helper (experimental)",[]],
    ["tilt","Tilt / orientation",["tilt"]],
    ["gyro","Gyro / rotation",["rotation"]],
    ["accel","Acceleration / Air Drums",["acceleration"]],
    ["motion","All assigned motion sensors",["tilt","rotation","acceleration"]]
  ];
  function modeAvailable(id){
    const entry=playModes.find(p=>p[0]===id);
    if(id==="webcam")return Boolean(caps);
    if(id==="chord")return Boolean(caps)&&chordShapes.some((_,i)=>chordAvailable(i));
    return Boolean(caps&&entry&&(["arp","seq"].includes(id)?Boolean(caps.piano&33554431):id==="camera"?Boolean(caps.pedals&7):id==="all"||entry[2].some(kind=>Boolean(caps[kind]))));
  }
  function modeAllows(kind){
    return playMode==="all"||(kind==="pedals"&&synthOpen&&["piano","arp","chord","seq"].includes(playMode))||Boolean(playModes.find(p=>p[0]===playMode)?.[2].includes(kind));
  }
  const phoneInstruments = [
    ["piano","Piano","Tap keys or note strips."],
    ["drums","Drum pads","Tap the pieces of your kit."],
    ["stick","Air Drums","Hold the phone like a stick."],
    ["webcam","Webcam Music","Play notes or control a keyboard with your hand."],
    ["pedals","Effects & pedals","Use sliders and switches on screen."],
    ["xy","XY pad","Slide one finger across two axes."],
    ["motion","Motion sensors","Tilt or rotate the device."]
  ];
  function openCombinedControls() {
    if(!admitted || currentView!=="play" || releasingAll)return;
    get("playMode").value="all";choosePlayMode();
  }
  function buildInstrumentCards() {
    const cards = get("instrumentCards");
    const choices = phoneInstruments.filter(([id]) => modeAvailable(id) &&
      (id!=="webcam" || Boolean(caps?.piano&33554431 || caps?.pedals&15)));
    cards.replaceChildren(...choices.map(([id,title,action]) => {
      const button=document.createElement("button"),name=document.createElement("strong"),detail=document.createElement("span");
      button.type="button";button.setAttribute("data-mode",id);
      name.textContent=title;detail.textContent=action;
      button.appendChild(name);button.appendChild(detail);
      button.addEventListener("click",()=>{get("playMode").value=id;choosePlayMode();});
      return button;
    }));
  }
  function syncPlayMode(){
    const select=get("playMode");
    const key=JSON.stringify(playModes.map(p=>[p[0],modeAvailable(p[0])]));
    if(key!==modeOptionsKey){
      select.replaceChildren(...playModes.map(([id,label])=>{
        const option=document.createElement("option");option.value=id;
        const available=modeAvailable(id);
        option.disabled=!available;option.textContent=label+(available?"":id==="chord"?" — no complete chord assigned":" — not assigned");
        return option;
      }));
      buildInstrumentCards();modeOptionsKey=key;
    }
    select.value=pendingPlayMode??playMode;
    select.disabled=!admitted||!caps||currentView!=="play"||releasingAll;
    const choosing=Boolean(admitted && currentView==="play" && playMode==="all" && !combinedVisible && !workloadMask());
    get("playView").setAttribute("data-choosing",String(choosing));
    if(choosing && !get("instrumentMenu").open)get("instrumentMenu").open=true;
    get("combinedControls").disabled=select.disabled;
    for(const b of get("instrumentCards").children)if(b.disabled!==select.disabled)b.disabled=select.disabled;
    const selected=playModes.find(p=>p[0]===playMode);
    textIfChanged("instrumentTitle",choosing?"Choose an instrument":(selected?.[1]||"Instrument")+" · change");
    textIfChanged("playModeStatus",pendingPlayMode!==null?"Releasing previous controls; waiting for Mac acknowledgments…":
      choosing ? "" : "Switching instruments releases the previous controls.");
  }
  function choosePlayMode(){
    const id=get("playMode").value;
    if(currentView==="play" && admitted && caps && !releasingAll && modeAvailable(id) && id==="all") {
      combinedVisible=true;
      get("instrumentMenu").open=false;
    }
    if(currentView!=="play"||!admitted||!caps||releasingAll||!modeAvailable(id)||id===playMode){
      syncPlayMode();return;
    }
    // Global release already cancels unsent onsets, waits for ACKs and
    // closes on timeout. Never open a second lane or arm automatically.
    pendingPlayMode=id;
    releaseMyControls();
  }
  function syncNavigation(){
    for(const v of viewNames){
      get(v+"View").hidden=currentView!==v;
      const b=get(navId(v));b.setAttribute("aria-pressed",String(currentView===v));
      b.disabled=v!==currentView&&(!caps||navigationBusy());
    }
    textIfChanged("navStatus",caps&&navigationBusy()?"Release and disable controls before changing views.":"");
  }
  function chooseView(v){
    if(!viewNames.includes(v)||v===currentView||!caps||navigationBusy())return;
    currentView=v;syncControls();
  }
  function textIfChanged(id,value){const el=get(id);if(el.textContent!==value)el.textContent=value;}
  function syncLatency(){
    const now=performance.now();
    ackSamples=ackSamples.filter(x=>now-x.at<2000);
    const values=ackSamples.map(x=>x.elapsed).sort((a,b)=>a-b),n=values.length;
    const median=n?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null;
    textIfChanged("ackLatency",median!==null?"Mac ACK round trip (recent median): "+Math.round(median)+" ms. Not MIDI/audio latency.":"Mac ACK round trip: no recent sample.");
  }
  function recordAck(){
    const now=performance.now(),elapsed=now-lastSend;
    if(Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=220){ackSamples.push({elapsed,at:now});if(ackSamples.length>8)ackSamples.shift();}
    syncLatency();
  }
  const releaseAll=get("releaseAll");
  function cancelGlobalTimer(){if(releaseAllTimer!==null)clearTimeout(releaseAllTimer);releaseAllTimer=null;}
  function revealPlayControl(candidates){
    const target=candidates.find(button=>!button.disabled&&button.getClientRects?.().length);
    if(!target)return;
    const rect=target.getBoundingClientRect();
    const top=get("remoteBar").getBoundingClientRect().height+8;
    if(rect.top<top||rect.bottom>window.innerHeight)window.scrollBy(0,rect.top-top);
  }
  function finishGlobalRelease(){
    if(!releasingAll||pending||workloadMask()!==0)return false;
    cancelGlobalTimer();releasingAll=false;
    const nextMode=pendingPlayMode;
    pendingPlayMode=null;
    const switched=nextMode!==null&&modeAvailable(nextMode);
    if(switched){get("instrumentMenu").open=false;playMode=nextMode;synthOpen=false;dialDrags.clear();arpSelected.clear();}
    drumStatus.textContent=pianoStatus.textContent=pedalStatus.textContent="Off.";
    status.textContent=switched?"Connected. Only mapped controls are available.":
      "My controls released locally; required Mac acknowledgments received. MIDI/audio output not confirmed. Enable controls again to play.";
    syncControls();
    if(switched&&playMode==="webcam")revealPlayControl([wm.Role]);
    if(switched&&playMode==="drums")revealPlayControl([drumEnable]);
    if(switched&&playMode==="piano")revealPlayControl([pianoEnable]);
    return true;
  }
  function releaseMyControls(){
    if(!admitted||!caps||releasingAll)return;
    releasingAll=true;const now=performance.now();
    if(webcamSession?.inputOnly)stopMusic();
    if(cameraHelper){if(pedalSentMask!==0||pendingKind==="pedalboard")cameraReleaseAt??=now;stopCamera("Camera stopped; releasing controls.");}
    // Cancel unsent onsets; retain the state of every already sent owner.
    pointer=null;position=null;dot.hidden=true;touchQueue=touchSent?[{kind:"release",at:now}]:[];
    resetStick();drumEnabled=false;drumOwners.clear();drumDesired=0;drumQueue=[];drumEmergency=drumSent!==0;
    resetPhrase();pianoEnabled=false;pianoOwners.clear();pianoDesired=0;pianoQueue=[];pianoEmergency=pianoSent!==0;
    // Retire active dial gestures alongside the held pedal owners.
    dialDrags.clear();pedalEnabled=false;pedalHoldOwners.clear();pedalMask=0;pedalQueue=[];pedalDirty=false;pedalEmergency=pedalSentMask!==0;
    drumStatus.textContent=pianoStatus.textContent=pedalStatus.textContent="Off; releasing sent controls.";
    permissionEpoch++;window.removeEventListener("deviceorientation",orientation);
    if(mode==="arming"||mode==="active"||mode==="releasing"){mode="releasing";sample=null;motionStatus.textContent="Releasing…";}
    else resetMotion("Off.");
    for(const s of streams){
      s.epoch++;
      if(s.mode==="arming"||s.mode==="active"||s.mode==="releasing"){s.mode="releasing";s.sample=null;s.status.textContent="Releasing…";}
      else resetInertial(s,"Off.");
    }
    syncInertialListener();workloadRefusal="";
    status.textContent="Releasing my controls; unsent inputs canceled…";
    releaseAllTimer=setTimeout(()=>close("Release not fully acknowledged. Mac cleanup not confirmed. Request a new invitation."),350);
    syncControls();if(!finishGlobalRelease())tick();
  }
  // This page is served only with the compatible host implementation.
  const mappingV8=true,mappingLabelsV8=true;
  let mappingStage=null,mappingRows=null,mappingLabels=new Map(),mappingTimer=null,mappingBudget=null;
  const mappingNames=["X","Y","Contact","Tilt yaw","Tilt pitch","Tilt roll","Acceleration","Rotation","Air strike",
    ...Array.from({length:8},(_,i)=>"Pad "+(i+1)),...Array.from({length:25},(_,i)=>"Key "+(i+1)),"Piano sustain",
    "Expression","Volume","Wah / Filter","Pedal sustain","Switch A","Switch B"];
  // Bounded specialized grammar: flat envelope plus fixed-width integer rows.
  // Decoded keys are unique; no generic recursive parser or coercion.
  function parseMapping(data,labels=false){
    if(typeof data!=="string"||data.length>256||/[^\x00-\x7f]/.test(data))return null;
    const ws="[ \\t\\r\\n]*",uint="(?:0|[1-9][0-9]*)";
    const token='"(?:[^"\\\\\\x00-\\x1f]|\\\\(?:["\\\\/bfnrt]|u[0-9a-fA-F]{4}))*"';
    const tuple="\\["+ws+(labels?uint+ws+","+ws+token:Array(5).fill(uint).join(ws+","+ws))+ws+"\\]";
    const rows="\\["+ws+"(?:"+tuple+(labels?"":"(?:"+ws+","+ws+tuple+"){0,7}")+")?"+ws+"\\]";
    const member=new RegExp(ws+"("+token+")"+ws+":"+ws+"("+token+"|"+uint+"|true|false|"+rows+")"+ws,"y");
    const start=/[ \t\r\n]*\{[ \t\r\n]*/y,end=/[ \t\r\n]*\}[ \t\r\n]*$/y,comma=/[ \t\r\n]*,[ \t\r\n]*/y;
    let at=0;const keys=new Set(),out=Object.create(null);
    function take(re){re.lastIndex=at;const m=re.exec(data);if(m)at=re.lastIndex;return m;}
    try{
      if(!take(start))return null;
      let m;
      while((m=take(member))){
        const key=JSON.parse(m[1]),raw=m[2];
        if(keys.has(key)||!(labels?["kind","version","sequence","page","pages","total","rows"]:["kind","version","sequence","page","pages","total","detail","rows"]).includes(key))return null;
        keys.add(key);
        if(["version","sequence","page","pages","total"].includes(key)&&!/^(0|[1-9][0-9]*)$/.test(raw))return null;
        if(key==="rows"&&!raw.startsWith("["))return null;
        out[key]=JSON.parse(raw);
        if(take(end))return at===data.length&&keys.size===(labels?7:8)?out:null;
        if(!take(comma))return null;
      }
    }catch{}
    return null;
  }
  function rowValid(r){
    if(!Array.isArray(r)||r.length!==5||!r.every(Number.isSafeInteger))return false;
    const [signal,kind,channel,number,count]=r;
    if(signal<0||signal>48||kind<0||kind>3||channel<0||channel>15||count<1||count>64)return false;
    if(kind===0&&(number<0||number>127))return false;
    if(kind===1&&(number<0||number>119||[0,6,32,38,64,96,97,98,99,100,101].includes(number)))return false;
    if(kind>=2&&number!==0)return false;
    if(signal>=8&&signal<=41&&kind!==0)return false;
    if([42,46].includes(signal)&&kind!==3)return false;
    if((signal>=3&&signal<=7||signal>=43&&signal<=45)&&kind!==1&&kind!==2)return false;
    if(signal>=47&&kind!==1)return false;
    return true;
  }
  function ordered(a,b){for(let i=0;i<4;i++){if(a[i]!==b[i])return a[i]<b[i];}return false;}
  function coverage(rows,manifest){
    const ids=new Set(rows.map(r=>r[0])),any=(a,b)=>[...ids].some(i=>i>=a&&i<=b);
    const bits=(a,b)=>[...ids].filter(i=>i>=a&&i<=b).reduce((m,i)=>m|(1<<(i-a)),0);
    return manifest.touch===any(0,2)&&manifest.tilt===any(3,5)&&manifest.acceleration===(ids.has(6)||ids.has(8))&&
      manifest.rotation===ids.has(7)&&manifest.airDrums===ids.has(8)&&manifest.drums===bits(9,16)&&
      manifest.piano===bits(17,42)&&manifest.pedals===bits(43,48);
  }
  function targetText(r){return "Ch "+(r[2]+1)+" · "+(["Note "+r[3],"CC "+r[3],"Pitch bend","Sustain (CC64)"][r[1]])+(r[4]>1?" ×"+r[4]:"");}
  function targets(id){return mappingRows?.filter(r=>r[0]===id)||[];}
  function verifiedScale(){
    if(!mappingRows||!caps)return false;
    for(let i=0;i<25;i++)if(has("piano",i)){
      const r=targets(17+i);if(!r.length||!r.every(x=>x[1]===0&&x[3]===48+i))return false;
    }
    return Boolean(caps.piano&33554431);
  }
  function labelFor(id){const label=mappingLabels.get(id);return label?label+" ("+mappingNames[id]+")":mappingNames[id];}
  function decodeLabel(raw){
    if(typeof raw!=="string"||!/^[A-Za-z0-9_-]{1,86}$/.test(raw))return null;
    // Decode canonical base64url without relying on browser atob or permissive UTF-8.
    const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let bits=0,value=0,bytes=[];
    for(const c of raw){value=(value<<6)|alphabet.indexOf(c);bits+=6;if(bits>=8){bits-=8;bytes.push((value>>bits)&255);}}
    if(bits===6||(bits&&((value&((1<<bits)-1))!==0))||bytes.length<1||bytes.length>64)return null;
    try{
      const label=decodeURIComponent(bytes.map(b=>"%"+b.toString(16).padStart(2,"0")).join(""));
      if(/[\p{Cc}\p{Cf}]/u.test(label)||!/[^\p{White_Space}]/u.test(label))return null;
      return label;
    }catch{return null;}
  }
  function groupLabelAvailable(id,manifest){
    if(!Number.isSafeInteger(id))return false;
    if(id>=0&&id<=2)return manifest.touch;
    if(id>=9&&id<=16)return Boolean(manifest.drums&(1<<(id-9)));
    if(id>=17&&id<=42)return Boolean(manifest.piano&(1<<(id-17)));
    if(id>=43&&id<=48)return Boolean(manifest.pedals&(1<<(id-43)));
    return false;
  }
  function acceptLabels(data){
    const s=mappingStage,p=parseMapping(data,true);
    if(!s||s.phase!=="labels"||!p||p.kind!=="mappingLabels"||p.version!==8||p.sequence!==sequence||p.page!==s.next||
      ![p.sequence,p.page,p.pages,p.total].every(Number.isSafeInteger)||p.total<0||p.total>49||
      p.pages!==Math.max(1,p.total)||p.page<0||p.page>=p.pages||
      p.rows.length!==(p.total===0?0:1)||(s.next!==0&&(p.total!==s.labelTotal||p.pages!==s.labelPages)))return false;
    if(s.next===0){s.labelTotal=p.total;s.labelPages=p.pages;}
    for(const r of p.rows){
      if(!Array.isArray(r)||r.length!==2||!Number.isSafeInteger(r[0])||r[0]<=s.lastLabel||
        !(groupNeutralHandshake&&!s.detail?groupLabelAvailable(r[0],s.manifest):s.rows.some(row=>row[0]===r[0])))return false;
      const label=decodeLabel(r[1]);if(label===null)return false;
      s.labels.set(r[0],label);s.lastLabel=r[0];
    }
    s.next++;clearDeadline();pending=false;pendingKind=null;
    if(s.next===s.labelPages)ready(s.manifest,s.detail?s.rows:null,s.labels);else nextMapping();
    return true;
  }
  function renderMapping(){
    get("mappingSection").hidden=!caps;
    get("mappingStatus").textContent=!caps?"":mappingRows?"Shared by the Mac. MIDI output is not confirmed by this display.":groupNeutralHandshake&&mappingLabels.size?"Custom control labels shared. MIDI addresses remain hidden.":"Mapping details hidden by the Mac.";
    get("mappingDetails").textContent=mappingRows?mappingRows.map(r=>labelFor(r[0])+" · "+targetText(r)).join("\n"):groupNeutralHandshake?[...mappingLabels.keys()].map(labelFor).join("\n"):"";
    for(let i=0;i<8;i++){
      const r=targets(9+i),alias=localAlias("d"+i),original=labelFor(9+i);
      const button=get("drum"+i);
      button.textContent=(alias||original)+(r.length===1?" · "+targetText(r[0]):r.length>1?" · "+r.length+" targets":"");
      button.setAttribute("aria-label",alias?alias+" · "+original:button.textContent);
    }
  }
  function clearMapping(){
    if(mappingTimer!==null)clearTimeout(mappingTimer);mappingTimer=null;
    if(mappingBudget!==null)clearTimeout(mappingBudget);mappingBudget=null;
    mappingStage=null;mappingRows=null;mappingLabels=new Map();webcamMenuKey="";
    for(let lane=0;lane<4;lane++)get("wmLink"+lane).checked=false;
  }
  function ready(manifest,rows,labels=new Map()){
    clearMapping();
    if(groupNeutralHandshake){
      const queue=[];
      if(manifest.touch)queue.push(["release"]);
      if(manifest.drums)queue.push(["drumPads",{mask:0}]);
      if(manifest.piano)queue.push(["pianoKeys",{mask:0}]);
      if(manifest.pedals)queue.push(["pedalboard",{mask:0,levels:[0,0,0,0,0,0]}]);
      if(queue.length<1||queue.length>4||manifest.tilt||manifest.acceleration||manifest.rotation||manifest.airDrums){close("Unsupported group surface.");return;}
      groupReady={manifest,rows,labels,queue};
      status.textContent="Arming neutral group controls…";
      send(...queue.shift());
      return;
    }
    finishReady(manifest,rows,labels);
  }
  function finishReady(manifest,rows,labels){
    mappingRows=rows;mappingLabels=labels;caps=manifest;currentView="play";
    if(!octaveAvailable(0)&&octaveAvailable(1))pianoOctave=1;
    applyLayout();syncControls();renderMapping();status.textContent="Connected. Only mapped controls are available.";
    timer=setInterval(tick,25);tick();
  }
  function nextMapping(){
    const stage=mappingStage,connection=ws;
    if(!stage||!connection)return;
    mappingTimer=setTimeout(()=>{
      mappingTimer=null;
      if(ws!==connection||mappingStage!==stage||pending)return;
      send(stage.phase==="labels"?"mappingLabels":"mapping",{page:stage.next});
    },50); // Wait after the preceding ACK, not merely after its send.
  }
  function acceptMapping(data){
    const s=mappingStage,p=parseMapping(data);
    if(!s||!p||p.kind!=="mapping"||p.version!==8||p.sequence!==sequence||p.page!==s.next||
      ![p.sequence,p.page,p.pages,p.total].every(Number.isSafeInteger)||p.total<0||p.total>64||
      p.pages!==Math.max(1,Math.ceil(p.total/8))||p.page<0||p.page>=p.pages||typeof p.detail!=="boolean"||
      !Array.isArray(p.rows)||p.rows.length!==Math.min(8,p.total-p.page*8)||
      (!p.detail&&(p.total!==0||p.pages!==1))||
      (s.next!==0&&(p.total!==s.total||p.pages!==s.pages||p.detail!==s.detail)))return false;
    if(s.next===0){s.total=p.total;s.pages=p.pages;s.detail=p.detail;}
    for(const r of p.rows){
      if(!rowValid(r)||(s.rows.length&&!ordered(s.rows.at(-1),r)))return false;
      s.multiplicity+=r[4];if(s.multiplicity>64)return false;s.rows.push(r);
    }
    s.next++;
    clearDeadline();pending=false;pendingKind=null;
    if(s.next===s.pages){
      if(groupNeutralHandshake&&s.detail)return false; // group ports cannot be represented by legacy channel-only rows
      if(s.detail&&(!s.rows.length||!coverage(s.rows,s.manifest)))return false;
      if((s.detail||groupNeutralHandshake)&&mappingLabelsV8){s.phase="labels";s.next=0;s.labels=new Map();s.lastLabel=-1;nextMapping();}
      else ready(s.manifest,s.detail?s.rows:null);
    }else nextMapping();
    return true;
  }
  const workloadMode=get("workloadMode"),workloadStatus=get("workloadStatus");
  const workloadBits={touch:1,tilt:2,acceleration:4,rotation:8,drums:16,piano:32,pedals:64};
  function drumBusy(){return drumDesired!==0||drumSent!==0||drumQueue.length!==0||drumEmergency||pendingKind==="drumPads";}
  function workloadMask(){
    let mask=0;
    if(touchBusy())mask|=1;
    if(mode!=="idle")mask|=2;
    for(const s of streams)if(s.mode!=="idle")mask|=workloadBits[s.kind];
    if(drumEnabled||drumBusy())mask|=16;
    if(pianoEnabled||pianoBusy())mask|=32;
    if(pedalEnabled||pedalBusy())mask|=64;
    return mask;
  }
  function popcount(mask){let n=0;while(mask){mask&=mask-1;n++;}return n;}
  function conservativeCombination(mask){
    const discrete=popcount(mask&113),sensors=popcount(mask&14);
    return discrete===0?sensors<=3:discrete===1&&sensors<=2;
  }
  function workloadAllows(group){
    const requested=workloadMask()|workloadBits[group];
    return !releasingAll&&modeAllows(group)&&(!groupNeutralHandshake||popcount(requested)<=2)&&
      (experimentalWorkload||conservativeCombination(requested));
  }
  function requestWorkload(group){
    if(workloadAllows(group)){workloadRefusal="";return true;}
    workloadRefusal="Combination unavailable. Disable and release another control before trying again.";
    syncWorkload();return false;
  }
  function syncWorkload(){
    const mask=workloadMask();
    get("workloadSection").hidden=!caps;
    workloadMode.disabled=currentView!=="setup"||!admitted||!caps||mask!==0||pending||releasingAll;
    workloadMode.textContent=experimentalWorkload?"Use conservative combinations":"Enable experimental combinations";
    workloadMode.setAttribute("aria-pressed",String(experimentalWorkload));
    const description=experimentalWorkload?"Experimental combinations. Performance may be interrupted.":"Conservative combinations. No physical latency guarantee.";
    const summary=(workloadRefusal?workloadRefusal+" ":"")+description+" Enabled, requested or releasing streams: "+popcount(mask)+".";
    if(workloadStatus.textContent!==summary)workloadStatus.textContent=summary;
    textIfChanged("playWorkloadStatus",caps?summary:"");
  }
  const manifestFields=["kind","version","touch","tilt","acceleration","rotation","airDrums","drums","piano","pedals"];
  const has=(group,index)=>Boolean(caps&&(caps[group]&(1<<index)));
  const octaveAvailable=value=>Boolean(caps&&(caps.piano&(8191<<(12*value))));
  // Flat manifest only. Parse decoded key tokens before JSON.parse collapses
  // duplicates; reject nested objects/arrays and trailing content.
  function uniqueManifestKeys(data){
    const start=/[ \t\r\n]*\{[ \t\r\n]*/y,end=/[ \t\r\n]*\}[ \t\r\n]*$/y,comma=/[ \t\r\n]*,[ \t\r\n]*/y;
    const member=/[ \t\r\n]*("(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")[ \t\r\n]*:[ \t\r\n]*("(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|true|false|null)[ \t\r\n]*/y;
    let at=0;
    function take(re){re.lastIndex=at;const m=re.exec(data);if(m)at=re.lastIndex;return m;}
    if(!take(start))return false;
    const keys=new Set();
    if(take(end))return at===data.length;
    let m;
    while((m=take(member))){
      const key=JSON.parse(m[1]);
      if(keys.has(key))return false;
      if(["version","drums","piano","pedals"].includes(key)&&!/^(0|[1-9][0-9]*)$/.test(m[2]))return false;
      keys.add(key);
      if(take(end))return at===data.length;
      if(!take(comma))return false;
    }
    return false;
  }
  function parseCapabilities(data){
    if(typeof data!=="string"||data.length>256)return null;
    try{
      if(!uniqueManifestKeys(data))return null;
      const value=JSON.parse(data);
      if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==manifestFields.length||
         !manifestFields.every(k=>Object.prototype.hasOwnProperty.call(value,k))||
         value.kind!=="capabilities"||value.version!==7)return null;
      if(!["touch","tilt","acceleration","rotation","airDrums"].every(k=>typeof value[k]==="boolean"))return null;
      if(![["drums",255],["piano",67108863],["pedals",63]].every(([k,max])=>Number.isInteger(value[k])&&value[k]>=0&&value[k]<=max))return null;
      if(value.airDrums&&!value.acceleration)return null;
      return Object.freeze(value);
    }catch{return null;}
  }
  function syncSections(){
    // The custom panel owns the existing DOM nodes, not duplicated MIDI
    // controls. Suppress an original panel only when every mapped control
    // has moved; restoring any one control immediately restores its panel.
    const originalDrums=playMode==="stick"&&Boolean(caps?.drums)||indices(8).some(i=>has("drums",i)&&!customActive.includes("d"+i));
    const originalPedals=indices(6).some(i=>has("pedals",i)&&synthVisible(i)&&!customActive.includes("p"+i));
    for(const [id,visible] of [["touchSection",caps?.touch&&modeAllows("touch")],["drumSection",originalDrums&&modeAllows("drums")],["pianoSection",caps?.piano&&modeAllows("piano")],["pedalSection",originalPedals&&modeAllows("pedals")],["tiltSection",caps?.tilt&&modeAllows("tilt")],["inertialSection",(caps?.acceleration&&modeAllows("acceleration"))||(caps?.rotation&&modeAllows("rotation"))],["accelSection",caps?.acceleration&&modeAllows("acceleration")],["rotationSection",caps?.rotation&&modeAllows("rotation")],["airDrumNotice",caps?.airDrums&&modeAllows("acceleration")]])get(id).hidden=!visible;
  }
  const drumButtons=Array.from({length:8},(_,i)=>get("drum"+i));
  const drumEnable=get("drumEnable"),drumRelease=get("drumRelease"),drumStatus=get("drumStatus");
  const drumFrameMS=25,drumMaxAgeMS=150;
  let drumEnabled=false,drumOwners=new Map(),drumQueue=[],drumDesired=0,drumSent=0,lastDrumSend=-Infinity,drumEmergency=false;
  let stickState="idle",stickEpoch=0,stickPad=0,stickKey="",stickAt=0,stickReady=false,stickPulseAt=null,stickLast=-Infinity;
  // The full Mac bundle shares the same stroke detector as the local Air Drums
  // page. Minimal/older pairing hosts retain their self-contained quiet detector.
  const sharedStickGesture=document.body?.dataset?.airDrums==="true";
  const stickSettingsKey="tihulu.remote.air-stick.v1";
  let stickGesture=null,stickThreshold=8,stickResponse=sharedStickGesture?"rebound":"quiet";
  try{
    const raw=window.localStorage?.getItem(stickSettingsKey);
    if(typeof raw==="string"&&raw.length<128){
      const saved=JSON.parse(raw);
      if(saved&&saved.version===1&&[6,8,11].includes(saved.threshold)&&["rebound","quiet"].includes(saved.response)){
        stickThreshold=saved.threshold;if(sharedStickGesture)stickResponse=saved.response;
      }
    }
  }catch{}
  function syncStickSettings(){
    get("airStickSensitivity").value=String(stickThreshold);
    get("airStickResponse").value=stickResponse;
    const idle=currentView==="play"&&playMode==="stick"&&admitted&&stickState==="idle"&&!releasingAll&&!drumBusy();
    get("airStickSensitivity").disabled=!idle;
    get("airStickResponse").disabled=!idle||!sharedStickGesture;
  }
  function configureStick(){
    if(currentView==="play"&&playMode==="stick"&&admitted&&stickState==="idle"&&!releasingAll&&!drumBusy()){
      const threshold=Number(get("airStickSensitivity").value),response=get("airStickResponse").value;
      if([6,8,11].includes(threshold)&&["rebound","quiet"].includes(response)&& (sharedStickGesture||response==="quiet")){
        stickThreshold=threshold;stickResponse=response;
        try{window.localStorage?.setItem(stickSettingsKey,JSON.stringify({version:1,threshold,response}));}catch{}
      }
    }
    syncStickSettings();
  }
  const kitKey="tihulu.remote.drum-kit.v1";
  const kitNames=["Kick","Snare","Closed hi-hat","Open hi-hat","Low tom","High tom","Crash","Ride"];
  const kitDefault=()=>[[50,78],[25,53],[16,24],[84,50],[63,43],[39,35],[38,15],[77,15]].map(([x,y])=>({x,y,size:18,visible:true}));
  function within(value, min, max) {
    return Number.isInteger(value) && value >= min && value <= max;
  }
  function loadKit() {
    try {
      const raw = window.localStorage?.getItem(kitKey);
      if (typeof raw === "string" && raw.length < 1024) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved) && saved.length === 8 && saved.every(part =>
          part && Object.keys(part).every(key => ["x","y","size","visible"].includes(key)) &&
          typeof part.visible === "boolean" && within(part.x,12,88) && within(part.y,15,85) &&
          (part.size === undefined || within(part.size,12,24)))) {
          return saved.map(part => ({...part, size: part.size ?? 18}));
        }
      }
    } catch {}
    return kitDefault();
  }
  // Geometry-only transfer: never a route or authorization.
  const macKitKey="tihulu.remote.mac-kit.v1";
  function readMacKit(raw){
    if(typeof raw!=="string"||raw.length>2048)return null;
    try{
      const data=JSON.parse(raw);
      if(!data||Object.keys(data).sort().join(",")!=="parts,version"||data.version!==1||
         !Array.isArray(data.parts)||data.parts.length!==8)return null;
      const parts=data.parts;
      if(!parts.every((part,i)=>part&&Object.keys(part).sort().join(",")==="radius,slot,visible,x,y"&&
          part.slot===i&&typeof part.visible==="boolean"&&
          [part.x,part.y,part.radius].every(Number.isFinite)&&part.radius>=8&&part.radius<=18&&
          part.x>=part.radius&&part.x<=100-part.radius&&
          part.y>=part.radius&&part.y<=100-part.radius)||!parts.some(part=>part.visible))return null;
      return {version:1,parts:parts.map(({slot,x,y,radius,visible})=>({slot,x,y,radius,visible}))};
    }catch{return null;}
  }
  function loadMacKit(){
    try{return readMacKit(window.localStorage?.getItem(macKitKey));}catch{return null;}
  }
  let macKit=loadMacKit();
  let kit=loadKit(),kitEditing=false,kitPart=0,kitOptionsKey="",kitDrag=null;
  function shownPart(i){return macKit?macKit.parts[i]:kit[i];}
  function stickSlots(){
    return Array.from({length:8},(_,i)=>i).filter(i=>has("drums",i)&&(!macKit||macKit.parts[i].visible));
  }
  function syncMacKitControls(){
    get("kitCode").disabled=Boolean(ws);
    get("kitImport").disabled=Boolean(ws);
    get("kitForget").disabled=Boolean(ws)||!macKit;
    get("kitMacInfo").hidden=!macKit;
    get("kitMacUseLocal").hidden=!macKit;
    get("kitMacUseLocal").disabled=!kitIdle();
    if(macKit)textIfChanged("kitMacInfo",stickSlots().length?
      "Mac kit · visible assigned pads only. Choose a pad to strike; layout is not spatial tracking.":
      "No visible Mac kit parts are mapped to this device. Use the browser kit or change the Mac assignments.");
  }
  function importMacKit(){
    if(ws||admitted||currentView!=="connection")return;
    const candidate=readMacKit(get("kitCode").value);
    if(!candidate){get("kitImportStatus").textContent="Invalid kit code. The current layout is unchanged.";return;}
    macKit=candidate;kitEditing=false;kitDrag=null;get("kitCode").value="";
    try{
      window.localStorage.setItem(macKitKey,JSON.stringify(candidate));
      get("kitImportStatus").textContent="Mac kit imported. Pair to see your assigned parts.";
    }catch{get("kitImportStatus").textContent="Mac kit imported for this session; browser storage is unavailable.";}
    syncControls();
  }
  function forgetMacKit(){
    if(!macKit||(ws&&!kitIdle()))return;
    macKit=null;kitEditing=false;kitDrag=null;
    try{
      window.localStorage.removeItem(macKitKey);
      get("kitImportStatus").textContent="Using your separate browser layout.";
    }catch{get("kitImportStatus").textContent="Using browser layout for this session; stored Mac kit could not be removed.";}
    syncControls();
  }
  const kitNodes=kitNames.map((name,i)=>{
    const b=document.createElement("button");b.type="button";b.textContent=name;b.setAttribute("data-cymbal",String([2,3,6,7].includes(i)));
    get("kitBoard").appendChild(b);
    b.addEventListener("click",()=>{
      if(!has("drums",i)||!shownPart(i).visible)return;
      if(!macKit&&kitEditing&&kitIdle()){kitPart=i;syncStick();}
      else chooseStrikePad(i);
    });
    function boardPoint(event){
      const rect=get("kitBoard").getBoundingClientRect();
      if(![rect.left,rect.top,rect.width,rect.height,event.clientX,event.clientY].every(Number.isFinite)||
         rect.width<=0||rect.height<=0)return null;
      return {x:100*(event.clientX-rect.left)/rect.width,y:100*(event.clientY-rect.top)/rect.height};
    }
    b.addEventListener("pointerdown",e=>{
      if(kitDrag||!kitEditing||!kitIdle()||!has("drums",i)||!kit[i].visible||e.button!==0)return;
      const point=boardPoint(e);
      if(!point)return;
      e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{return;}
      kitPart=i;
      kitDrag={id:e.pointerId,i,offsetX:kit[i].x-point.x,offsetY:kit[i].y-point.y};
      syncStick();
    });
    function movePart(e){
      if(kitDrag?.id!==e.pointerId||kitDrag.i!==i||!kitEditing||!kitIdle()||kitPart!==i||!kit[i].visible)return;
      const point=boardPoint(e);
      if(!point)return;
      const x=Math.round(Math.max(12,Math.min(88,point.x+kitDrag.offsetX)));
      const y=Math.round(Math.max(15,Math.min(85,point.y+kitDrag.offsetY)));
      if(x===kit[i].x&&y===kit[i].y)return;
      kit[i].x=x;kit[i].y=y;syncStick();
    }
    function endDrag(e){
      if(kitDrag?.id===e.pointerId&&kitDrag.i===i)kitDrag=null;
    }
    b.addEventListener("pointermove",movePart);
    b.addEventListener("pointerup",e=>{movePart(e);endDrag(e);});
    for(const event of ["pointercancel","lostpointercapture"])b.addEventListener(event,endDrag);
    return b;
  });
  function kitIdle(){return currentView==="play"&&playMode==="stick"&&admitted&&stickState==="idle"&&!releasingAll&&!drumBusy();}
  function canChooseStrikePad(){
    return currentView==="play"&&playMode==="stick"&&admitted&&!releasingAll&&
      stickState!=="requesting"&&stickPulseAt===null&&!drumBusy();
  }
  function chooseStrikePad(index){
    if(canChooseStrikePad()&&within(index,0,7)&&stickSlots().includes(index)&&index!==stickPad){
      stickPad=index;
      if(stickState!=="idle"){
        stickReady=false;stickGesture?.reset();
        if(stickGesture){stickState="waiting";stickAt=performance.now();}
        get("airStickStatus").textContent="New pad selected. Hold still before the next strike.";
      }
    }
    get("airStickPad").value=stickSlots().includes(stickPad)?String(stickPad):"";
    syncKit();
  }
  function syncKit(){
    const key=String(caps?.drums??0),idle=kitIdle();
    if(key!==kitOptionsKey){
      const assigned=kitNames.map((_,i)=>i).filter(i=>has("drums",i));
      get("kitPart").replaceChildren(...assigned.map(i=>{const o=document.createElement("option");o.value=String(i);o.textContent=kitNames[i]+" · "+labelFor(9+i);return o;}));
      kitPart=assigned[0]??0;kitOptionsKey=key;
    }
    if(!idle||macKit){kitEditing=false;kitDrag=null;}
    get("kitEdit").disabled=!idle||Boolean(macKit);get("kitEdit").setAttribute("aria-pressed",String(kitEditing));
    get("kitEditor").hidden=!kitEditing;get("kitPart").value=String(kitPart);
    for(const id of ["kitPart","kitX","kitY","kitSize","kitAdd","kitRemove","kitSave","kitReset"])get(id).disabled=!kitEditing||!idle;
    get("kitAdd").disabled||=kit[kitPart].visible;get("kitRemove").disabled||=!kit[kitPart].visible;
    get("kitX").value=String(kit[kitPart].x);get("kitY").value=String(kit[kitPart].y);
    get("kitSize").value=String(kit[kitPart].size);
    get("kitBoard").setAttribute("data-mac-layout",String(Boolean(macKit)));
    syncMacKitControls();
    kitNodes.forEach((b,i)=>{
      const part=shownPart(i);
      b.hidden=!has("drums",i)||!part.visible;b.disabled=!canChooseStrikePad();
      b.style.left=part.x+"%";b.style.top=part.y+"%";
      b.style.width=macKit?(part.radius*2)+"%":"clamp(44px, "+part.size+"%, "+Math.round(100*part.size/18)+"px)";
      b.setAttribute("data-selected",String(i===(kitEditing?kitPart:stickPad)));
      b.setAttribute("data-hit",String(Boolean(drumDesired&(1<<i))));
      const name=mappingLabels.get(9+i)||kitNames[i],accessibleName=name+" · "+labelFor(9+i);
      if(b.textContent!==name)b.textContent=name;
      if(b.getAttribute("aria-label")!==accessibleName)b.setAttribute("aria-label",accessibleName);
    });
  }
  function editKit(action){
    if(macKit||!kitIdle()||!kitEditing)return;
    if(action!=="save")kitDrag=null;
    if(action==="reset"){kit=kitDefault();}
    else if(action==="save"){try{window.localStorage.setItem(kitKey,JSON.stringify(kit));get("kitStatus").textContent="Layout saved. No assignments stored.";}catch{get("kitStatus").textContent="Storage unavailable.";}}
    else if(has("drums",kitPart)){
      if(action==="add"||action==="remove")kit[kitPart].visible=action==="add";
      else if(action==="size"){
        const size=Number(get("kitSize").value);
        if(within(size,12,24))kit[kitPart].size=size;
      }else if(action==="x"||action==="y"){
        const n=Number(get(action==="x"?"kitX":"kitY").value),lo=action==="x"?12:15,hi=action==="x"?88:85;
        if(Number.isInteger(n)&&n>=lo&&n<=hi)kit[kitPart][action]=n;
      }
    }
    syncStick();
  }
  function syncStick(){
    const select=get("airStickPad"),slots=stickSlots(),key=String(caps?.drums??0)+(macKit?":mac:"+slots.join(","):"");
    if(key!==stickKey){
      select.replaceChildren(...slots.map(i=>{
        const o=document.createElement("option");o.value=String(i);o.textContent=labelFor(9+i);return o;
      }));
      stickPad=slots[0]??0;select.value=slots.length?String(stickPad):"";stickKey=key;
    }
    get("airStickSection").hidden=playMode!=="stick";
    select.disabled=!canChooseStrikePad()||!slots.length;
    get("airStickStart").disabled=playMode!=="stick"||!admitted||!slots.length||releasingAll||stickState!=="idle"||drumBusy();
    get("airStickStop").disabled=stickState==="idle";syncKit();syncStickSettings();
  }
  function resetStick(message="Off."){
    stickEpoch++;stickState="idle";stickReady=false;stickPulseAt=null;stickLast=-Infinity;
    stickGesture?.reset();stickGesture=null;
    textIfChanged("stickLastHit","");
    get("airStickStatus").textContent=message;syncInertialListener();
  }
  async function startStick(){
    if(playMode!=="stick"||currentView!=="play"||!admitted||releasingAll||stickState!=="idle"||drumBusy()||!stickSlots().includes(stickPad))return;
    if(!window.isSecureContext||typeof window.DeviceMotionEvent==="undefined"){get("airStickStatus").textContent="DeviceMotion unavailable.";return;}
    if(!requestWorkload("drums"))return;
    kitEditing=false;kitDrag=null;const epoch=++stickEpoch;stickState="requesting";drumEnabled=true;syncControls();
    get("airStickStatus").textContent="Waiting for motion permission…";
    try{
      const api=window.DeviceMotionEvent;
      if(typeof api.requestPermission==="function"&&await api.requestPermission()!=="granted"){
        if(epoch===stickEpoch){resetStick("Motion permission denied.");drumEnabled=false;syncControls();}return;
      }
    }catch{if(epoch===stickEpoch){resetStick("Motion permission unavailable.");drumEnabled=false;syncControls();}return;}
    if(epoch!==stickEpoch||!admitted||stickState!=="requesting"||playMode!=="stick")return;
    if(sharedStickGesture){
      get("airStickStatus").textContent="Preparing air stick controls…";
      try{
        const {AirDrumGesture}=await import("/gesture/drums.mjs");
        if(epoch!==stickEpoch||!admitted||stickState!=="requesting"||playMode!=="stick")return;
        stickGesture=new AirDrumGesture(stickThreshold,{response:stickResponse});
      }catch{
        if(epoch===stickEpoch){resetStick("Air stick controls could not load. Try enabling the air stick again.");drumEnabled=false;syncControls();}
        return;
      }
    }
    stickState="waiting";stickAt=performance.now();stickReady=false;syncInertialListener();syncControls();
    get("airStickStatus").textContent="Hold still to arm.";
  }
  function stickMotion(e){
    if(stickState!=="waiting"&&stickState!=="active")return;
    const v=e.acceleration,axes=v?[v.x,v.y,v.z]:[];
    if(axes.length!==3||!axes.every(x=>Number.isFinite(x)&&Math.abs(x)<=100)){
      if(stickState==="active")close("Air stick sensor invalid. Reconnect explicitly.");return;
    }
    const now=performance.now(),magnitude=Math.hypot(...axes);
    stickAt=now;
    const coolingDown=now-stickLast<150||drumBusy();
    if(stickGesture){
      const stroke=stickGesture.sample(v,now);
      stickReady=stroke.state==="ready";
      if(stickReady)stickState="active";
      if(stroke.state!=="hit"){
        const message=stickReady
          ? coolingDown?"Gesture ready · waiting for the previous strike to clear.":"Motion armed · make a small controlled strike."
          : stickResponse==="rebound"&&stroke.phase!=="arming"?"Let the phone rebound, then strike again.":"Hold still briefly to arm.";
        textIfChanged("airStickStatus",message);return;
      }
      stickState="active";
    }else{
      if(magnitude<=3){
        stickReady=true;stickState="active";
        textIfChanged("airStickStatus",coolingDown?"Hold still while the previous strike clears.":"Motion armed · make a small controlled strike.");
        return;
      }
      if(stickState!=="active"||!stickReady||magnitude<stickThreshold)return;
    }
    stickReady=false;
    // A heartbeat owns no notes. The scheduler can send this onset after its ACK,
    // only within the original pulse window. A drum release always takes priority.
    if(coolingDown||(pending&&pendingKind!=="heartbeat")||releasingAll){
      textIfChanged("airStickStatus",stickGesture?"Strike skipped · the previous strike is still clearing.":"Strike skipped. Hold still before the next strike.");
      return;
    }
    textIfChanged("airStickStatus",stickGesture&&stickResponse==="rebound"?"Let the phone rebound, then strike again.":"Hold still before the next strike.");
    stickLast=now;stickPulseAt=now;drumDown("air-stick",stickPad);
  }
  function stopStick(){if(playMode!=="stick"||stickState==="idle")return;resetStick();drumEnabled=false;releaseDrums();}
  function syncDrums(){
    const stick=playMode==="stick";
    textIfChanged("drum-title",stick?"Air stick · Drum kit":"Drum Pads");
    drumStatus.hidden=stick;get("drumPadGuide").hidden=stick;
    drumEnable.disabled=!admitted||!caps?.drums||!modeAllows("drums");drumEnable.textContent=drumEnabled?"Disable drum pads":"Enable drum pads";
    drumRelease.disabled=!admitted||(!drumDesired&&!drumSent&&!drumQueue.length);
    drumButtons.forEach((b,i)=>{b.hidden=playMode==="stick"||!has("drums",i);b.disabled=playMode==="stick"||!admitted||!drumEnabled||!has("drums",i)||drumEmergency;b.setAttribute("aria-pressed",String(Boolean(drumDesired&(1<<i))));});
    drumEnable.hidden=playMode==="stick";syncStick();
  }
  function resetDrums(){resetStick();drumEnabled=false;drumOwners.clear();drumQueue=[];drumDesired=0;drumSent=0;lastDrumSend=-Infinity;drumEmergency=false;drumStatus.textContent="Off.";syncDrums();}
  function drumChanged(newHit){
    let mask=0;for(const hit of drumOwners.values())mask|=1<<hit.index;
    if(mask===drumDesired)return;
    drumDesired=mask;
    if(drumQueue.length>=8){close("Drum input backlog. Reconnect explicitly.");return;}
    const edge={mask,at:performance.now()};
    if(newHit)newHit.onset=edge;
    drumQueue.push(edge);syncDrums();tick();
  }
  function releaseDrums(){
    if(stickState!=="idle"){resetStick();drumEnabled=false;}
    drumOwners.clear();drumDesired=0;drumQueue=[];
    drumEmergency=drumSent!==0;syncControls();tick();
  }
  function drumDown(owner,index){
    if(!admitted||!drumEnabled||!has("drums",index)||drumEmergency||drumOwners.has(owner)||(playMode==="stick")!==(owner==="air-stick"))return;
    if(drumOwners.size>=16){close("Too many drum contacts. Reconnect explicitly.");return;}
    let hit;
    for(const held of drumOwners.values())if(held.index===index){hit=held;break;}
    if(!hit)hit={index,onset:null,completed:false};
    drumOwners.set(owner,hit);drumChanged(hit);
  }
  function drumUp(owner,cancelled=false,index){
    const hit=drumOwners.get(owner);
    if(!hit||(index!==undefined&&hit.index!==index))return;
    drumOwners.delete(owner);
    if(!cancelled)hit.completed=true;
    for(const held of drumOwners.values())if(held===hit)return;
    const start=cancelled&&!hit.completed?drumQueue.indexOf(hit.onset):-1;
    if(start<0){drumChanged();return;}
    // The Mac has not seen this hit. Remove only this pad from its queued
    // lifetime, retaining earlier taps and every other pad's transitions.
    const bit=1<<hit.index;
    drumDesired&=~bit;
    let previous=start===0?drumSent:drumQueue[start-1].mask;
    for(let i=start;i<drumQueue.length;){
      const edge=drumQueue[i];
      edge.mask&=~bit;
      if(edge.mask===previous)drumQueue.splice(i,1);
      else{previous=edge.mask;i++;}
    }
    syncDrums();tick();
  }
  function sendDrum(mask){send("drumPads",{mask});}
  function sendQueuedDrums(now){
    const first=drumQueue.shift();
    let mask=first.mask;
    if((mask&~drumSent)===0){
      // When separate releases can no longer meet their deadlines, a single
      // pad mask can release these already-sounded notes. Never skip an attack.
      let previous=mask,combine=0;
      for(let i=0;i<drumQueue.length;i++){
        const edge=drumQueue[i];
        if((edge.mask&~previous)!==0)break;
        previous=edge.mask;
        if(now+(i+1)*drumFrameMS-edge.at>=drumMaxAgeMS)combine=i+1;
      }
      if(combine){mask=drumQueue[combine-1].mask;drumQueue.splice(0,combine);}
    }
    sendDrum(mask);
  }
  const pianoButtons=Array.from({length:13},(_,i)=>get("piano"+i));
  const pianoPedal=get("pianoSustain"),pianoEnable=get("pianoEnable"),pianoRelease=get("pianoRelease"),pianoStatus=get("pianoStatus");
  const octaveDown=get("octaveDown"),octaveUp=get("octaveUp"),octaveLabel=get("octaveLabel"),pianoScale=get("pianoScale"),pianoRoot=get("pianoRoot");
  const pitchNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  function midiNoteName(note){return pitchNames[note%12]+(Math.floor(note/12)-1);}
  const scaleDegrees={all:[0,1,2,3,4,5,6,7,8,9,10,11],major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],pentatonic:[0,2,4,7,9]};
  const pianoBoard=get("pianoBoard"),pianoStrips=get("pianoStrips"),pianoStripHint=get("pianoStripHint");
  let strips=false;
  let pianoEnabled=false,pianoOctave=0,pianoOwners=new Map(),pianoQueue=[],pianoDesired=0,pianoSent=0,lastPianoSend=-Infinity,pianoEmergency=false;
  function pianoBusy(){return phraseRun!==null||pianoDesired!==0||pianoSent!==0||pianoQueue.length!==0||pianoEmergency||pendingKind==="pianoKeys";}
  const chordShapes=[[0,4,7],[2,5,9],[5,9,12],[7,11,14]];
  const phraseModes=["chord","arp","seq"];
  const chordOwners=new Map();
  let phraseMask=0,phraseRun=null,phraseOptionsKey="",synthOpen=false;
  const arpSelected=new Set(),arpContacts=new Set();
  let synthCompact=false,synthHidden=new Set();
  const dialDrags=new Map();
  const synthChoiceButtons=Array.from({length:6},(_,i)=>{const b=document.createElement("button");b.type="button";get("synthChoiceGrid").appendChild(b);b.addEventListener("click",()=>{if(!synthOpen||!admitted||releasingAll||pedalEnabled||pedalBusy()||!has("pedals",i))return;if(synthHidden.has(i))synthHidden.delete(i);else synthHidden.add(i);syncControls();});return b;});
  const synthVisible=i=>!synthOpen||!synthHidden.has(i);
  function choosePianoTool(id){if(currentView!=="play"||!admitted||releasingAll||!modeAvailable(id))return;get("playMode").value=id;choosePlayMode();}
  function toggleSynth(){if(currentView!=="play"||!admitted||releasingAll||!["piano","arp","chord","seq"].includes(playMode)||!caps?.pedals)return;dialDrags.clear();if(synthOpen){synthOpen=false;pedalEnabled=false;releasePedals();}else{synthOpen=true;syncControls();}}
  const specialPiano=()=>phraseModes.includes(playMode);
  const chordAvailable=i=>chordShapes[i]?.every(k=>has("piano",k));
  const chordMask=i=>chordShapes[i].reduce((m,k)=>m|(1<<k),0);
  const chordLabel=i=>chordShapes[i].map(k=>labelFor(17+k)).join(" + ");
  function syncPhrase(){
    const special=specialPiano(),playing=phraseRun!==null,key=String(caps?.piano??0);
    if(key!==phraseOptionsKey){
      const options=[-1,...Array.from({length:25},(_,i)=>i).filter(i=>has("piano",i))];
      for(let i=0;i<8;i++){
        const el=get("phraseStep"+i);
        el.replaceChildren(...options.map(k=>{const o=document.createElement("option");o.value=String(k);o.textContent=k<0?"Rest":labelFor(17+k);return o;}));
        el.value="-1";
      }
      const available=chordShapes.map((_,i)=>i).filter(chordAvailable);
      get("arpChoice").replaceChildren(...available.map(i=>{const o=document.createElement("option");o.value=String(i);o.textContent=chordLabel(i);return o;}));
      get("arpChoice").value=available.length?String(available[0]):"";
      phraseOptionsKey=key;
    }
    get("phraseSection").hidden=!special;
    get("pianoBoard").hidden=(special&&playMode!=="arp")||!Boolean(caps?.piano&33554431);
    get("pianoArp").disabled=!admitted||!modeAvailable("arp")||releasingAll;get("pianoArp").setAttribute("aria-pressed",String(playMode==="arp"));
    get("pianoChord").disabled=!admitted||!modeAvailable("chord")||releasingAll;get("pianoChord").setAttribute("aria-pressed",String(playMode==="chord"));
    get("pianoSynth").hidden=!["piano","arp","chord","seq"].includes(playMode)||!caps?.pedals;get("pianoSynth").disabled=!admitted||releasingAll;
    get("pianoSynth").setAttribute("aria-pressed",String(synthOpen));get("pianoSynth").textContent=synthOpen?"Hide synth controls":"Show synth controls";
    get("synthCompact").hidden=!synthOpen;get("synthCompact").setAttribute("aria-pressed",String(synthCompact));get("synthChoices").hidden=!synthOpen;
    synthChoiceButtons.forEach((b,i)=>{b.hidden=!has("pedals",i);b.disabled=!synthOpen||pedalEnabled||pedalBusy()||releasingAll;b.textContent=labelFor(43+i)+(synthVisible(i)?" · shown":" · hidden");b.setAttribute("aria-pressed",String(synthVisible(i)));});
    get("pianoManualHint").hidden=special;
    get("pianoStrips").hidden=special;
    for(const id of ["octaveDown","octaveUp","octaveLabel","pianoScale","pianoRoot","pianoSustain"])if(special&&playMode!=="arp")get(id).hidden=true;
    else if(id!=="pianoSustain")get(id).hidden=false;
    get("phraseTitle").textContent=playMode==="chord"?"Chord pads":playMode==="arp"?"Arpeggiator":"8-step sequencer";
    get("chordGrid").hidden=playMode!=="chord";
    get("phraseTransport").hidden=playMode==="chord";
    get("arpChoice").hidden=get("arpLabel").hidden=playMode!=="arp";
    get("sequenceSteps").hidden=playMode!=="seq";
    get("arpKeyboardTools").hidden=playMode!=="arp";get("arpClear").disabled=playing;get("arpDirection").disabled=playing;get("arpRate").disabled=playing;get("arpSwing").disabled=playing;
    get("arpSelected").textContent=arpSelected.size?"Selected keys: "+[...arpSelected].sort((a,b)=>a-b).map(k=>labelFor(17+k)).join(", "):"Tap keys to select a custom arpeggio, or use the chord menu.";
    for(let i=0;i<4;i++){
      const b=get("chord"+i);b.textContent=chordLabel(i);b.disabled=playMode!=="chord"||!pianoEnabled||!admitted||releasingAll||!chordAvailable(i);
      b.setAttribute("aria-pressed",String([...chordOwners.values()].includes(i)));
    }
    for(const id of ["phraseTempo","arpChoice",...Array.from({length:8},(_,i)=>"phraseStep"+i)])get(id).disabled=playing;
    const canPrepare=pianoEnabled&&admitted&&!releasingAll&&!pianoBusy()&&(playMode==="arp"||playMode==="seq");
    const ready=canPrepare&&selectedPhraseNotes().some(i=>i>=0);
    get("phraseStart").disabled=!ready;
    if(canPrepare)textIfChanged("phraseStatus",ready?"Ready. Press Start loop.":
      playMode==="seq"?"Choose a note for at least one step.":"Tap a mapped key to select an arpeggio note.");
    else if(!playing&&special&&!pianoEnabled)textIfChanged("phraseStatus","Off.");
    get("phraseStop").disabled=!playing;
  }
  function resetPhrase(message="Off."){phraseRun=null;phraseMask=0;chordOwners.clear();arpContacts.clear();get("phraseStatus").textContent=message;}
  function chordDown(owner,i){
    if(currentView!=="play"||playMode!=="chord"||!admitted||!pianoEnabled||releasingAll||pianoEmergency||!chordAvailable(i)||chordOwners.has(owner))return;
    if(chordOwners.size>=16){close("Too many chord contacts.");return;}
    chordOwners.set(owner,i);pianoChanged();
  }
  function chordUp(owner){if(chordOwners.delete(owner))pianoChanged();}
  function selectedPhraseNotes(){
    const selection=get("arpChoice").value,index=Number(selection);
    return playMode==="arp"?(arpSelected.size?[...arpSelected].sort((a,b)=>a-b):selection!==""&&chordAvailable(index)?[...chordShapes[index]]:[]):
      Array.from({length:8},(_,i)=>Number(get("phraseStep"+i).value));
  }
  function startPhrase(){
    if(currentView!=="play"||!["arp","seq"].includes(playMode)||!pianoEnabled||!admitted||releasingAll||pianoBusy())return;
    const bpm=Number(get("phraseTempo").value);
    if(![60,90,120,150].includes(bpm))return;
    let pattern=selectedPhraseNotes();
    const direction=get("arpDirection").value,rate=get("arpRate").value||"8";
    if(playMode==="arp"){if(!["","up","down","bounce"].includes(direction)||!["4","8","12","16"].includes(rate))return;if(direction==="down")pattern.reverse();if(direction==="bounce"&&pattern.length>2)pattern=pattern.concat(pattern.slice(1,-1).reverse());}
    if(!pattern.length||!pattern.some(i=>i>=0)||!pattern.every(i=>Number.isInteger(i)&&(i===-1||(i<25&&has("piano",i)))))return;
    const swing=playMode==="arp"?Number(get("arpSwing").value||"50"):50;
    if(![50,55,60].includes(swing))return;
    phraseRun={pattern,index:0,on:false,longStep:true,swing,next:performance.now(),period:240000/(bpm*(playMode==="arp"?Number(rate):8))};
    get("phraseStatus").textContent="Playing · local browser clock.";syncControls();tick();
  }
  function advancePhrase(now){
    const run=phraseRun;if(!run||now<run.next)return true;
    if(now-run.next>=150){close("Sequencer delayed. Reconnect explicitly.");return false;}
    if(pending||pianoQueue.length||pianoEmergency)return true;
    if(!pianoEnabled||releasingAll||!admitted||!["arp","seq"].includes(playMode)){releasePiano();return false;}
    // Alternate by elapsed steps, including across an odd-length pattern wrap.
    const halfStep=run.period*(run.longStep?run.swing:100-run.swing)/100;
    const scheduled=run.next+halfStep;
    // Absorb timer jitter without bunching edges after a delayed acknowledgment.
    run.next=scheduled-now>=25?scheduled:now+halfStep;
    if(!run.on){
      const i=run.pattern[run.index];phraseMask=i<0?0:1<<i;
      run.on=true;
    }else{
      phraseMask=0;run.on=false;run.index=(run.index+1)%run.pattern.length;run.longStep=!run.longStep;
    }
    pianoChanged(false);return Boolean(admitted);
  }
  function syncPiano(){
    pianoEnable.disabled=!admitted||!caps?.piano||!modeAllows("piano");pianoEnable.textContent=(pianoEnabled?"Disable ":"Enable ")+({chord:"chord pads",arp:"arpeggiator",seq:"sequencer"}[playMode]||"piano");
    pianoRelease.disabled=!admitted||!pianoBusy();
    octaveDown.disabled=!admitted||!pianoEnabled||pianoOctave===0||!octaveAvailable(0)||pianoBusy();
    octaveUp.disabled=!admitted||!pianoEnabled||pianoOctave===1||!octaveAvailable(1)||pianoBusy();
    octaveLabel.textContent=verifiedScale()?"C"+(3+pianoOctave)+"–C"+(4+pianoOctave):"Keys "+(1+12*pianoOctave)+"–"+(13+12*pianoOctave);
    const scaleAllowed=verifiedScale();pianoScale.disabled=!scaleAllowed;pianoRoot.disabled=!scaleAllowed;
    pianoStrips.disabled=!admitted||!Boolean(caps?.piano&33554431)||pianoBusy()||releasingAll;
    pianoStrips.setAttribute("aria-pressed",String(strips));
    pianoStrips.textContent=strips?"Piano layout":"Note strips";
    pianoStripHint.hidden=!strips;
    pianoBoard.setAttribute("data-strips",String(strips));
    pianoBoard.setAttribute("aria-label",strips?"Assigned note strips":"Piano keyboard");
    const scale=scaleDegrees[pianoScale.value]||scaleDegrees.all;
    const root=Number(pianoRoot.value)||0;
    pianoButtons.forEach((b,i)=>{
      const index=i+12*pianoOctave,note=pitchNames[index%12]+(3+Math.floor(index/12));
      b.disabled=!admitted||!pianoEnabled||!has("piano",index)||pianoEmergency;
      const rows=targets(17+index);
      const singleNote=rows.length===1&&rows[0][1]===0?rows[0][3]:null;
      const actual=singleNote===null?null:midiNoteName(singleNote);
      const assignedLabel=(groupNeutralHandshake||strips)?mappingLabels.get(17+index):null;
      const label=assignedLabel||actual||(!strips&&scaleAllowed?note:"K"+(index+1));
      b.hidden=strips&&!has("piano",index);
      b.style.order=String(i);
      b.textContent=label;b.setAttribute("aria-label",(mappingLabels.has(17+index)?labelFor(17+index)+" · ":"")+label+(rows.length?" · "+rows.map(targetText).join("; "):" · mapping details hidden"));
      b.setAttribute("aria-pressed",String(Boolean(pianoDesired&(1<<index))));
      b.setAttribute("data-arp-selected",String(playMode==="arp"&&arpSelected.has(index)));if(playMode==="arp"&&phraseRun)b.disabled=true;
      b.setAttribute("data-scale",String(scaleAllowed&&pianoScale.value!=="all"&&scale.includes((index-root+12)%12)));
    });
    get("pianoBoard").hidden=!Boolean(caps?.piano&33554431);
    pianoPedal.hidden=!has("piano",25);pianoPedal.disabled=!admitted||!pianoEnabled||!has("piano",25)||pianoEmergency;
    pianoPedal.setAttribute("aria-pressed",String(Boolean(pianoDesired&(1<<25))));syncPhrase();
  }
  function resetPiano(){resetPhrase();arpSelected.clear();synthOpen=false;dialDrags.clear();synthHidden.clear();strips=false;pianoEnabled=false;pianoOctave=0;pianoOwners.clear();pianoQueue=[];pianoDesired=0;pianoSent=0;lastPianoSend=-Infinity;pianoEmergency=false;pianoStatus.textContent="Off.";syncPiano();}
  function pianoChanged(runTick=true){
    let mask=phraseMask;for(const index of pianoOwners.values())mask|=1<<index;
    for(const index of chordOwners.values())mask|=chordMask(index);
    if(mask===pianoDesired)return;
    pianoDesired=mask;
    if(pianoQueue.length>=8){close("Piano input backlog. Reconnect explicitly.");return;}
    pianoQueue.push({mask,at:performance.now()});syncPiano();if(runTick)tick();
  }
  function releasePiano(){
    resetPhrase();pianoOwners.clear();pianoDesired=0;pianoQueue=[];
    pianoEmergency=pianoSent!==0;syncControls();tick();
  }
  function pianoDown(owner,index){
    if(webcamSession||!admitted||!pianoEnabled||!has("piano",index)||pianoEmergency||releasingAll||pianoOwners.has(owner))return;
    if(playMode==="arp"&&index!==25){if(phraseRun||arpContacts.has(owner)||arpContacts.size>=32)return;arpContacts.add(owner);if(arpSelected.has(index))arpSelected.delete(index);else arpSelected.add(index);syncPiano();return;}
    if(specialPiano()&&!(playMode==="arp"&&index===25))return;
    if(pianoOwners.size>=32){close("Too many piano contacts. Reconnect explicitly.");return;}
    pianoOwners.set(owner,index);pianoChanged();
  }
  function pianoUp(owner){arpContacts.delete(owner);if(pianoOwners.delete(owner))pianoChanged();}
  function moveStrip(e,owner){
    if(!strips||!admitted||!pianoEnabled||pianoEmergency||!pianoOwners.has(owner)||pianoOwners.get(owner)===25)return;
    e.preventDefault();
    const r=pianoBoard.getBoundingClientRect();
    if(![r.left,r.top,r.width,r.height,e.clientX,e.clientY].every(Number.isFinite)||r.width<=0||r.height<=0){
      close("Invalid note surface geometry. Reconnect explicitly.");return;
    }
    if(e.clientX<r.left||e.clientX>r.left+r.width||e.clientY<r.top||e.clientY>r.top+r.height){
      pianoUp(owner);return;
    }
    // Compact only the host-authorized notes. DOM order and geometry agree.
    const zones=Array.from({length:13},(_,i)=>i+12*pianoOctave).filter(i=>has("piano",i));
    if(!zones.length){pianoUp(owner);return;}
    const gap=3, width=(r.width-gap*(zones.length-1))/zones.length;
    if(width<=0){close("Note surface too narrow. Reconnect explicitly.");return;}
    const slot=Math.min(zones.length-1,Math.floor((e.clientX-r.left)/(width+gap)));
    const index=zones[slot];
    if(index!==pianoOwners.get(owner)){pianoOwners.set(owner,index);pianoChanged();}
  }
  function sendPiano(mask){send("pianoKeys",{mask});}
  function changeOctave(value){if(!admitted||!pianoEnabled||!octaveAvailable(value)||pianoBusy())return;pianoOctave=value;syncPiano();}
  const pedalEnable=get("pedalEnable"),pedalRelease=get("pedalRelease"),pedalStatus=get("pedalStatus");
  const pedalToggles=Array.from({length:6},(_,i)=>get("pedalToggle"+i));
  const pedalSliders=Array.from({length:3},(_,i)=>get("pedalLevel"+i));
  const pedalOutputs=Array.from({length:3},(_,i)=>get("pedalValue"+i));
  const pedalHoldOwners=new Map();
  const isHoldPedal=i=>details.holds.includes(i);
  let pedalEnabled=false,pedalMask=0,pedalSentMask=0,pedalPositions=[...details.sliderDefaults],pedalQueue=[],pedalDirty=false,lastPedalSend=-Infinity,pedalEmergency=false;
  function pedalBusy(){return pedalMask!==0||pedalSentMask!==0||pedalQueue.length!==0||pedalEmergency||pendingKind==="pedalboard";}
  function syncPedals(){
    get("pedalSection").setAttribute("data-synth",String(synthOpen));get("pedalSection").setAttribute("data-compact",String(synthCompact));
    pedalEnable.disabled=!admitted||!caps?.pedals||!modeAllows("pedals");pedalEnable.textContent=pedalEnabled?"Disable pedalboard":"Enable pedalboard";
    pedalRelease.disabled=!admitted||!pedalBusy();
    pedalToggles.forEach((b,i)=>{
      const active=Boolean(pedalMask&(1<<i));
      get("pedalCell"+i).hidden=!has("pedals",i)||!synthVisible(i);
      b.disabled=!admitted||!pedalEnabled||!has("pedals",i)||pedalEmergency;
      const hold=isHoldPedal(i);
      const alias=localAlias("p"+i);
      textIfChanged("pedalToggle"+i,(alias?alias+" · ":groupNeutralHandshake&&mappingLabels.has(43+i)?mappingLabels.get(43+i)+" · ":"")+(hold?(active?"Held":"Hold to activate"):i<3?(active?"Release":"Activate"):(active?"On":"Off")));
      b.setAttribute("data-hold",String(hold));
      b.setAttribute("aria-pressed",String(active));
    });
    pedalSliders.forEach((b,i)=>{
      b.disabled=!admitted||!pedalEnabled||!has("pedals",i)||pedalEmergency||!(pedalMask&(1<<i));
      b.value=String(pedalPositions[i]);textIfChanged("pedalValue"+i,pedalPositions[i]+"%");
      pedalOutputs[i].setAttribute("data-dial","true");pedalOutputs[i].style.setProperty?.("--dial-angle",(pedalPositions[i]*2.7-135)+"deg");
    });
  }
  function pedalSnapshot(){
    return {mask:pedalMask,levels:Array.from({length:6},(_,i)=>(pedalMask&(1<<i))?(i<3?pedalPositions[i]/100:1):0)};
  }
  function resetPedals(){
    pedalEnabled=false;pedalHoldOwners.clear();pedalMask=0;pedalSentMask=0;pedalPositions=[...details.sliderDefaults];pedalQueue=[];pedalDirty=false;lastPedalSend=-Infinity;pedalEmergency=false;
    pedalStatus.textContent="Off.";syncPedals();
  }
  function pedalAdmitted(i){
    return currentView==="play"&&!releasingAll&&admitted&&pedalEnabled&&!cameraHelper&&modeAllows("pedals")&&has("pedals",i)&&synthVisible(i)&&!pedalEmergency;
  }
  function pedalSet(i,active){
    const next=active?pedalMask|(1<<i):pedalMask&~(1<<i);
    if(next===pedalMask)return;
    if(!active)dialDrags.delete(i);
    pedalMask=next;
    if(pedalQueue.length>=8){close("Pedal input backlog. Reconnect explicitly.");return;}
    pedalQueue.push({snapshot:pedalSnapshot(),at:performance.now()});pedalDirty=false;syncPedals();tick();
  }
  function pedalToggle(i){
    if(!pedalAdmitted(i)||isHoldPedal(i))return;
    pedalSet(i,!(pedalMask&(1<<i)));
  }
  function pedalHoldDown(i,owner){
    if(!pedalAdmitted(i)||!isHoldPedal(i)||pedalHoldOwners.has(owner))return;
    if(pedalHoldOwners.size>=16){close("Too many pedal contacts. Reconnect explicitly.");return;}
    pedalHoldOwners.set(owner,i);pedalSet(i,true);
  }
  function pedalHoldUp(i,owner){
    if(pedalHoldOwners.get(owner)!==i)return;
    pedalHoldOwners.delete(owner);
    if(![...pedalHoldOwners.values()].includes(i))pedalSet(i,false);
  }
  function pedalMove(i){
    if(!pedalAdmitted(i)||!(pedalMask&(1<<i)))return;
    const n=Number(pedalSliders[i].value);
    if(!Number.isFinite(n)||n<0||n>100){close("Invalid pedal level.");return;}
    pedalPositions[i]=Math.round(n);pedalDirty=true;syncPedals();tick();
  }
  function releasePedals(){
    dialDrags.clear();pedalHoldOwners.clear();pedalMask=0;pedalQueue=[];pedalDirty=false;pedalEmergency=pedalSentMask!==0;syncControls();tick();
  }
  function sendPedals(snapshot){send("pedalboard",snapshot);}
  function inertialState(kind,prefix,limit,scale){return {kind,start:get(prefix+"Start"),stop:get(prefix+"Stop"),meter:get(prefix+"Meter"),status:get(prefix+"Status"),limit,scale,mode:"idle",epoch:0,sample:null,at:0,sent:-1,last:-Infinity,waiting:0};}
  const streams=[inertialState("acceleration","accel",100,20),inertialState("rotation","rotation",2000,360)];
  const capturing=s=>["waiting","arming","active"].includes(s.mode);
  function syncInertialListener(){
    window.removeEventListener("devicemotion",deviceMotion);
    if(streams.some(capturing)||stickState==="waiting"||stickState==="active")window.addEventListener("devicemotion",deviceMotion);
  }
  function resetInertial(s,message){
    s.epoch++;s.mode="idle";s.sample=null;s.at=0;s.sent=-1;s.last=-Infinity;s.meter.value=0;s.status.textContent=message;
    syncInertialListener();syncControls();
  }
  function deviceMotion(e){
    stickMotion(e);
    if(!admitted)return;
    for(const s of streams){
      if(!capturing(s))continue;
      const v=s.kind==="acceleration"?e.acceleration:e.rotationRate;
      const axes=v?(s.kind==="acceleration"?[v.x,v.y,v.z]:[v.alpha,v.beta,v.gamma]):[];
      if(axes.length!==3||!axes.every(v=>Number.isFinite(v)&&Math.abs(v)<=s.limit)){
        if(s.mode==="active"||s.mode==="arming"){closeForRecovery(s.kind+" unavailable.");return;}
        continue;
      }
      s.sample={x:axes[0],y:axes[1],z:axes[2]};s.at=performance.now();
      s.meter.value=Math.min(1,Math.hypot(...axes)/s.scale);
    }
  }
  async function startInertial(s){
    if(currentView!=="play"||releasingAll||!admitted||!caps?.[s.kind]||s.mode!=="idle"||streams.some(x=>x.mode==="requesting")||mode==="requesting")return;
    if(!window.isSecureContext||typeof window.DeviceMotionEvent==="undefined"){s.status.textContent="DeviceMotion unavailable.";return;}
    if(!requestWorkload(s.kind))return;
    const epoch=++s.epoch;s.mode="requesting";s.status.textContent="Waiting for permission…";syncControls();
    try{
      const api=window.DeviceMotionEvent;
      if(typeof api.requestPermission==="function"&&await api.requestPermission()!=="granted"){
        if(epoch===s.epoch)resetInertial(s,"Motion permission denied.");return;
      }
    }catch{if(epoch===s.epoch)resetInertial(s,"Motion permission unavailable.");return;}
    if(epoch!==s.epoch||!admitted||s.mode!=="requesting")return;
    s.mode="waiting";s.waiting=performance.now();s.status.textContent="Waiting for a valid sensor sample…";syncInertialListener();syncControls();
  }
  function stopInertial(s){
    if(s.mode==="idle"||s.mode==="releasing")return;
    if(s.mode==="requesting"||s.mode==="waiting"){resetInertial(s,"Off.");return;}
    s.epoch++;s.mode="releasing";s.sample=null;s.status.textContent="Releasing…";syncInertialListener();syncControls();tick();
  }
  function syncControls(){
    syncCamera();pad.setAttribute("aria-disabled",String(!admitted||!caps?.touch||!workloadAllows("touch")));syncSections();syncDrums();syncPiano();syncPedals();syncCustom();syncWorkload();syncNavigation();syncPlayMode();syncLatency();syncLayout();
    releaseAll.disabled=!admitted||!caps||releasingAll;
    const asking=releasingAll||mode==="requesting"||streams.some(s=>s.mode==="requesting");
    if(releasingAll){drumEnable.disabled=true;pianoEnable.disabled=true;pedalEnable.disabled=true;}
    motionStart.disabled=!admitted||!caps?.tilt||!modeAllows("tilt")||mode!=="idle"||asking;
    for(const s of streams){s.start.disabled=!admitted||!caps?.[s.kind]||!modeAllows(s.kind)||s.mode!=="idle"||asking;s.stop.disabled=!admitted||s.mode==="idle"||s.mode==="releasing";}
    motionStop.disabled=!admitted||mode==="idle"||mode==="releasing";
  }
  function resetMotion(message){
    permissionEpoch++;window.removeEventListener("deviceorientation",orientation);
    mode="idle";sample=null;neutral=null;sampleAt=0;sentAt=-1;meter.value=0.5;
    motionStatus.textContent=message;syncControls();
  }
  function orientation(e){
    if(mode!=="waiting"&&mode!=="arming"&&mode!=="active")return;
    const {alpha,beta,gamma}=e;
    if(![alpha,beta,gamma].every(Number.isFinite)||alpha<0||alpha>=360||Math.abs(beta)>80||Math.abs(gamma)>80){
      if(mode==="arming"||mode==="active")close("Tilt unavailable or outside safe range. Reconnect and calibrate.");
      return;
    }
    sample={alpha,beta,gamma};sampleAt=performance.now();
    if(neutral){let delta=((beta-neutral.beta+540)%360)-180;meter.value=Math.max(0,Math.min(1,0.5+delta/90));}
  }
  async function startMotion(){
    if(currentView!=="play"||releasingAll||!admitted||!caps?.tilt||mode!=="idle"||streams.some(s=>s.mode==="requesting"))return;
    if(!window.isSecureContext||typeof window.DeviceOrientationEvent==="undefined"){
      motionStatus.textContent="Orientation unavailable in this secure browser.";return;
    }
    if(!requestWorkload("tilt"))return;
    const epoch=++permissionEpoch;mode="requesting";syncControls();motionStatus.textContent="Waiting for permission…";
    try{
      const api=window.DeviceOrientationEvent;
      if(typeof api.requestPermission==="function"&&await api.requestPermission()!=="granted"){
        if(epoch===permissionEpoch)resetMotion("Orientation permission denied.");return;
      }
    }catch{if(epoch===permissionEpoch)resetMotion("Orientation permission unavailable.");return;}
    if(epoch!==permissionEpoch||!admitted||mode!=="requesting")return;
    mode="waiting";waitingSince=performance.now();sample=null;neutral=null;sentAt=-1;
    window.addEventListener("deviceorientation",orientation);motionStatus.textContent="Hold steady; waiting for a valid orientation sample.";
    syncControls();
  }
  function stopMotion(){
    if(mode==="idle"||mode==="releasing")return;
    if(mode==="requesting"||mode==="waiting"){resetMotion("Motion off.");return;}
    permissionEpoch++;window.removeEventListener("deviceorientation",orientation);
    mode="releasing";sample=null;motionStatus.textContent="Releasing tilt…";syncControls();tick();
  }
  function clearDeadline(){if(deadline!==null)clearTimeout(deadline);deadline=null;}
  function close(message){
    cameraReleaseAt=null;stopCamera("Camera off.");
    const old=ws;ws=null;admitted=false;caps=null;groupReady=null;currentView="connection";ackSamples=[];playMode="all";combinedVisible=false;pendingPlayMode=null;releasingAll=false;cancelGlobalTimer();clearMapping();renderMapping();experimentalWorkload=false;workloadRefusal="";pending=false;sequence=0;pointer=null;position=null;touchQueue=[];touchSent=false;
    if(paceTimer!==null)clearTimeout(paceTimer);paceTimer=null;clearDeadline();if(timer!==null)clearInterval(timer);timer=null;pendingKind=null;lastTouchSend=-Infinity;lastTiltSend=-Infinity;resetMotion("Motion off.");for(const s of streams)resetInertial(s,"Off.");resetDrums();resetPiano();resetPedals();syncControls();
    if(old){old.onopen=old.onmessage=old.onclose=old.onerror=null;try{old.close();}catch{}}
    dot.hidden=true;pad.setAttribute("aria-disabled","true");connect.disabled=false;disconnect.disabled=true;status.textContent=message;
  }
  function closeForRecovery(reason){
    close(reason+(admitted?" MIDI release unconfirmed. Check the Mac, then request a new invitation.":" Request a new invitation."));
  }
  function wait(ms){clearDeadline();deadline=setTimeout(()=>closeForRecovery("Connection timed out."),ms);}
  function send(kind, axes){
    if(!ws||!admitted||pending||ws.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>256){closeForRecovery("Connection backlog.");return;}
    const motion=kind==="orientationArm"||kind==="orientation"||kind==="motionRelease";
    const inertial=streams.find(s=>kind===s.kind||kind===s.kind+"Arm"||kind===s.kind+"Release");
    const drum=kind==="drumPads",piano=kind==="pianoKeys",pedals=kind==="pedalboard";
    const frame={version:(kind==="mapping"||kind==="mappingLabels")?8:kind==="capabilities"?7:pedals?6:piano?5:drum?4:inertial?3:motion?2:1,sequence:++sequence,kind};
    if(kind==="mapping"||kind==="mappingLabels"){frame.page=axes.page;}
    else if(pedals){frame.mask=axes.mask;frame.levels=axes.levels;}
    else if(drum||piano){frame.mask=axes.mask;}
    else if(axes){if(motion){frame.alpha=axes.alpha;frame.beta=axes.beta;frame.gamma=axes.gamma;}else{frame.x=axes.x;frame.y=axes.y;if(inertial)frame.z=axes.z;}}
    pending=true;pendingKind=kind;lastSend=performance.now();
    if(drum){lastDrumSend=lastSend;drumSent=axes.mask;}
    if(piano){lastPianoSend=lastSend;pianoSent=axes.mask;}
    if(pedals){lastPedalSend=lastSend;pedalSentMask=axes.mask;}
    if(kind==="touch"){lastTouchSend=lastSend;touchSent=true;}
    if(kind==="release")touchSent=false;
    if(kind==="orientationArm"||kind==="orientation")lastTiltSend=lastSend;
    if(inertial&&kind!==inertial.kind+"Release")inertial.last=lastSend;
    syncControls();wait(220);
    try{ws.send(JSON.stringify(frame));}catch{closeForRecovery("Send failed.");}
  }
  function tick(){
    if(!admitted||!caps)return;
    const now=performance.now();syncLatency();
    if(cameraReleaseAt!==null){if(now-cameraReleaseAt>=150){close("Camera helper release overdue. Reconnect explicitly.");return;}if(!pedalBusy()&&pedalMask===0)cameraReleaseAt=null;}
    if(cameraHelper&&cameraStream&&!cameraPending&&((cameraAt!==null&&now-cameraAt>=150)||(cameraAt===null&&now-cameraStartedAt>=3000))){close("Camera frames stopped. Reconnect explicitly.");return;}
    if(stickState==="waiting"&&now-stickAt>=3000){resetStick("No valid motion data.");drumEnabled=false;syncControls();}
    if(stickState==="active"&&now-stickAt>=250){close("Air stick motion stopped. Reconnect explicitly.");return;}
    if(stickPulseAt!==null&&now-stickPulseAt>=80){
      if(now-stickPulseAt>=150){close("Air stick pulse delayed. Reconnect explicitly.");return;}
      if(!drumSent&&drumQueue.length)textIfChanged("airStickStatus","Strike expired before sending. Hold still before the next strike.");
      stickPulseAt=null;drumOwners.delete("air-stick");drumDesired=0;drumQueue=[];drumEmergency=drumSent!==0;syncControls();
    }
    if(mode==="waiting"&&now-waitingSince>=3000){resetMotion("No valid orientation data. Check permission and device support.");}
    if((mode==="active"||mode==="arming")&&now-sampleAt>=250){closeForRecovery("Orientation stopped.");return;}
    for(const s of streams){
      if(s.mode==="waiting"&&now-s.waiting>=3000)resetInertial(s,"No valid sensor data. Check device support.");
      if((s.mode==="arming"||s.mode==="active")&&now-s.at>=250){close(s.kind+" stopped. Reconnect explicitly.");return;}
    }
    if(touchQueue.length&&now-touchQueue[0].at>=150){close("Touch input delayed. Reconnect explicitly.");return;}
    if(drumQueue.length&&now-drumQueue[0].at>=drumMaxAgeMS){close("Drum input delayed. Reconnect explicitly.");return;}
    if(pianoQueue.length&&now-pianoQueue[0].at>=150){close("Piano input delayed. Reconnect explicitly.");return;}
    if(pedalQueue.length&&now-pedalQueue[0].at>=150){close("Pedal input delayed. Reconnect explicitly.");return;}
    if(!advancePhrase(now))return;
    if(pending)return;
    if(releasingAll&&finishGlobalRelease())return;
    // Bound sends before dequeue, including releases.
    if(now-lastSend<13){if(paceTimer===null)paceTimer=setTimeout(()=>{paceTimer=null;tick();},13-(now-lastSend));return;}
    // Release takes precedence over new samples; one frame per ACK.
    const releases=[];const due=last=>Number.isFinite(last)?last+300:now;
    if(pedalEmergency)releases.push({due:due(lastPedalSend),run:()=>{pedalEmergency=false;sendPedals({mask:0,levels:[0,0,0,0,0,0]});}});
    if(pianoEmergency)releases.push({due:due(lastPianoSend),run:()=>{pianoEmergency=false;sendPiano(0);}});
    if(drumEmergency)releases.push({due:due(lastDrumSend),run:()=>{drumEmergency=false;sendDrum(0);}});
    if(touchQueue[0]?.kind==="release")releases.push({due:Math.min(due(lastTouchSend),touchQueue[0].at+150),run:sendTouchEdge});
    if(mode==="releasing")releases.push({due:due(lastTiltSend),run:()=>send("motionRelease")});
    for(const s of streams)if(s.mode==="releasing")releases.push({due:due(s.last),run:()=>send(s.kind+"Release")});
    if(releases.length){releases.reduce((a,b)=>a.due<=b.due?a:b).run();return;}
    if(releasingAll){close("Release state incomplete. Mac cleanup not confirmed. Request a new invitation.");return;}
    const ready=[];
    if(pedalQueue.length&&now-lastPedalSend>=25)ready.push({last:lastPedalSend,edge:pedalQueue[0].at,run:()=>sendPedals(pedalQueue.shift().snapshot)});
    else if(!pedalQueue.length&&pedalMask!==0&&now-lastPedalSend>=50&&(!cameraHelper||cameraQuiet===0))ready.push({last:lastPedalSend,run:()=>{pedalDirty=false;sendPedals(pedalSnapshot());}});
    if(pianoQueue.length&&now-lastPianoSend>=25)ready.push({last:lastPianoSend,edge:pianoQueue[0].at,run:()=>sendPiano(pianoQueue.shift().mask)});
    else if(pianoSent!==0&&!pianoQueue.length&&now-lastPianoSend>=50)ready.push({last:lastPianoSend,run:()=>sendPiano(pianoSent)});
    if(drumQueue.length&&now-lastDrumSend>=drumFrameMS)ready.push({last:lastDrumSend,edge:drumQueue[0].at,run:()=>sendQueuedDrums(now)});
    // Air Stick already owns an 80 ms release deadline. Refreshing its held
    // mask at 50 ms consumes another ACK and can delay that release; ordinary
    // held touch pads keep their existing refresh schedule.
    else if(drumSent!==0&&!drumQueue.length&&stickPulseAt===null&&now-lastDrumSend>=50)ready.push({last:lastDrumSend,run:()=>sendDrum(drumSent)});
    if(touchQueue.length)ready.push({last:lastTouchSend,edge:touchQueue[0].at,run:sendTouchEdge});
    else if(pointer!==null&&position&&touchSent&&now-lastTouchSend>=50)ready.push({last:lastTouchSend,run:()=>send("touch",position)});
    if(mode==="waiting"&&sample&&now-sampleAt<150)ready.push({last:-Infinity,arm:waitingSince,run:()=>{
      neutral={...sample};sentAt=sampleAt;mode="arming";motionStatus.textContent="Calibrating…";send("orientationArm",sample);
    }});
    if(mode==="active"&&sample&&sampleAt>sentAt&&now-lastTiltSend>=50&&now-sampleAt<150)
      ready.push({last:lastTiltSend,run:()=>{sentAt=sampleAt;send("orientation",sample);}});
    for(const s of streams){
      if(s.mode==="waiting"&&s.sample&&now-s.at<150)ready.push({last:-Infinity,arm:s.waiting,run:()=>{
        s.sent=s.at;s.mode="arming";s.status.textContent="Arming…";send(s.kind+"Arm",s.sample);
      }});
      if(s.mode==="active"&&s.sample&&s.at>s.sent&&now-s.last>=50&&now-s.at<150)
        ready.push({last:s.last,run:()=>{s.sent=s.at;send(s.kind,s.sample);}});
    }
    // One ACK lane: discrete edges by age, then waiting arms, then refresh age.
    // Release targets are scheduling priorities, not extended safety deadlines.
    if(ready.length){const rank=x=>[x.edge!==undefined?0:x.arm!==undefined?1:2,x.edge??x.arm??x.last];ready.reduce((a,b)=>{const x=rank(a),y=rank(b);return x[0]<y[0]||(x[0]===y[0]&&x[1]<=y[1])?a:b;}).run();return;}
    if(!touchBusy()&&pedalSentMask===0&&!pedalQueue.length&&pianoSent===0&&!pianoQueue.length&&drumSent===0&&!drumQueue.length&&mode!=="active"&&mode!=="arming"&&!streams.some(s=>s.mode==="active"||s.mode==="arming")&&now-lastSend>=500)send("heartbeat");
  }
  function connectWithInvitation(value){
    if(ws||standaloneWebcam)return;
    soloWebcam=false;stopCamera("Camera off · pairing.");
    if(!/^[0-9a-fA-F]{64}$/.test(value)){status.textContent="Enter a valid invitation.";return;}
    const key=new Uint8Array(32);for(let i=0;i<32;i++)key[i]=parseInt(value.slice(i*2,i*2+2),16);
    if(location.origin!=="__REMOTE_ORIGIN__"){key.fill(0);close("Wrong origin. Open the local HTTPS page from the Mac app.");return;}
    let socket;
    try{socket=new WebSocket("__REMOTE_SOCKET__","tihulu-touch-v1");}catch{key.fill(0);close("Connection unavailable.");return;}
    ws=socket;syncCamera();connect.disabled=true;disconnect.disabled=false;status.textContent="Connecting…";wait(5000);
    socket.onopen=()=>{if(ws!==socket){key.fill(0);return;}try{socket.send(key);}catch{close("Pairing failed.");}finally{key.fill(0);}};
    socket.onmessage=e=>{
      if(ws!==socket)return;
      if(!admitted){
        if(e.data!=="admitted"||socket.protocol!=="tihulu-touch-v1"){close("Connection not accepted. Request a new invitation from the Mac. Invitation, mapping or device capacity may be unavailable.");return;}
        clearDeadline();admitted=true;lastSend=performance.now();syncControls();status.textContent="Checking mapped controls…";
        send("capabilities");return;
      }
      if(pending&&pendingKind==="capabilities"){
        const manifest=parseCapabilities(e.data);
        if(!manifest){close("Invalid or unsupported control manifest. Reconnect with a compatible Mac build.");return;}
        clearDeadline();pending=false;pendingKind=null;
        if(!mappingV8){ready(manifest,null);return;}
        mappingStage={manifest,phase:"mapping",next:0,rows:[],multiplicity:0};
        status.textContent="Synchronizing MIDI mappings…";
        mappingBudget=setTimeout(()=>close("Mapping synchronization timed out. Reconnect explicitly."),10000);
        nextMapping();return;
      }
      if(pending&&pendingKind==="mapping"){
        if(!acceptMapping(e.data))close("Invalid mapping response. Reconnect explicitly.");return;
      }
      if(pending&&pendingKind==="mappingLabels"){
        if(!acceptLabels(e.data))close("Invalid label response. Reconnect explicitly.");return;
      }
      if(groupReady){
        if(!pending||e.data!=="accepted"){close("Group neutral handshake rejected.");return;}
        const armed=groupReady;
        clearDeadline();pending=false;pendingKind=null;
        if(armed.queue.length){send(...armed.queue.shift());return;}
        groupReady=null;
        finishReady(armed.manifest,armed.rows,armed.labels);return;
      }
      if(!pending||!caps||e.data!=="accepted"){close("Unexpected response.");return;}
      if(cameraReleaseAt!==null&&performance.now()-cameraReleaseAt>=150){close("Camera helper release ACK overdue. Reconnect explicitly.");return;}
      if(cameraHelper&&cameraAt!==null&&performance.now()-cameraAt>=150){close("Camera frames stopped. Reconnect explicitly.");return;}
      recordAck();clearDeadline();pending=false;const kind=pendingKind;pendingKind=null;
      if(kind==="pedalboard"&&cameraReleaseAt!==null&&pedalSentMask===0&&pedalMask===0&&!pedalEmergency&&!pedalQueue.length)cameraReleaseAt=null;
      if(kind==="drumPads"&&playMode==="stick"&&stickState==="active"&&drumSent!==0){
        const id=9+stickPad;
        const description=[labelFor(id),...targets(id).map(targetText)].join(" · ");
        textIfChanged("stickLastHit","Last strike accepted by Mac · "+description);
      }
      if(kind==="orientationArm"&&mode==="arming"){mode="active";motionStatus.textContent="Tilt active. Move gently; release when finished.";}
      if(kind==="motionRelease")resetMotion("Tilt released.");
      for(const s of streams){
        if(kind===s.kind+"Arm"&&s.mode==="arming"){s.mode="active";s.status.textContent="Active. Release when finished.";}
        if(kind===s.kind+"Release")resetInertial(s,"Released.");
      }
      syncControls();if(!finishGlobalRelease())tick();
    };
    socket.onerror=()=>{key.fill(0);if(ws===socket)closeForRecovery(admitted?"Connection lost.":"TLS or connection failed. Do not bypass certificate validation.");};
    socket.onclose=()=>{key.fill(0);if(ws===socket)closeForRecovery("Disconnected.");};
  }
  connect.addEventListener("click",()=>{
    const value=secret.value.trim();secret.value="";
    connectWithInvitation(value);
  });
  function move(e){
    const rect=pad.getBoundingClientRect();
    if(![rect.width,rect.height,rect.left,rect.top,e.clientX,e.clientY].every(Number.isFinite)||rect.width<=0||rect.height<=0){close("Invalid touch geometry. Reconnect explicitly.");return false;}
    const clamp=v=>Math.max(0,Math.min(1,v));
    position={x:clamp((e.clientX-rect.left)/rect.width),y:1-clamp((e.clientY-rect.top)/rect.height)};
    dot.hidden=false;dot.style.left=(position.x*100)+"%";dot.style.top=((1-position.y)*100)+"%";return true;
  }
  pad.addEventListener("pointerdown",e=>{
    if(currentView!=="play"||releasingAll||!admitted||!caps?.touch||pointer!==null||e.button!==0)return;
    if(!requestWorkload("touch"))return;
    e.preventDefault();pointer=e.pointerId;try{pad.setPointerCapture(pointer);}catch{close("Pointer capture failed.");return;}
    if(!move(e))return;syncControls();queueTouch("touch",{...position});
  });
  pad.addEventListener("pointermove",e=>{if(e.pointerId===pointer){e.preventDefault();move(e);}});
  function lift(e){
    if(e.pointerId!==pointer)return;
    pointer=null;position=null;dot.hidden=true;syncControls();queueTouch("release");
  }
  pad.addEventListener("pointerup",lift);
  // Cancellation is not a completed musical tap: discard unsent edges and
  // let host disconnect/watchdog release already delivered owners.
  for(const event of ["pointercancel","lostpointercapture"])pad.addEventListener(event,e=>{if(e.pointerId===pointer)close("Touch cancelled. Reconnect explicitly.");});
  function toggleDrums(){
    if(currentView!=="play"||releasingAll||!admitted||!caps?.drums||playMode==="stick")return;
    if(!drumEnabled&&!requestWorkload("drums"))return;
    drumEnabled=!drumEnabled;
    if(!drumEnabled)releaseDrums();
    workloadRefusal="";syncControls();
    drumStatus.textContent=drumEnabled?"Enabled. Use only with the mapped Mac preset.":"Off.";
    syncDrums();
    if(drumEnabled&&playMode==="drums")revealPlayControl(drumButtons);
  }
  drumEnable.addEventListener("click",toggleDrums);
  get("customDrumEnable").addEventListener("click",()=>{if(customActive.some(id=>id[0]==="d"))toggleDrums();});
  drumRelease.addEventListener("click",releaseDrums);
  get("customDrumRelease").addEventListener("click",()=>{
    if(currentView==="play"&&admitted&&!releasingAll&&drumEnabled&&customActive.some(id=>id[0]==="d"))releaseDrums();
  });
  function bindPlayingKeys(button,index,down,up,enabled=()=>true){
    const owner=code=>"k"+index+":"+code;
    function activationCode(e){
      if(e.key===" ")return "Space";
      if(e.key==="Enter")return e.code==="NumpadEnter"?"NumpadEnter":"Enter";
      return null;
    }
    button.addEventListener("keydown",e=>{
      const code=activationCode(e);
      if(!code||!enabled())return;
      e.preventDefault();
      if(!e.repeat)down(owner(code));
    });
    button.addEventListener("keyup",e=>{
      const code=activationCode(e);
      if(!code||!enabled())return;
      e.preventDefault();up(owner(code));
    });
    button.addEventListener("blur",()=>{
      for(const code of ["Space","Enter","NumpadEnter"])up(owner(code));
    });
  }

  drumButtons.forEach((b,index)=>{
    b.addEventListener("pointerdown",e=>{
      if(!admitted||!drumEnabled||!has("drums",index)||e.button!==0)return;
      e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{close("Drum pointer capture failed.");return;}
      drumDown("p"+e.pointerId,index);
    });
    b.addEventListener("pointerup",e=>drumUp("p"+e.pointerId,false,index));
    for(const name of ["pointercancel","lostpointercapture"])b.addEventListener(name,e=>drumUp("p"+e.pointerId,true,index));
    bindPlayingKeys(b,index,owner=>drumDown(owner,index),owner=>drumUp(owner));
  });
  pianoEnable.addEventListener("click",()=>{
    if(currentView!=="play"||releasingAll||!admitted||!caps?.piano)return;
    if(!pianoEnabled&&!requestWorkload("piano"))return;
    pianoEnabled=!pianoEnabled;
    if(!pianoEnabled)releasePiano();
    workloadRefusal="";syncControls();
    pianoStatus.textContent=pianoEnabled?"Enabled. Use only with the mapped Mac preset.":"Off.";syncPiano();
    if(pianoEnabled&&playMode==="piano")revealPlayControl([...pianoButtons,pianoPedal]);
  });
  pianoRelease.addEventListener("click",releasePiano);
  get("pianoArp").addEventListener("click",()=>choosePianoTool(playMode==="arp"?"piano":"arp"));
  get("pianoChord").addEventListener("click",()=>choosePianoTool(playMode==="chord"?"piano":"chord"));
  get("pianoSynth").addEventListener("click",toggleSynth);
  get("synthCompact").addEventListener("click",()=>{if(synthOpen&&admitted&&!releasingAll){synthCompact=!synthCompact;syncControls();}});
  get("arpClear").addEventListener("click",()=>{if(playMode==="arp"&&!phraseRun&&!releasingAll){arpSelected.clear();syncPiano();}});
  for(let i=0;i<8;i++)get("phraseStep"+i).addEventListener("change",syncPhrase);
  get("arpChoice").addEventListener("change",syncPhrase);
  get("phraseStart").addEventListener("click",startPhrase);
  get("phraseStop").addEventListener("click",releasePiano);
  for(let i=0;i<4;i++){
    const b=get("chord"+i);
    b.addEventListener("pointerdown",e=>{if(e.button!==0||b.disabled)return;e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{close("Chord pointer capture failed.");return;}chordDown("c"+i+":"+e.pointerId,i);});
    for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>chordUp("c"+i+":"+e.pointerId));
    bindPlayingKeys(b,i,owner=>chordDown(owner,i),chordUp);
  }
  pianoStrips.addEventListener("click",()=>{
    if(currentView!=="play"||!admitted||releasingAll||pianoBusy()||!Boolean(caps?.piano&33554431))return;
    strips=!strips;syncPiano();
  });
  octaveDown.addEventListener("click",()=>changeOctave(0));
  octaveUp.addEventListener("click",()=>changeOctave(1));
  pianoScale.addEventListener("change",syncPiano);pianoRoot.addEventListener("change",syncPiano);
  [...pianoButtons,pianoPedal].forEach((b,i)=>{
    const index=()=>i===13?25:i+12*pianoOctave;
    // Capture belongs to the original button, even when a note strip glides.
    const pointerOwner=e=>"p"+i+":"+e.pointerId;
    b.addEventListener("pointerdown",e=>{
      if(!admitted||!pianoEnabled||!has("piano",index())||e.button!==0)return;
      e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{close("Piano pointer capture failed.");return;}
      pianoDown(pointerOwner(e),index());
    });
    if(i!==13)b.addEventListener("pointermove",e=>moveStrip(e,pointerOwner(e)));
    b.addEventListener("pointerup",e=>pianoUp(pointerOwner(e)));
    for(const name of ["pointercancel","lostpointercapture"])b.addEventListener(name,e=>{
      const owner=pointerOwner(e);
      if(strips&&pianoOwners.has(owner)){close("Note contact cancelled. Reconnect explicitly.");return;}
      pianoUp(owner);
    });
    bindPlayingKeys(b,i,owner=>pianoDown(owner,index()),pianoUp);
  });
  function togglePedals(){
    if(currentView!=="play"||releasingAll||!admitted||!caps?.pedals||cameraHelper||!modeAllows("pedals"))return;
    if(!pedalEnabled&&!requestWorkload("pedals"))return;
    pedalEnabled=!pedalEnabled;
    if(!pedalEnabled)releasePedals();
    workloadRefusal="";syncControls();
    pedalStatus.textContent=pedalEnabled?"Enabled. Activate individual mapped pedals.":"Off.";syncPedals();
  }
  pedalEnable.addEventListener("click",togglePedals);
  get("customPedalEnable").addEventListener("click",()=>{if(customActive.some(id=>id[0]==="p"))togglePedals();});
  pedalRelease.addEventListener("click",()=>{if(!cameraHelper&&modeAllows("pedals"))releasePedals();});
  get("customPedalRelease").addEventListener("click",()=>{
    if(cameraHelper||!modeAllows("pedals"))return;
    if(currentView==="play"&&admitted&&!releasingAll&&pedalEnabled&&customActive.some(id=>id[0]==="p"))releasePedals();
  });
  pedalToggles.forEach((b,i)=>{
    b.addEventListener("click",()=>pedalToggle(i));
    b.addEventListener("pointerdown",e=>{
      if(!pedalAdmitted(i)||!isHoldPedal(i)||e.button!==0)return;
      e.preventDefault();
      try{b.setPointerCapture(e.pointerId);}catch{close("Pedal pointer capture failed.");return;}
      pedalHoldDown(i,"p"+e.pointerId);
    });
    for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>pedalHoldUp(i,"p"+e.pointerId));
    bindPlayingKeys(b,i,owner=>pedalHoldDown(i,owner),owner=>pedalHoldUp(i,owner),()=>isHoldPedal(i));
  });
  pedalSliders.forEach((b,i)=>b.addEventListener("input",()=>pedalMove(i)));
  pedalOutputs.forEach((dial,i)=>{
    dial.addEventListener("pointerdown",e=>{
      if(dialDrags.has(i)||!synthOpen||!pedalAdmitted(i)||!(pedalMask&(1<<i))||
         e.button!==0||!Number.isFinite(e.clientY))return;
      e.preventDefault();
      try{dial.setPointerCapture(e.pointerId);}catch{return;}
      dialDrags.set(i,{id:e.pointerId,y:e.clientY,value:pedalPositions[i]});
    });
    function moveDial(e){
      const drag=dialDrags.get(i);
      if(!drag||drag.id!==e.pointerId||!synthOpen||!pedalAdmitted(i)||
         !(pedalMask&(1<<i))||!Number.isFinite(e.clientY))return;
      const value=Math.round(Math.max(0,Math.min(100,drag.value+drag.y-e.clientY)));
      if(value===pedalPositions[i])return;
      pedalSliders[i].value=String(value);
      pedalMove(i);
    }
    function endDrag(e){
      if(dialDrags.get(i)?.id===e.pointerId)dialDrags.delete(i);
    }
    dial.addEventListener("pointermove",moveDial);
    dial.addEventListener("pointerup",e=>{moveDial(e);endDrag(e);});
    for(const event of ["pointercancel","lostpointercapture"])dial.addEventListener(event,endDrag);
  });
  workloadMode.addEventListener("click",()=>{
    if(currentView!=="setup"||releasingAll||!admitted||!caps||workloadMask()!==0||pending)return;
    experimentalWorkload=!experimentalWorkload;workloadRefusal="";syncControls();
  });
  get("layoutPanel").addEventListener("change",syncLayout);
  get("layoutUp").addEventListener("click",()=>changePanelOrder(-1));
  get("layoutDown").addEventListener("click",()=>changePanelOrder(1));
  get("layoutWide").addEventListener("click",changePanelWidth);
  get("layoutSize").addEventListener("change",changeLayoutSize);
  get("panelSize").addEventListener("change",()=>changePanelDetail("sizes"));
  get("panelColumns").addEventListener("change",()=>changePanelDetail("columns"));
  get("customColumns").addEventListener("change",changeCustomColumns);
  get("customAliasApply").addEventListener("click",()=>changeCustomAlias(false));
  get("customAliasClear").addEventListener("click",()=>changeCustomAlias(true));
  get("gridControl").addEventListener("change",()=>syncGridEditor(Boolean(canEditLayout())));
  for(const [id,action] of [["customAdd","add"],["customRemove","remove"],["customUp","up"],["customDown","down"]])get(id).addEventListener("click",()=>changeCustom(action));
  for(const id of ["customAddChoice","customChoice"])get(id).addEventListener("change",()=>syncCustomEditor(Boolean(canEditLayout())));
  get("sliderChoice").addEventListener("change",()=>{sliderValueKey="";syncSliderEditor(Boolean(canEditLayout()));});
  get("sliderApply").addEventListener("click",applySliderSettings);
  get("gridControlUp").addEventListener("click",()=>moveGridControl(-1));
  get("gridControlDown").addEventListener("click",()=>moveGridControl(1));
  for(const i of [3,4,5])get("pedalMode"+i).addEventListener("change",()=>changePedalBehavior(i));
  get("layoutSave").addEventListener("click",saveLayout);
  get("layoutReset").addEventListener("click",resetLayout);
  for(const v of viewNames)get(navId(v)).addEventListener("click",()=>chooseView(v));
  get("playMode").addEventListener("change",choosePlayMode);
  get("combinedControls").addEventListener("click",openCombinedControls);
  get("airStickPad").addEventListener("change",()=>{const i=Number(get("airStickPad").value);chooseStrikePad(get("airStickPad").value===String(i)?i:-1);});
  get("kitImport").addEventListener("click",importMacKit);
  get("kitForget").addEventListener("click",forgetMacKit);
  get("kitMacUseLocal").addEventListener("click",()=>{if(kitIdle())forgetMacKit();});
  get("kitEdit").addEventListener("click",()=>{if(!macKit&&kitIdle()){kitEditing=!kitEditing;kitDrag=null;syncStick();}});
  get("kitPart").addEventListener("change",()=>{const i=Number(get("kitPart").value);if(kitIdle()&&kitEditing&&get("kitPart").value===String(i)&&within(i,0,7)&&has("drums",i))kitPart=i;syncStick();});
  for(const [id,action] of [["kitAdd","add"],["kitRemove","remove"],["kitSave","save"],["kitReset","reset"]])get(id).addEventListener("click",()=>editKit(action));
  get("kitSize").addEventListener("input",()=>editKit("size"));
  get("kitX").addEventListener("input",()=>editKit("x"));get("kitY").addEventListener("input",()=>editKit("y"));
  get("airStickSensitivity").addEventListener("change",configureStick);
  get("airStickResponse").addEventListener("change",configureStick);
  get("airStickStart").addEventListener("click",startStick);
  get("airStickStop").addEventListener("click",stopStick);
  releaseAll.addEventListener("click",releaseMyControls);
  motionStart.addEventListener("click",startMotion);
  motionStop.addEventListener("click",stopMotion);
  for(const s of streams){s.start.addEventListener("click",()=>startInertial(s));s.stop.addEventListener("click",()=>stopInertial(s));}
  function rotated(){if(!ws&&webcamSession){stopCamera("Screen rotated. Calibrate again.");return;}if(ws&&(cameraHelper||stickState!=="idle"||touchBusy()||pedalBusy()||pianoBusy()||drumDesired!==0||drumSent!==0||drumQueue.length||mode!=="idle"||streams.some(s=>s.mode!=="idle")))close("Screen rotated. Reconnect and calibrate again.");}
  window.addEventListener("orientationchange",rotated);
  if(window.screen&&window.screen.orientation&&typeof window.screen.orientation.addEventListener==="function")window.screen.orientation.addEventListener("change",rotated);
  disconnect.addEventListener("click",()=>closeForRecovery("Disconnected."));
  window.addEventListener("blur",()=>{if(ws)close("Window lost focus. Reconnect explicitly.");else if(outputCheck||webcamSession||cameraStream||cameraPending)stopCamera("Camera stopped: window lost focus.");});
  window.addEventListener("pagehide",()=>{if(ws)close("Page hidden.");else stopCamera("Page hidden.");});
  document.addEventListener("visibilitychange",()=>{if(document.hidden){if(ws)close("Page hidden. Reconnect explicitly.");else stopCamera("Page hidden.");}else syncCamera();});
  applyLayout();syncControls();
  if(scannedInvitation!==null){
    connectWithInvitation(scannedInvitation);
    scannedInvitation=null;
  }
})();
"""#
}
#endif
