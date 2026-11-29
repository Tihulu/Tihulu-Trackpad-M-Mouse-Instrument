#if os(macOS)
import SwiftUI
import Foundation
import NoSpeakerCore

struct ScaleWorkspacePanel: View {
    @EnvironmentObject private var studio: StudioController
    @AppStorage("screenPracticeMode.v1") private var mode: PracticeKeyMode = .free
    @AppStorage("screenPracticeOverrides.v1") private var overrides = ""
    @AppStorage("practiceScaleLibrary.v1") private var libraryData = Data()
    @State private var name = ""
    @State private var favoritesOnly = false
    @State private var searchText = ""
    @State private var includeExceptions = false
    @State private var exactKeys = false
    @State private var octave = 4
    @State private var status = ""
    @State private var pendingDelete: SavedPracticeScale?
    private let labels = ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]

    private var activeScale: CustomScale {
        if let scale = studio.chordBank.customScale { return scale }
        var scale = CustomScale()
        scale.name = studio.chordBank.scaleName
        scale.intervals = studio.chordBank.scale.intervals
        return scale
    }
    private var policy: PracticeKeyPolicy? {
        PracticeKeyPolicy(intervals: activeScale.intervals, root: studio.chordBank.root,
                          mode: mode, overrideToken: overrides)
    }
    private var entries: [SavedPracticeScale]? { PracticeScaleLibrary.decode(libraryData) }

    var body: some View {
        GroupBox("Scale workspace · Screen piano") {
            VStack(alignment: .leading, spacing: 8) {
                Text("\(activeScale.name) · Tonic \(labels[max(0, studio.chordBank.root) % 12])").font(.headline)
                Picker("Playing mode", selection: $mode) {
                    ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented)
                if let policy {
                    Picker("Unlock scope", selection: $exactKeys) {
                        Text("All octaves").tag(false)
                        Text("Single MIDI key").tag(true)
                    }.pickerStyle(.segmented)
                    if exactKeys {
                        Stepper("Octave C\(octave) · MIDI \((octave + 1) * 12)", value: $octave, in: -1...9)
                    }
                    let start = exactKeys ? (octave + 1) * 12 : 60
                    pianoMap(start: start, policy: policy)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 6)) {
                        ForEach(start..<min(start + 12, 128), id: \.self) { note in
                            noteTile(note, policy: policy)
                        }
                    }
                    Button("Clear manual unlocks") { overrides = "" }
                    Text("Click outside notes in Scale Lock. Single MIDI key overrides one key, including closing a key opened in All octaves. All octaves replaces individual overrides of that pitch class. Exceptions do not retune or edit the scale. The on-screen Touch Bar piano uses these settings; hardware MIDI, physical Touch Bar and other instruments are unchanged.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Divider()
                Text("My scales & favorites").font(.headline)
                if let entries {
                    HStack {
                        TextField("New scale name (optional)", text: $name)
                        Button("Save") { save(entries, favorite: false) }
                        Button("Save ★") { save(entries, favorite: true) }
                    }.disabled(entries.count >= PracticeScaleLibrary.limit)
                    Toggle("Include all-octave unlocks in new scale (12-TET for added degrees)", isOn: $includeExceptions)
                    Toggle("Favorites only", isOn: $favoritesOnly)
                    TextField("Search saved scales", text: $searchText)
                    let visible = entries.filter { (!favoritesOnly || $0.favorite) &&
                        (searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                         $0.scale.name.localizedCaseInsensitiveContains(searchText.trimmingCharacters(in: .whitespacesAndNewlines))) }
                        .sorted { lhs, rhs in
                            if lhs.favorite != rhs.favorite { return lhs.favorite && !rhs.favorite }
                            return lhs.scale.name.localizedStandardCompare(rhs.scale.name) == .orderedAscending
                        }
                    if visible.isEmpty { Text(!searchText.isEmpty ? "No matching scales." : favoritesOnly ? "No favorites yet." : "Apply a built-in, jazz or custom scale, then save it here.").font(.caption) }
                    ScrollView {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(visible) { entry in
                                HStack {
                                    Button {
                                        persist(entries.map { item in
                                            var next = item
                                            if next.id == entry.id { next.favorite.toggle() }
                                            return next
                                        })
                                    } label: { Image(systemName: entry.favorite ? "star.fill" : "star") }
                                    .accessibilityLabel(entry.favorite ? "Remove favorite" : "Add favorite")
                                    VStack(alignment: .leading) {
                                        Text(entry.scale.name)
                                        Text("\(labels[entry.root % 12]) · \(entry.scale.degreeCents.map(String.init).joined(separator: " · "))¢")
                                            .font(.caption2).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button("Apply") {
                                        var bank = studio.chordBank
                                        bank.root = entry.root; bank.customScale = entry.scale
                                        studio.updateChordBank(bank)
                                        status = studio.chordBank == bank ? "Scale applied." : "Not applied: stop active output or resolve cleanup."
                                    }.disabled(studio.chordArmed)
                                    Button(role: .destructive) { pendingDelete = entry } label: {
                                        Image(systemName: "trash")
                                    }.accessibilityLabel("Delete saved scale")
                                }
                            }
                        }
                    }.frame(maxHeight: 180)
                    Text("\(entries.count)/\(PracticeScaleLibrary.limit) local presets").font(.caption)
                } else {
                    Text("Stored scale library is invalid. It has not been overwritten.").foregroundStyle(.orange)
                }
                if !status.isEmpty { Text(status).font(.caption) }
            }.padding(6)
        }
        .alert("Delete saved scale?", isPresented: Binding(
            get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }
        )) {
            Button("Delete", role: .destructive) {
                if let id = pendingDelete?.id, let entries { persist(entries.filter { $0.id != id }) }
                pendingDelete = nil
            }
            Button("Cancel", role: .cancel) { pendingDelete = nil }
        }
    }

    private func pianoMap(start: Int, policy: PracticeKeyPolicy) -> some View {
        let white = [0,2,4,5,7,9,11]
        let black = [(1,1),(3,2),(6,4),(8,5),(10,6)]
        return GeometryReader { geo in
            let width = geo.size.width / 7
            ZStack(alignment: .topLeading) {
                ForEach(white.indices, id: \.self) { i in
                    pianoKey(start + white[i], policy: policy, black: false)
                        .frame(width: max(1, width - 2), height: 96)
                        .offset(x: CGFloat(i) * width + 1)
                }
                ForEach(black.indices, id: \.self) { i in
                    pianoKey(start + black[i].0, policy: policy, black: true)
                        .frame(width: width * 0.62, height: 59)
                        .offset(x: CGFloat(black[i].1) * width - width * 0.31)
                }
            }
        }.frame(height: 96)
    }

    private func pianoKey(_ note: Int, policy: PracticeKeyPolicy, black: Bool) -> some View {
        let member = policy.contains(note)
        let exception = (exactKeys ? policy.isException(note) : policy.isClassException(note)) && mode == .locked
        let playable = (0...127).contains(note) && (mode != .locked || member || exception)
        return Button {
            overrides = exactKeys ? policy.togglingExactException(note) : policy.togglingException(note)
        } label: {
            ZStack(alignment: .bottom) {
                RoundedRectangle(cornerRadius: 4)
                    .fill(member ? Color.green.opacity(black ? 0.8 : 0.4) :
                            exception ? Color.orange.opacity(0.8) : black ? Color(white: 0.16) : Color(white: 0.86))
                RoundedRectangle(cornerRadius: 4).strokeBorder(Color.secondary, lineWidth: 1)
                VStack(spacing: 2) {
                    Image(systemName: playable ? (member ? "checkmark" : "lock.open") : "lock")
                    Text(labels[note % 12]).font(.caption2)
                }.font(.caption2).foregroundStyle(black ? Color.white : Color.black).padding(.bottom, 4)
            }.opacity(playable ? 1 : 0.55)
        }.buttonStyle(.plain).disabled(note > 127 || member || mode != .locked)
            .accessibilityLabel("MIDI \(note), \(member ? "in scale" : "outside scale"), \(playable ? "playable" : "muted")")
    }

    private func noteTile(_ note: Int, policy: PracticeKeyPolicy) -> some View {
        let member = policy.contains(note)
        let exception = (exactKeys ? policy.isException(note) : policy.isClassException(note)) && mode == .locked
        let playable = mode != .locked || member || exception
        return Button {
            overrides = exactKeys ? policy.togglingExactException(note) : policy.togglingException(note)
        } label: {
            VStack(spacing: 3) {
                Text(labels[note % 12] + (exactKeys ? String(note / 12 - 1) : "")).font(.headline)
                Text(member ? "In scale" : (exception ? "Unlocked" : (playable ? "Outside · free" : "Muted"))).font(.caption2)
                Image(systemName: playable ? "lock.open" : "lock").font(.caption2)
                if exactKeys && policy.hasExactOverride(note) { Text("Key override").font(.caption2) }
            }.frame(maxWidth: .infinity).padding(5)
                .background(member ? Color.accentColor.opacity(0.22) : (exception ? Color.orange.opacity(0.2) : Color.secondary.opacity(0.1)),
                            in: RoundedRectangle(cornerRadius: 5))
        }.buttonStyle(.plain).disabled(member || mode != .locked)
            .accessibilityLabel("\(labels[note % 12]), \(member ? "in scale" : "outside scale"), \(playable ? "playable" : "muted")")
    }

    private func save(_ entries: [SavedPracticeScale], favorite: Bool) {
        var scale = activeScale
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { scale.name = trimmed }
        if includeExceptions, let policy {
            let extra = (60..<72).filter { policy.isClassException($0) }.map { ($0 - studio.chordBank.root + 144) % 12 }
            scale.intervals = Array(Set(scale.intervals + extra)).sorted()
        }
        guard scale.isValid else { status = "Invalid scale name or degrees."; return }
        let entry = SavedPracticeScale(scale: scale, root: studio.chordBank.root, favorite: favorite)
        if persist(entries + [entry]) { name = ""; status = "Saved locally." }
    }

    @discardableResult private func persist(_ entries: [SavedPracticeScale]) -> Bool {
        guard let data = PracticeScaleLibrary.encode(entries) else { status = "Scale library could not be saved."; return false }
        libraryData = data
        status = ""
        return true
    }
}
#endif
