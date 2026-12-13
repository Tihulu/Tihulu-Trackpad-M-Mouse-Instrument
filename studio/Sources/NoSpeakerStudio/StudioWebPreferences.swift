#if os(macOS)
import Foundation
import WebKit

/// The local HTTP port changes when the app relaunches. Carry only the studio's
/// own musical settings across those origins; both web players still use Storage.
@MainActor
final class StudioWebPreferences: NSObject, WKScriptMessageHandler {
    static let handlerName = "studioPreferences"
    private static let songImportDefaultsKey = "TihuluInstrument.ImportedSongs.v1"
    private static let songImportInstallation = UUID().uuidString
    var allowOrigin: ((URL) -> Bool)?
    private let studio: String
    private let installation = UUID().uuidString
    private var defaultsKey: String { "TihuluInstrument.WebStudioPreferences." + studio }

    init(studio: String) { self.studio = studio; super.init() }

    private var keyRules: (exact: [String], prefixes: [String]) {
        let nativePanel = ["selection", "settings", "presets"].map { "tihulu-native-" + studio + "-panel-" + $0 + "-v1" }
        let panel = ["selection", "settings", "presets"].map { "tihulu-" + (studio == "camera" ? "hand" : studio) + "-panel-" + $0 + "-v1" }
        switch studio {
        case "gamepad":
            return (["tihulu-gamepad-studio-v1", "tihulu.gamepad.rumble.v1"] + panel + nativePanel, ["tihulu-input-v1:", "tihulu-gamepad-song-v1:", "tihulu.songImport.v1."])
        case "camera":
            return (["tihulu.handStudio.fingerBank.v1", "tihulu.handStudio.freeLanes.v1", "tihulu.handStudio.chordRegister.v1", "tihulu.airDrums.penKit.v1",
              "tihulu.handStudio.tone.v1", "tihulu.airDrums.savedKits.v1", "tihulu.airDrums.feel.v1",
              "tihulu.handStudio.penCamera.v1", "tihulu.handStudio.accompaniment.v1", "tihulu.handStudio.drumOutput.v1",
              "tihulu.handStudio.language.v1", "tihulu.handStudio.view.v1", "tihulu-hand-panel-note-range-v1"] + panel + nativePanel,
             ["tihulu.handStudio.helpers.v1.", "tihulu.handStudio.presets.v1.", "tihulu.songImport.v1."])
        case "pocket":
            return (["tihulu-pocket-instrument-v1", "tihulu-pocket-mixer-v1"] + panel + nativePanel, ["tihulu-pocket-pad-library-v1:", "tihulu.songImport.v1."])
        case "scale": return (["tihulu-scale-piano-v1"] + panel + nativePanel, ["tihulu.songImport.v1."])
        default: return ([], [])
        }
    }

