#if os(macOS)
import SwiftUI
import NoSpeakerCore

@MainActor
struct PocketSwiftStudioView: View {
    @EnvironmentObject private var studio: StudioController
    @Environment(\.nativeStudioIsTile) private var isTile
    @AppStorage("macStudioLanguage") private var language = "en"
    @Binding var drumDraft: DrumDraft
    let back: () -> Void
    let edit: (BuilderSetupDevice) -> Void
    let fullInstrument: () -> Void
    let fullMIDIPanel: () -> Void
    let openDrumEditor: () -> Void
    @State private var tab = Tab.remote
    @State private var showsDAW = false
    @AppStorage("TIHULU.pocket.daw.language.v1") private var dawLanguage = ""
    @AppStorage("TIHULU.pocket.source.v1") private var source = SensorSource.phone
    @AppStorage("TIHULU.pocket.role.v1") private var role = PlaySetupMobileRole.notes
    @State private var prepared: InstrumentPatch?
    @State private var connect = false
    @AppStorage("TIHULU.pocket.midi.v1") private var midi = true
    @State private var separate = false

    private enum Tab: String, CaseIterable {
        case remote = "Phone surface", drums = "Drum machine", haptics = "Trackpad haptics", midiPanel = "MIDI panel"
    }
    private var snapshot: StudioController.NativeStudioRun? {
        guard let active = studio.nativeStudioRun, active.preset.mobile != nil else { return nil }
        return active
    }
    private var preset: StudioInstrumentPreset {
        switch (source,role) {
        case (.tablet,.notes): .tabletNotes
        case (.tablet,.drums): .tabletDrums
        case (.tablet,.helper): .tabletPedals
        case (_,.notes): .phoneNotes
        case (_,.drums): .phoneDrums
        case (_,.helper): .phonePedals
        }
    }
    var body: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:13) {
                StudioRoomHeading(room:.pocket,language:language,goBack:back)
                DisclosureGroup(isExpanded:$showsDAW) {
                    PocketDAWPanel(route:studio.pocketDAW,language:language,languageOverride:$dawLanguage)
                } label: { Text(pocketDAWText("Bluetooth MIDI pairing with DAW",language:dawLanguage.isEmpty ? language : dawLanguage)) }
                if isTile { tabPicker.pickerStyle(.menu) }
                else { tabPicker.pickerStyle(.segmented) }
                switch tab {
                case .drums: PocketDrumSequencerView(draft:$drumDraft,openFullEditor:openDrumEditor)
                case .midiPanel:
                    if let session = studio.pocketPanelSession, let run = snapshot, let player = run.preset.mobile {
                        let channels = Set(run.patch.routes.filter { $0.source == player.source }.map { $0.destination.channel })
                        ForEach(channels.sorted(), id: \.self) { channel in
                            let port = studio.remotePlayerMIDIPlan?.port(for: .init(.sustain, channel: channel))?.rawValue ?? "TIHULU Instrument Builder"
                            PocketPairedMIDIPanel(studio: studio, session: session, channel: channel,
                                                 part: player.role == .drums ? "drums" : "helper", port: port, language: language)
                                .id(session.uuidString + "-" + String(channel) + "-" + language)
                                .frame(minHeight: 360)
                        }
                    } else {
                        Button(t("Open MIDI panel"), action: fullMIDIPanel).buttonStyle(.borderedProminent)
                    }
                case .haptics:
                    PocketHapticRoutePanel(routes:studio.liveRoutes)
                case .remote:
                    Button {
                        PerformanceStudioWindow.openPocketPairing()
                    } label: {
                        Label(pocketDAWText("Sound bank and Internet QR", language: dawLanguage.isEmpty ? language : dawLanguage),
                              systemImage: "qrcode")
                    }
                    HStack {
                        Picker(t("Device"),selection:$source) {
                            Text(t("Phone")).tag(SensorSource.phone); Text(t("Tablet")).tag(SensorSource.tablet)
                        }.fixedSize()
                        Picker(t("Surface"),selection:$role) {
                            ForEach(PlaySetupMobileRole.allCases) { Text(t($0.title)).tag($0) }
                        }
                    }.disabled(studio.patchRunning)
                    if let patch = snapshot?.patch ?? prepared {
                        if studio.patchRunning && snapshot == nil {
                            Text(t("Another mapping session is running."))
                        } else if connect || snapshot != nil {
                            RemoteLoopbackPanel(patch:patch,sendMIDI:$midi,separatePlayerMIDI:$separate,source:$source,pocketPreset:preset)
                            if snapshot != nil { Button(t("Stop phone session")) { studio.stopInstrumentPatch() } }
                        } else {
                            Button(t("Connect phone or tablet")) { connect = true }.buttonStyle(.borderedProminent)
                        }
                        let widgets = patch.performanceLayout?.resolved(for:patch.routes) ?? []
                        let notes = patch.routes.filter { $0.destination.kind == .note }
                        if !notes.isEmpty {
                            LazyVGrid(columns:[GridItem(.adaptive(minimum:100))],spacing:7) {
                                ForEach(notes.prefix(12)) { route in
                                    let input = PatchSimulation.Input(source:route.source,signal:route.signal)
                                    let label = widgets.first { $0.inputs.contains(input) }?.label ?? route.signal.rawValue
                                    VStack(alignment:.leading,spacing:3) {
                                        Text(label).lineLimit(1).font(.headline)
                                        Text("MIDI \(route.destination.number) · Ch \(route.destination.channel + 1)").font(.caption.monospaced())
                                    }.foregroundStyle(.white).padding(9).frame(maxWidth:.infinity,alignment:.leading)
                                        .background(Color(red:0.23,green:0.18,blue:0.30),in:RoundedRectangle(cornerRadius:7))
                                }
                            }.accessibilityLabel(t("Phone pad assignments"))
                        } else {
                            Text(t(role.detail)).font(.callout)
                        }
                        Text(t(role.firstAction)).font(.callout).foregroundStyle(.secondary)

                    }
                }
                HStack {
                    Button(t("Full Pocket Studio"), action: fullInstrument)
                    Button(t("Custom mappings")) { edit(source == .tablet ? .tablet : .phone) }
                }
            }.padding(isTile ? 8 : 16)
        }.onAppear {
            restoreActiveSurface()
            updateSurface()
        }.onChange(of: snapshot?.preset) { _ in restoreActiveSurface() }
        .onChange(of: role) { _ in updateSurface() }
        .onChange(of: source) { _ in updateSurface() }
    }

    private var tabPicker: some View {
        Picker(t("Pocket instrument"), selection: Binding(get: { tab }, set: { choice in
            if choice == .midiPanel && studio.pocketPanelSession == nil { fullMIDIPanel() }
            else { tab = choice }
        })) {
            ForEach(Tab.allCases, id: \.self) { Text(t($0.rawValue)).tag($0) }
        }
    }

    private func restoreActiveSurface() {
        guard let config = snapshot?.preset.mobile else { return }
        source = config.source
        role = config.role
        midi = studio.patchMIDIEnabled
    }

    private func updateSurface() { prepared = preset.patch(root:60,channel:0) }
    private func t(_ key:String)->String { macStudioText(key,language:language) }
}
#endif
