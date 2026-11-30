#if os(macOS)
import SwiftUI
import NoSpeakerCore

/// Offline generation; explicit MIDI preview uses the existing sequencer owner.
struct MelodicGeneratorPanel: View {
    @EnvironmentObject private var studio: StudioController
    @Environment(\.studioInterfaceDensity) private var interfaceDensity
    @Binding var notes: [Int?]
    let bpm: Double
    @State private var regularSettings = MelodicPatternGenerator.Configuration()
    @State private var acidSettings: MelodicPatternGenerator.Configuration = {
        var preset = MelodicPatternGenerator.Configuration()
        preset.genre = .houseTechno
        return preset
    }()

    private var settings: Binding<MelodicPatternGenerator.Configuration> {
        acidBass ? $acidSettings : $regularSettings
    }

    private struct Preview {
        let sequence: NoteSequence
        let clip: MIDIClip
        let acidBass: Bool
        let slideCount: Int
    }

    @State private var preview: Preview?
    @State private var acidBass = false
    @State private var acidSlide = false
    @State private var bar = 1
    @State private var errorMessage = ""
    @State private var confirmReplace = false
    @State private var loopPreview = false
    @State private var pendingTransfer: GeneratedBarTransfer?

    private let names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]

    var body: some View {
        DisclosureGroup("Bass & Solo Generator · Offline") {
            VStack(alignment: .leading, spacing: 12) {
                Toggle("Acid Bass Preset", isOn: $acidBass)
                if acidBass {
                    Text("Uses its own generator settings and accents the first played note in each bar. Route TIHULU Sequencer to your bass instrument on Standard MIDI channel 1.")
                        .font(.caption).foregroundStyle(.secondary)
                    if interfaceDensity == .pro {
                        Toggle("Slide on the Last Adjacent Rising Pair per Bar", isOn: $acidSlide)
                        Text("Slide briefly overlaps two different notes. Repeated notes retrigger and rests still separate notes.")
                            .font(.caption).foregroundStyle(.secondary)
                    } else if acidSlide {
                        Text("Slide is enabled for the next preview. Change it in Pro.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                HStack {
                    Picker("Role", selection: settings.role) {
                        ForEach(MelodicPatternGenerator.Role.allCases, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                    }.pickerStyle(.segmented)
                    .disabled(acidBass)
                    Picker("Genre", selection: settings.genre) {
                        ForEach(MelodicPatternGenerator.Genre.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                }
                HStack {
                    Picker("Key", selection: settings.root) {
                        ForEach(names.indices, id: \.self) { Text(names[$0]).tag($0) }
                    }
                    Picker("Scale (12-TET)", selection: settings.scale) {
                        ForEach(MelodicPatternGenerator.Scale.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                    Stepper("Bars: \(settings.bars.wrappedValue)", value: settings.bars, in: 1...16)
                }
                HStack {
                    Stepper("Low MIDI: \(settings.low.wrappedValue)", value: settings.low, in: 0...127)
                    Stepper("High MIDI: \(settings.high.wrappedValue)", value: settings.high, in: 0...127)
                }
                HStack {
                    Stepper("Complexity: \(settings.complexity.wrappedValue)%", value: settings.complexity, in: 0...100, step: 5)
                    Stepper("Density: \(settings.density.wrappedValue)%", value: settings.density, in: 0...100, step: 5)
                }
                HStack {
                    Stepper("Syncopation: \(settings.syncopation.wrappedValue)%", value: settings.syncopation, in: 0...100, step: 5)
                    Stepper("Variation: \(settings.variation.wrappedValue)%", value: settings.variation, in: 0...100, step: 5)
                }
                HStack {
                    Slider(value: settings.gate, in: 0.05...1) { Text("Gate") }
                    Slider(value: settings.velocity, in: 0.01...1) { Text("Velocity") }
                }
                HStack {
                    Text("Seed: \(settings.seed.wrappedValue)").font(.caption.monospaced())
                    Button("Randomize Seed") { settings.seed.wrappedValue = UInt64.random(in: UInt64.min...UInt64.max) }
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
        .onChange(of: regularSettings.role) { role in
            regularSettings.low = role == .bass ? 36 : 60
            regularSettings.high = role == .bass ? 60 : 96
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

    private func previewControls(_ preview: Preview) -> some View {
        let sequence = preview.sequence
        let barPitches = GeneratedBarTransfer.pitches(sequence: sequence, bar: bar) ?? Array<Int?>(repeating: nil, count: 16)
        let ticksPerStep = MIDIClip.ppq / 4
        let barStart = (bar - 1) * 16 * ticksPerStep
        let frozenNotes = preview.clip.notes
        let barNotes = Dictionary(uniqueKeysWithValues: frozenNotes.indices.compactMap { index -> (Int, Int)? in
            let relativeTick = frozenNotes[index].start - barStart
            guard (0..<(16 * ticksPerStep)).contains(relativeTick) else { return nil }
            return (relativeTick / ticksPerStep, index)
        })
        return VStack(alignment: .leading, spacing: 8) {
            Text("Frozen preview · \(sequence.length / 16) bars · \(sequence.steps.count) notes · \(sequence.bpm, specifier: "%.1f") BPM")
                .font(.callout.monospacedDigit())
            if preview.acidBass {
                Text("Acid Bass · \(preview.slideCount) slide overlaps · Standard MIDI channel 1")
                    .font(.caption).foregroundStyle(.secondary)
            }
            DisclosureGroup("Vocal Editor Handoff") {
                Text("Export one note at a time for OpenUtau. Assign the singer, lyrics and phonemizer in the editor.")
                    .font(.caption).foregroundStyle(.secondary)
                MIDIClipExportButton(filename: "TIHULU Vocal Melody", title: "Export Vocal Melody MIDI…", makeData: {
                    try VocalMelodyExport.encode(preview.clip)
                })
            }
            Text("Settings changes affect the next generation, not this preview.")
                .font(.caption).foregroundStyle(.secondary)
            Text("Full preview MIDI is a 12-TET take on TIHULU Sequencer. Loop is off by default; changes affect the next start only. It preserves generated tempo, velocity and gate; no draft edits or groove are applied. Use the existing Sequencer MIDI Stop control to stop it. The manual grid has no position marker for this take.")
                .font(.caption).foregroundStyle(.secondary)
            Toggle("Loop Full Preview", isOn: $loopPreview)
                .disabled(studio.sequenceRunning)
            Button("Play Full Preview MIDI (12-TET)") {
                guard let midiOnly = MusicalOutput.allCases.first(where: { $0.sendsMIDI && !$0.sendsHaptics }) else { return }
                studio.startLiveSequence(output: midiOnly, loop: loopPreview) {
                    preview.clip
                }
            }.disabled(!studio.sequencerDisplay.value.permitsMIDIStart(running: studio.sequenceRunning, cleanupPending: studio.sequenceCleanupPending))
            Stepper("Preview bar: \(bar)", value: $bar, in: 1...max(1, sequence.length / 16))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8)) {
                ForEach(0..<16, id: \.self) { index in
                    let pitch = barPitches[index]
                    let noteIndex = barNotes[index]
                    let accent = preview.acidBass && (noteIndex.map { frozenNotes[$0].velocity >= 100 } ?? false)
                    let slide = preview.acidBass && (noteIndex.map { noteIndex in
                        let note = frozenNotes[noteIndex]
                        return noteIndex + 1 < frozenNotes.count && note.start + note.duration > frozenNotes[noteIndex + 1].start
                    } ?? false)
                    let noteName = pitch.flatMap { try? MusicTheory.noteName(midi: $0) }
                    previewStep(index + 1, noteName: noteName, accent: accent, slide: slide)
                }
            }
            HStack {
                MIDIClipExportButton(filename: "TIHULU Generated Melody", title: "Export Full Preview MIDI (12-TET)") {
                    preview.clip
                }
                Button("Copy Bar Pitches to Draft…") {
                    guard let transfer = GeneratedBarTransfer(sequence: sequence, bar: bar, draft: notes) else {
                        errorMessage = "Invalid bar or draft; nothing was changed."
                        return
                    }
                    pendingTransfer = transfer
                    confirmReplace = true
                }
                Button("Discard Preview") { self.preview = nil; bar = 1 }
            }
        }
    }

    private func previewStep(_ step: Int, noteName: String?, accent: Bool, slide: Bool) -> some View {
        var label = "Step \(step), \(noteName ?? "rest")"
        if accent { label += ", accent" }
        if slide { label += ", slide to next note" }
        return VStack(spacing: 2) {
            Text(noteName ?? "—")
            if accent { Text("Accent") }
            if slide { Text("Slide") }
        }
        .font(.caption.monospaced())
        .frame(maxWidth: .infinity, minHeight: 28)
        .padding(.vertical, 2)
        .background(.quaternary, in: RoundedRectangle(cornerRadius: 5))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label))
    }

    private func generate() {
        var config = settings.wrappedValue
        config.bpm = bpm
        do {
            let result = try MelodicPatternGenerator.generate(config)
            let rendered = try acidBass
                ? GeneratedPreviewPlayback.acidBassClip(result, slide: acidSlide)
                : GeneratedPreviewPlayback.clip(result)
            let slideCount = zip(rendered.notes, rendered.notes.dropFirst()).filter { pair in
                pair.0.start + pair.0.duration > pair.1.start
            }.count
            preview = Preview(sequence: result, clip: rendered, acidBass: acidBass, slideCount: slideCount)
            bar = 1
            errorMessage = ""
        } catch {
            errorMessage = "Generation failed; previous preview and draft unchanged: \(error)"
        }
    }

}
#endif
