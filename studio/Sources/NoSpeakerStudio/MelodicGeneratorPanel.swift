#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Offline generation; explicit MIDI preview uses the existing sequencer owner.
struct MelodicGeneratorPanel: View {
    @EnvironmentObject private var studio: StudioController
    @Binding var notes: [Int?]
    let bpm: Double
    @State private var settings = MelodicPatternGenerator.Configuration()
    @State private var preview: NoteSequence?
    @State private var bar = 1
    @State private var errorMessage = ""
    @State private var confirmReplace = false
    @State private var loopPreview = false
    @State private var pendingTransfer: GeneratedBarTransfer?

    private let names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]

    var body: some View {
        DisclosureGroup("Bass & Solo Generator · Offline") {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Picker("Role", selection: $settings.role) {
                        ForEach(MelodicPatternGenerator.Role.allCases, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                    }.pickerStyle(.segmented)
                    Picker("Genre", selection: $settings.genre) {
                        ForEach(MelodicPatternGenerator.Genre.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                }
                HStack {
                    Picker("Key", selection: $settings.root) {
                        ForEach(names.indices, id: \.self) { Text(names[$0]).tag($0) }
                    }
                    Picker("Scale (12-TET)", selection: $settings.scale) {
                        ForEach(MelodicPatternGenerator.Scale.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                    Stepper("Bars: \(settings.bars)", value: $settings.bars, in: 1...16)
                }
                HStack {
                    Stepper("Low MIDI: \(settings.low)", value: $settings.low, in: 0...127)
                    Stepper("High MIDI: \(settings.high)", value: $settings.high, in: 0...127)
                }
                HStack {
                    Stepper("Complexity: \(settings.complexity)%", value: $settings.complexity, in: 0...100, step: 5)
                    Stepper("Density: \(settings.density)%", value: $settings.density, in: 0...100, step: 5)
                }
                HStack {
                    Stepper("Syncopation: \(settings.syncopation)%", value: $settings.syncopation, in: 0...100, step: 5)
                    Stepper("Variation: \(settings.variation)%", value: $settings.variation, in: 0...100, step: 5)
                }
                HStack {
                    Slider(value: $settings.gate, in: 0.05...1) { Text("Gate") }
                    Slider(value: $settings.velocity, in: 0.01...1) { Text("Velocity") }
                }
                HStack {
                    Text("Seed: \(settings.seed)").font(.caption.monospaced())
                    Button("Randomize Seed") { settings.seed = UInt64.random(in: UInt64.min...UInt64.max) }
                    Button("Generate Preview") { generate() }.buttonStyle(.borderedProminent)
                    Spacer()
                }
                Text("Uses the current Studio tempo. Generation does not start playback or edit the sequencer.")
                    .font(.caption).foregroundStyle(.secondary)
                if !errorMessage.isEmpty { Text(errorMessage).font(.caption).foregroundStyle(.orange) }
                if let preview {
                    previewControls(preview)
                }
            }.padding(.top, 8)
        }
        .onChange(of: settings.role) { role in
            settings.low = role == .bass ? 36 : 60
            settings.high = role == .bass ? 60 : 96
        }
        .confirmationDialog("Replace the 16-step draft with this preview bar?", isPresented: $confirmReplace) {
            Button("Replace Draft Pitches", role: .destructive) {
                defer { pendingTransfer = nil }
                guard let replacement = pendingTransfer?.applying(to: notes) else {
                    errorMessage = "Draft changed since review; nothing was overwritten. Review and copy again."
                    return
                }
                notes = replacement
                errorMessage = ""
            }
            Button("Cancel", role: .cancel) { pendingTransfer = nil }
        } message: {
            Text("Only pitches are copied. The existing sequencer tempo, velocity, gate, groove and output remain unchanged. Export the full preview to preserve its generated timing and dynamics.")
        }
    }

    private func previewControls(_ sequence: NoteSequence) -> some View {
        let barPitches = GeneratedBarTransfer.pitches(sequence: sequence, bar: bar) ?? Array<Int?>(repeating: nil, count: 16)
        return VStack(alignment: .leading, spacing: 8) {
            Text("Frozen preview · \(sequence.length / 16) bars · \(sequence.steps.count) notes · \(sequence.bpm, specifier: "%.1f") BPM")
                .font(.callout.monospacedDigit())
            Text("Settings changes affect the next generation, not this preview.")
                .font(.caption).foregroundStyle(.secondary)
            Text("Full preview MIDI is a 12-TET take on TIHULU Sequencer. Loop is off by default; changes affect the next start only. It preserves generated tempo, velocity and gate; no draft edits or groove are applied. Use the existing Sequencer MIDI Stop control to stop it. The manual grid has no position marker for this take.")
                .font(.caption).foregroundStyle(.secondary)
            Toggle("Loop Full Preview", isOn: $loopPreview)
                .disabled(studio.sequenceRunning)
            Button("Play Full Preview MIDI (12-TET)") {
                guard let midiOnly = MusicalOutput.allCases.first(where: { $0.sendsMIDI && !$0.sendsHaptics }) else { return }
                studio.startLiveSequence(output: midiOnly, loop: loopPreview) {
                    try GeneratedPreviewPlayback.clip(sequence)
                }
            }.disabled(!studio.sequencePresentation.permitsMIDIStart(running: studio.sequenceRunning, cleanupPending: studio.sequenceCleanupPending))
            Stepper("Preview bar: \(bar)", value: $bar, in: 1...max(1, sequence.length / 16))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8)) {
                ForEach(0..<16, id: \.self) { index in
                    let pitch = barPitches[index]
                    Text(pitch.flatMap { try? MusicTheory.noteName(midi: $0) } ?? "—")
                        .font(.caption.monospaced())
                        .frame(maxWidth: .infinity, minHeight: 28)
                        .background(.quaternary, in: RoundedRectangle(cornerRadius: 5))
                        .accessibilityLabel("Step \(index + 1), \(pitch.map { String($0) } ?? "rest")")
                }
            }
            HStack {
                MIDIClipExportButton(filename: "TIHULU Generated Melody", title: "Export Full Preview MIDI (12-TET)") {
                    try GeneratedPreviewPlayback.clip(sequence)
                }
                Button("Copy Bar Pitches to Draft…") {
                    guard let transfer = GeneratedBarTransfer(sequence: sequence, bar: bar, draft: notes) else {
                        errorMessage = "Invalid bar or draft; nothing was changed."
                        return
                    }
                    pendingTransfer = transfer
                    confirmReplace = true
                }
                Button("Discard Preview") { preview = nil; bar = 1 }
            }
        }
    }

    private func generate() {
        var config = settings
        config.bpm = bpm
        do {
            let result = try MelodicPatternGenerator.generate(config)
            preview = result
            bar = 1
            errorMessage = ""
        } catch {
            errorMessage = "Generation failed; previous preview and draft unchanged: \(error)"
        }
    }

}
#endif