    func install(in controller: WKUserContentController, origin url: URL) {
        guard url.scheme == "http", url.host == "127.0.0.1", let port = url.port,
              ["gamepad", "camera", "pocket", "scale"].contains(studio) else { return }
        var saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]
        let songs = UserDefaults.standard.dictionary(forKey: Self.songImportDefaultsKey) as? [String: String] ?? [:]
        saved = saved.filter { !$0.key.hasPrefix("tihulu.songImport.v1.") }
        saved.merge(songs) { _, latest in latest }
        let payload = (try? JSONEncoder().encode(saved).base64EncodedString()) ?? "e30="
        let rules = keyRules
        let exact = String(decoding: (try? JSONEncoder().encode(rules.exact)) ?? Data("[]".utf8), as: UTF8.self)
        let prefixes = String(decoding: (try? JSONEncoder().encode(rules.prefixes)) ?? Data("[]".utf8), as: UTF8.self)
        let script = #"""
        (() => {
          if (window !== window.top || location.origin !== 'http://127.0.0.1:\#(port)') return;
          const studio = '\#(studio)';
          const path = location.pathname;
          const validPath = path === '/mobile-studio/native-panel.html' || (studio === 'gamepad' ? path.startsWith('/gamepad-studio/') :
            studio === 'pocket' ? ['/mobile-studio/index.html','/mobile-studio/paired-panel.html'].includes(path) :
            studio === 'scale' ? path === '/scale-piano/index.html' :
            (['/','/classic'].includes(path) || path.startsWith('/gesture/')));
          if (!validPath) return;
          const exact = \#(exact), prefixes = \#(prefixes);
          const owns = key => exact.includes(key) || prefixes.some(prefix => key.startsWith(prefix));
          const destination = window.webkit.messageHandlers.studioPreferences;
          const mirror = (key, value) => destination.postMessage({key, value});
          const local = window.localStorage;
          const proto = Storage.prototype;
          const {setItem, removeItem, clear} = proto;
          const names = () => Object.keys(local).filter(owns);
          const songPrefix = 'tihulu.songImport.v1.';
          const songStamp = 'tihulu.native.songImport.session';
          const stamp = 'tihulu.native.storage.' + studio;
          // Repeated loads in this window already have newer live settings.
          if (sessionStorage.getItem(stamp) !== '\#(installation)') {
            const json = new TextDecoder().decode(Uint8Array.from(atob('\#(payload)'), c => c.charCodeAt(0)));
            const saved = JSON.parse(json);
            const restoreSongs = local.getItem(songStamp) !== '\#(Self.songImportInstallation)';
            if (restoreSongs) {
              for (const key of names().filter(key => key.startsWith(songPrefix))) removeItem.call(local,key);
            }
            for (const [key, value] of Object.entries(saved)) {
              if (owns(key) && (!key.startsWith(songPrefix) || restoreSongs)) setItem.call(local, key, value);
            }
            if (restoreSongs) setItem.call(local,songStamp,'\#(Self.songImportInstallation)');
            sessionStorage.setItem(stamp, '\#(installation)');
          }
          // Surface a native preference limit to the studio before its Save confirmation.
          // An existing song can still be updated, or removed, when the library is full.
          const utf8 = new TextEncoder();
          proto.setItem = function(key, value) {
            if (this !== local || !owns(String(key))) return setItem.call(this,key,value);
            const name = String(key), text = String(value);
            const song = name.startsWith(songPrefix);
            const storedKeys = names().filter(key => key.startsWith(songPrefix) === song);
            if (utf8.encode(name).length > 512 || utf8.encode(text).length > 256 * 1024 ||
                (local.getItem(name) === null && storedKeys.length >= 128)) {
              throw new DOMException('Studio preference storage is full.', 'QuotaExceededError');
            }
            setItem.call(this,name,text);
            mirror(name,text);
          };
          proto.removeItem = function(key) {
            removeItem.call(this,key);
            if (this === local && owns(String(key))) mirror(String(key),null);
          };
          proto.clear = function() {
            const previous = this === local ? names() : [];
            clear.call(this);
            for (const key of previous) mirror(key,null);
          };
        })();
        """#
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(self, name: Self.handlerName)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              allowOrigin?(url) == true, let body = message.body as? [String: Any],
              let key = body["key"] as? String, key.utf8.count <= 512 else { return }
        let rules = keyRules
        guard rules.exact.contains(key) || rules.prefixes.contains(where: key.hasPrefix) else { return }
        let destination = key.hasPrefix("tihulu.songImport.v1.") ? Self.songImportDefaultsKey : defaultsKey
        var saved = UserDefaults.standard.dictionary(forKey: destination) as? [String: String] ?? [:]
        if let value = body["value"] as? String {
            guard value.utf8.count <= 256 * 1024, saved[key] != nil || saved.count < 128 else { return }
            if saved[key] == value { return }
            saved[key] = value
        } else if body["value"] is NSNull {
            saved.removeValue(forKey: key)
        } else { return }
        UserDefaults.standard.set(saved, forKey: destination)
    }
}
#endif
