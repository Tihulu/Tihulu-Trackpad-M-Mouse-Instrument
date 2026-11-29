#if os(macOS)
import SwiftUI
import AppKit
import UniformTypeIdentifiers
import NoSpeakerCore
import NoSpeakerMac

/// Read-only preview; no touch monitor, MIDI source, draft or playback owner.
struct ReadySongImportPanel: View {
    @State private var parsed: ParsedMIDIFile?
    @State private var filename = ""
    @State private var sourceChannel = 0
    @State private var outputChannel = 0
    @State private var loading = false
    @State private var token = UUID()
    @State private var message = ""

    private var channels: [Int] {
        Array(Set(parsed?.notes.map(\.channel) ?? [])).filter { (0...15).contains($0) }.sorted()
    }

    var body: some View {
        DisclosureGroup("Ready Songs · Import Preview") {
            VStack(alignment: .leading, spacing: 10) {
                Text("Preview a user-provided monophonic MIDI melody. Trackpad playback is not enabled in this build. No MIDI is sent and the Note Sequencer draft is unchanged.")
                    .font(.caption).foregroundStyle(.secondary)
                Button("Choose MIDI File…") { choose() }.disabled(loading)
                if loading { ProgressView("Reading MIDI…").controlSize(.small) }
                if !message.isEmpty { Text(message).font(.caption).foregroundStyle(.orange) }
                if let parsed {
                    Text(filename).font(.headline).lineLimit(1)
                    if channels.isEmpty {
                        Text("No completed notes found.").font(.caption)
                    } else {
                        HStack {
                            Picker("Source channel", selection: $sourceChannel) {
                                ForEach(channels, id: \.self) { Text("\($0 + 1)").tag($0) }
                            }
                            Picker("Output channel (preview only)", selection: $outputChannel) {
                                ForEach(0..<16, id: \.self) { Text("\($0 + 1)").tag($0) }
                            }
                        }
                        phrasePreview(parsed)
                    }
                }
            }.padding(.top, 8)
        }
        .onDisappear { token = UUID(); loading = false }
    }

    @ViewBuilder private func phrasePreview(_ parsed: ParsedMIDIFile) -> some View {
        if let phrase = try? TrackpadSongMIDIImport.phrase(parsed: parsed, sourceChannel: sourceChannel, outputChannel: outputChannel) {
            Text("\(phrase.notes.count) notes · source timing omitted · output channel \(phrase.channel + 1)")
                .font(.caption)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 8)) {
                ForEach(0..<min(32, phrase.notes.count), id: \.self) { index in
                    let note = phrase.notes[index]
                    VStack {
                        Text("\(index + 1)").font(.caption2)
                        Text((try? MusicTheory.noteName(midi: note.pitch)) ?? "\(note.pitch)").font(.caption.monospaced())
                        Text("v\(note.velocity)").font(.caption2)
                    }.frame(maxWidth: .infinity)
                }
            }
            if phrase.notes.count > 32 { Text("First 32 notes shown.").font(.caption) }
        } else {
            Text("This channel cannot be imported as a monophonic phrase. Choose another channel or edit the MIDI file (no chords, overlaps, or more than 4096 notes).")
                .font(.caption).foregroundStyle(.orange)
        }
    }

    private func choose() {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        if let type = UTType(filenameExtension: "mid") { panel.allowedContentTypes = [type] }
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let next = UUID()
        token = next
        loading = true
        message = ""
        Task { @MainActor in
            defer { if token == next { loading = false } }
            do {
                let result = try await Task.detached(priority: .utility) { try ReadySongMIDIFile.load(url) }.value
                guard token == next else { return }
                parsed = result
                filename = url.lastPathComponent
                sourceChannel = channels.first ?? 0
            } catch {
                guard token == next else { return }
                message = "Import failed; previous preview unchanged: \(error)"
            }
        }
    }
}
#endif
