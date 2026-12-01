#if os(macOS)
import SwiftUI
import Foundation
import NoSpeakerCore

struct JazzScalePracticePanel: View {
    @EnvironmentObject private var studio: StudioController
    let keyboard: KeyboardFamilySettings
    private var preset: JazzScalePreset { keyboard.jazz }
    private var tonic: Int { keyboard.jazzRoot }
    @State private var locked = true
    @State private var status = ""
    @AppStorage("practiceScaleLibrary.v1") private var libraryData = Data()


    var body: some View {
        DisclosureGroup("Jazz practice & favorites") {
            VStack(alignment: .leading, spacing: 8) {
                Text(preset.practiceHint).font(.caption)
                Text("Degrees (semitones): " + preset.intervals.map(String.init).joined(separator: " · "))
                    .font(.caption.monospacedDigit())
                Toggle("Scale Lock · mute outside notes in preview", isOn: $locked)
                if let policy = PracticeKeyPolicy(intervals: preset.intervals,
                            root: tonic, mode: locked ? .locked : .highlight) {
                    BasicPianoOctaveView(start: tonic - tonic % 12, state: { note in
                        policy.contains(note) ? .member : (locked ? .muted : .free)
                    })
                }
                Text("This practice keyboard shows the selected scale. Bebop passing tones are included.")
                    .font(.caption).foregroundStyle(.secondary)
                Button {
                    toggleFavorite()
                } label: {
                    Label(isFavorite ? "Remove from favorites" : "Favorite this jazz scale & tonic", systemImage: isFavorite ? "star.fill" : "star")
                }
                Button("Apply Jazz Scale & Tonic to Chord Bank") {
                    var bank = studio.chordBank
                    bank.root = tonic
                    bank.customScale = preset.scale
                    studio.updateChordBank(bank)
                    status = studio.chordBank == bank ? "Applied. Copy the chord-bank scale from fretted Touch Instrument if desired." : "Scale not applied: stop active chord output or resolve cleanup first."
                }.disabled(studio.chordArmed)
                if !status.isEmpty { Text(status).font(.caption) }
            }.padding(.vertical, 4)
        }
    }
    private var isFavorite: Bool {
        PracticeScaleLibrary.decode(libraryData)?.contains { $0.scale == preset.scale && $0.root == tonic && $0.favorite } == true
    }
    private func toggleFavorite() {
        guard var entries = PracticeScaleLibrary.decode(libraryData) else {
            status = "Invalid saved library; not overwritten."; return
        }
        if isFavorite {
            for i in entries.indices where entries[i].scale == preset.scale && entries[i].root == tonic {
                entries[i].favorite = false
            }
        } else if let i = entries.firstIndex(where: { $0.scale == preset.scale && $0.root == tonic }) {
            entries[i].favorite = true
        } else {
            entries.append(SavedPracticeScale(scale: preset.scale, root: tonic, favorite: true))
        }
        guard let data = PracticeScaleLibrary.encode(entries) else {
            status = "Library is full or invalid."; return
        }
        libraryData = data
        status = "Favorites updated."
    }
}
#endif
