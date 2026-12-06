#if os(macOS)
import Foundation
import WebKit

/// The local HTTP port changes when the app relaunches. Carry only the studio's
/// own musical settings across those origins; both web players still use Storage.
@MainActor
final class StudioWebPreferences: NSObject, WKScriptMessageHandler {
    static let handlerName = "studioPreferences"
    var allowOrigin: ((URL) -> Bool)?
    private let studio: String
    private let installation = UUID().uuidString
    private var defaultsKey: String { "TihuluInstrument.WebStudioPreferences." + studio }

    init(studio: String) { self.studio = studio; super.init() }

    func install(in controller: WKUserContentController, origin url: URL) {
        guard url.scheme == "http", url.host == "127.0.0.1", let port = url.port,
              studio == "gamepad" || studio == "camera" else { return }
        let saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]
        let payload = (try? JSONEncoder().encode(saved).base64EncodedString()) ?? "e30="
        let gamepad = studio == "gamepad"
        let script = #"""
        (() => {
          if (window !== window.top || location.origin !== 'http://127.0.0.1:\#(port)') return;
          const gamepad = \#(gamepad);
          const validPath = gamepad ? location.pathname.startsWith('/gamepad-studio/') :
            (['/','/classic'].includes(location.pathname) || location.pathname.startsWith('/gesture/'));
          if (!validPath) return;
          const owns = key => gamepad ? key === 'tihulu-gamepad-studio-v1' || key.startsWith('tihulu-input-v1:') || key.startsWith('tihulu-gamepad-song-v1:') :
            (key === 'tihulu.handStudio.fingerBank.v1' || key === 'tihulu.handStudio.chordRegister.v1' || key.startsWith('tihulu.handStudio.helpers.v1.') ||
             ['tihulu.airDrums.penKit.v1','tihulu.handStudio.penCamera.v1','tihulu.handStudio.accompaniment.v1','tihulu.handStudio.drumOutput.v1','tihulu.handStudio.language.v1'].includes(key) ||
             key === 'tihulu.handStudio.view.v1' || key.startsWith('tihulu.handStudio.presets.v1.'));
          const destination = window.webkit.messageHandlers.studioPreferences;
          const mirror = (key, value) => destination.postMessage({key, value});
          const local = window.localStorage;
          const proto = Storage.prototype;
          const {setItem, removeItem, clear} = proto;
          const names = () => Object.keys(local).filter(owns);
          const stamp = 'tihulu.native.storage.' + (gamepad ? 'gamepad' : 'camera');
          // Repeated loads in this window already have newer live settings.
          if (sessionStorage.getItem(stamp) !== '\#(installation)') {
            const json = new TextDecoder().decode(Uint8Array.from(atob('\#(payload)'), c => c.charCodeAt(0)));
            const saved = JSON.parse(json);
            for (const [key, value] of Object.entries(saved)) {
              if (owns(key)) setItem.call(local, key, value);
            }
            sessionStorage.setItem(stamp, '\#(installation)');
          }
          // Surface a native preference limit to the studio before its Save confirmation.
          // An existing song can still be updated, or removed, when the library is full.
          const utf8 = new TextEncoder();
          proto.setItem = function(key, value) {
            if (this !== local || !owns(String(key))) return setItem.call(this,key,value);
            const name = String(key), text = String(value);
            if (utf8.encode(name).length > 512 || utf8.encode(text).length > 256 * 1024 ||
                (local.getItem(name) === null && names().length >= 128)) {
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
        let allowed = studio == "gamepad"
            ? key == "tihulu-gamepad-studio-v1" || key.hasPrefix("tihulu-input-v1:") || key.hasPrefix("tihulu-gamepad-song-v1:")
            : key == "tihulu.handStudio.fingerBank.v1" || key == "tihulu.handStudio.chordRegister.v1" || key.hasPrefix("tihulu.handStudio.helpers.v1.")
              || ["tihulu.airDrums.penKit.v1", "tihulu.handStudio.penCamera.v1","tihulu.handStudio.accompaniment.v1", "tihulu.handStudio.drumOutput.v1", "tihulu.handStudio.language.v1"].contains(key)
              || key == "tihulu.handStudio.view.v1" || key.hasPrefix("tihulu.handStudio.presets.v1.")
        guard allowed else { return }
        var saved = UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String] ?? [:]
        if let value = body["value"] as? String {
            guard value.utf8.count <= 256 * 1024, saved[key] != nil || saved.count < 128 else { return }
            if saved[key] == value { return }
            saved[key] = value
        } else if body["value"] is NSNull {
            saved.removeValue(forKey: key)
        } else { return }
        UserDefaults.standard.set(saved, forKey: defaultsKey)
    }
}
#endif
