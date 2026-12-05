#if os(macOS)
import AppKit
import SwiftUI
import UniformTypeIdentifiers
import NoSpeakerCore

/// Save a separate Logic MIDI FX setting for a player's existing standard MIDI input.
struct CameraJamTuningPanel: View {
    let groups: [PerformanceInstrumentGroup]
    @AppStorage("practiceScaleLibrary.v1") private var libraryData = Data()
    @State private var selectedPlayer: UUID?
    @State private var scaleID = HandStudioScale.nativeCatalog.first?.id ?? ""
    @State private var root = 60
    @State private var firstDegree = 1
    @State private var status = ""

    private var savedScales: [SavedPracticeScale] { PracticeScaleLibrary.decode(libraryData) ?? [] }

    private var scales: [HandStudioScale] {
        HandStudioScale.nativeCatalog + savedScales.map { HandStudioScale(saved: $0) }
    }

    var body: some View {
        let players = groups.compactMap { CameraJamInput(group: $0) }
        if !players.isEmpty {
            DisclosureGroup("Camera scale on a Logic track") {
                let player = players.first { $0.id == selectedPlayer } ?? players[0]
                let catalog = scales
                let scale = catalog.first { $0.id == scaleID } ?? catalog[0]
                VStack(alignment: .leading, spacing: 6) {
                    Picker("Jam player", selection: Binding(get: { player.id }, set: { selectedPlayer = $0; status = "" })) {
                        ForEach(players) { Text($0.name).tag($0.id) }
                    }
                    Picker("Scale or tuning", selection: $scaleID) {
                        ForEach(catalog) { Text($0.group + " · " + $0.label).tag($0.id) }
                    }.onChange(of: scaleID) { selected in
                        firstDegree = 1
                        if let saved = savedScales.first(where: { "saved." + $0.id.uuidString == selected }) {
                            root = saved.root
                        }
                        status = ""
                    }
                    Stepper("Tonic · MIDI " + String(root), value: $root, in: 0...127)
                    Stepper("First scale degree · " + String(firstDegree), value: $firstDegree, in: 1...scale.steps.count)
                    Text("Select " + player.port + " (channel " + String(player.channel) +
                         ") on this player's Logic instrument track. Load the exported setting in MIDI FX → Scripter before an instrument that supports per-note detune.")
                        .font(.caption).textSelection(.enabled)
                    Button("Save camera tuning for Logic (.pst)…") { save(player, scale) }
                    if !status.isEmpty { Text(status).font(.caption) }
                }.padding(4)
            }
        }
    }

    private func save(_ player: CameraJamInput, _ scale: HandStudioScale) {
        do {
            let map = try LogicWorldSet(cameraNotes: player.notes, channel: player.channel,
                                        degrees: scale.steps.map { $0 * 100 }, periodic: scale.octavePeriodic,
                                        root: root, firstDegree: firstDegree - 1)
            let data = try map.scripterPreset()
            let panel = NSSavePanel()
            panel.allowedContentTypes = [UTType(filenameExtension: "pst") ?? .data]
            panel.nameFieldStringValue = "Tihulu-Camera-CH" + String(player.channel) + ".pst"
            guard panel.runModal() == .OK, let url = panel.url else { return }
            try data.write(to: url, options: .atomic)
            status = "Saved " + scale.label + " for " + player.name + ". Load this setting in Scripter."
        } catch { status = error.localizedDescription }
    }
}
#endif
