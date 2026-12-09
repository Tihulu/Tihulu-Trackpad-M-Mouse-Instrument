#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// Send the same shared panel to the running phone/tablet listener’s actual DAW
/// port. NativeMIDIPanel carries persistence and a bounded import/export bridge.
@MainActor
struct PocketPairedMIDIPanel: View {
    let studio: StudioController
    let session: UUID
    let channel: Int
    let part: String
    let port: String
    let language: String

    var body: some View {
        NativeMIDIPanel(studio: "pocket", snapshot: {
            guard studio.pocketPanelSession == session else { return nil }
            let route = NativeMIDIPanel.route(id: part, label: part.capitalized, channel: channel + 1,
                mode: "midi", available: true, range: studio.pocketPanelNoteRange,
                rangeAvailable: studio.pocketPanelRangeAvailable)
            return ["routes": [route], "port": port, "language": language,
                    "storageKey": "tihulu-native-pocket-panel", "profile": NativeStudioMIDIBridge.pocketInstrumentContext]
        }, control: { command, owner, release in
            guard studio.pocketPanelSession == session else { return false }
            studio.sendPocketPanel(command, owner: owner, session: session, release: release)
            return studio.pocketPanelSession == session
        }, setRange: { range in studio.setPocketPanelRange(range, session: session) },
        release: { owner in studio.releasePocketPanel(owner, session: session) })
    }
}
#endif
