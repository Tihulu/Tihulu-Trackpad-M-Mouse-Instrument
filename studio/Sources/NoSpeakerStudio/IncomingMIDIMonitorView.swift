#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// Refresh only the visible meter. The MIDI bridge owns every musical edge.
struct IncomingMIDIMonitorView: View {
    @EnvironmentObject private var studio: StudioController
    let compact: Bool
    @State private var notes: [ActiveMIDINote] = []
    @State private var last = "No notes received"

    var body: some View {
        Group {
            if compact {
                Text("Last MIDI input · \(last)").font(.caption.monospaced())
            } else if notes.isEmpty {
                Text(studio.midiRunning ? "Play a note on your connected MIDI keyboard." : "Start the MIDI Bridge or MIDI Helper to see incoming notes.")
                    .foregroundStyle(.secondary)
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 80))], alignment: .leading) {
                    ForEach(notes) { note in
                        VStack(alignment: .leading) {
                            Text((try? MusicTheory.noteName(midi: note.note)) ?? "MIDI \(note.note)").bold()
                            Text("Ch \(note.channel + 1) · V\(note.velocity)").font(.caption)
                        }.accessibilityElement(children: .combine)
                    }
                }
            }
        }
        .task(id: studio.midiRunning) {
            notes = []
            last = "No notes received"
            guard studio.midiRunning else { return }
            var revision: UInt64?
            while !Task.isCancelled {
                if let snapshot = studio.midiDisplaySnapshot(since: revision) {
                    revision = snapshot.revision
                    if compact, let message = snapshot.last {
                        last = "Ch \(message.channel + 1) · Note \(message.note) · Velocity \(message.velocity) · \(message.isNoteOn ? "On" : "Off")"
                    } else if !compact {
                        notes = snapshot.notes.map { .init(channel: $0.channel, note: $0.note, velocity: $0.velocity) }
                    }
                }
                do { try await Task.sleep(for: .milliseconds(80)) } catch { return }
            }
        }
    }
}
#endif
