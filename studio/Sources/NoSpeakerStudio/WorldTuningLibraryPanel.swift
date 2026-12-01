#if os(macOS)
import AppKit
import SwiftUI
import NoSpeakerCore

struct WorldTuningLibraryPanel: View {
    var keyboard: KeyboardFamilySettings
    @State private var searching = false
    @State private var query = ""
    @State private var degree = 0
    @State private var degreeExpanded = false
    let audition: WorldAuditionPlayer

    private var region: WorldTuningPreset.Region { keyboard.world?.region ?? .turkish }

    private var results: [WorldTuningPreset] {
        WorldTuningLibrary.presets.filter {
            $0.region == region && (query.isEmpty || $0.name.localizedStandardContains(query)
                || $0.id.localizedStandardContains(query))
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Picker("Tradition", selection: Binding(get: { region }, set: { chosen in
                guard chosen != region, let first = WorldTuningLibrary.presets.first(where: { $0.region == chosen }) else { return }
                keyboard.worldID = first.id
            })) {
                ForEach(WorldTuningPreset.Region.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            HStack {
                Picker("World tuning", selection: keyboard.$worldID) {
                    if let current = keyboard.world {
                        if !results.contains(where: { $0.id == current.id }) {
                            Section("Current tuning") { Text(current.name).tag(current.id) }
                        }
                    } else {
                        Text("Choose a tuning").tag(keyboard.worldID)
                    }
                    ForEach(results) { preset in Text(preset.name).tag(preset.id) }
                }
                Button {
                    searching.toggle()
                    if !searching { query = "" }
                } label: { Image(systemName: "magnifyingglass") }
                .accessibilityLabel(searching ? "Close tuning search" : "Search this tradition")
                .help(searching ? "Close tuning search" : "Search this tradition")
            }
            if searching {
                TextField("Search tunings in this tradition", text: $query)
                if results.isEmpty { Text("No matching tunings.").font(.caption) }
            }
            let tonic = (try? MusicTheory.noteName(midi: keyboard.worldRoot)) ?? String(keyboard.worldRoot)
            Stepper("World tonic \(tonic) · MIDI \(keyboard.worldRoot)", value: keyboard.$worldRoot, in: 0...127)
            if let preset = keyboard.world {
                if preset.octavePeriodic {
                    auditionControls(preset)
                } else {
                    Text("Finite pitch collection. Scale lock plays its documented degrees once on consecutive keys from the tonic.")
                        .font(.caption)
                }
                DisclosureGroup("Tuning details") {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(referenceKind(preset.kind)).font(.caption)
                        Text(preset.cents.map { String(format: "%.2f¢", $0) }.joined(separator: " · "))
                            .font(.caption.monospacedDigit()).textSelection(.enabled)
                        Text(preset.note).font(.caption)
                        Text(preset.source).font(.caption).textSelection(.enabled)
                    }
                }
            }
        }
        .onChange(of: region) { _ in query = "" }
        .onChange(of: keyboard.worldID) { _ in audition.stop(); degree = 0 }
        .onChange(of: keyboard.worldRoot) { _ in audition.stop() }
        .onChange(of: degree) { _ in audition.stop() }
        .onDisappear { audition.stop() }
    }

    private func referenceKind(_ kind: WorldTuningPreset.Kind) -> String {
        switch kind {
        case .theoretical: "Theoretical pitch collection"
        case .approximation: "Approximate pitch model"
        case .researchPrototype: "Research prototype"
        case .documentedSample: "Documented sample"
        case .mathematical: "Mathematical tuning"
        }
    }

    @ViewBuilder private func auditionControls(_ preset: WorldTuningPreset) -> some View {
        let root = keyboard.worldRoot
        let tuning = preset.tuning(rootMIDI: root)
        let octave = tuning?.pitch(step: preset.cents.count)
        HStack {
            Button("Hear preset scale") { audition.play { preset.scaleAuditionWAV(rootMIDI: root) } }
                .disabled(octave == nil)
                .help("Play the original preset from tonic to octave. Use Hear applied key in the cents editor to check your keyboard edit.")
            if preset.scaleAuditionSteps.count < preset.cents.count + 1 {
                Text("\(preset.scaleAuditionSteps.count) of \(preset.cents.count + 1) pitches").font(.caption)
            }
        }
        if octave == nil {
            Text("Lower the World tonic to MIDI 115 or below to hear the full octave.").font(.caption)
        }
        DisclosureGroup("Single degree", isExpanded: $degreeExpanded) {
            let pitch = tuning?.pitch(step: degree)
            let step = degree
            HStack {
                Picker("Degree", selection: $degree) {
                    ForEach(preset.cents.indices, id: \.self) { index in Text("Degree \(index + 1)").tag(index) }
                    Text("Octave").tag(preset.cents.count)
                }
                Button("Play preset degree") { audition.play { preset.auditionWAV(step: step, rootMIDI: root) } }
                    .disabled(pitch == nil)
            }
            if let pitch {
                Text("\(pitch.frequency, specifier: "%.2f") Hz · A4 = 440 Hz").font(.caption.monospacedDigit())
            } else {
                Text("Lower the World tonic to hear this degree within MIDI range.").font(.caption)
            }
        }
        .onChange(of: degreeExpanded) { open in if !open { audition.stop() } }
    }
}

@MainActor
final class WorldAuditionPlayer: ObservableObject {
    @Published private(set) var error = ""
    private var sound: NSSound?
    private var playback: Task<Void, Never>?

    func stop() {
        playback?.cancel()
        playback = nil
        sound?.stop()
        sound = nil
        error = ""
    }

    func play(_ render: @escaping @Sendable () -> Data?) {
        stop()
        playback = Task { @MainActor in
            guard !Task.isCancelled else { return }
            let worker = Task.detached(priority: .userInitiated, operation: render)
            let wav = await withTaskCancellationHandler {
                await worker.value
            } onCancel: { worker.cancel() }
            guard !Task.isCancelled else { return }
            guard let wav, let next = NSSound(data: wav), next.play() else {
                error = "Could not play the audition. Check the Mac audio output."
                return
            }
            sound = next
        }
    }
}
#endif
