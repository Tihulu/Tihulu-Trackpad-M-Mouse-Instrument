#if os(macOS)
import SwiftUI
import Foundation
import NoSpeakerCore

struct JazzScalePracticePanel: View {
    @EnvironmentObject private var studio: StudioController
    @State private var preset: JazzScalePreset = .dorian
    @State private var tonic = 60
    @State private var locked = true
    @State private var status = ""
    @AppStorage("practiceScaleLibrary.v1") private var libraryData = Data()
    private let labels = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]

    var body: some View {
        DisclosureGroup("Jazz scales · Practice") {
            VStack(alignment: .leading, spacing: 8) {
                Picker("Jazz scale", selection: $preset) {
                    ForEach(JazzScalePreset.allCases) { Text($0.title).tag($0) }
                }
                Picker("Tonic", selection: $tonic) {
                    ForEach(60..<72, id: \.self) { Text(labels[$0 % 12]).tag($0) }
                }
                Text(preset.practiceHint).font(.caption)
                Text("Degrees (semitones): " + preset.intervals.map(String.init).joined(separator: " · "))
                    .font(.caption.monospacedDigit())
                Toggle("Scale Lock · mute outside notes in preview", isOn: $locked)
                if let policy = PracticeKeyPolicy(intervals: preset.intervals,
                            root: tonic, mode: locked ? .locked : .highlight) {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 6)) {
                        ForEach(60..<72, id: \.self) { note in
                            let mapped = policy.contains(note)
                            VStack(spacing: 2) {
                                Text(labels[note % 12]).font(.headline)
                                Text(mapped ? "In scale" : (locked ? "Muted" : "Free")).font(.caption2)
                            }.frame(maxWidth: .infinity).padding(4)
                                .background(mapped ? Color.accentColor.opacity(0.22) : Color.secondary.opacity(0.09),
                                            in: RoundedRectangle(cornerRadius: 5))
                        }
                    }
                }
                Text("This grid is an offline guide. The existing USB keyboard map preview below can inspect actual note mapping; live USB filtering is not enabled here. Bebop passing tones are scale members, not rules for strong-beat chord tones.")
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
