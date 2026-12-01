#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

struct KeyboardScaleInputPanel: View {
    let scale: CustomScale
    let tonic: Int
    let scaleName: String
    @ObservedObject private var host = NativeKeyboardScaleHost.shared
    @State private var sources: [NativeKeyboardScaleHost.Source] = []
    @State private var selected: NativeKeyboardScaleHost.Source?
    @State private var scanned = false
    @State private var released = false
    @State private var channel = 1
    @State private var useWorkspaceUnlocks = false
    @AppStorage("screenPracticeMode.v1") private var playingMode: PracticeKeyMode = .free
    @AppStorage("screenPracticeOverrides.v1") private var workspaceUnlocks = ""

    init(scale: CustomScale, tonic: Int, scaleName: String) {
        self.scale = scale
        self.tonic = tonic
        self.scaleName = scaleName
    }

    private var family = KeyboardFamilySettings()
    @State private var mpeReady = false
    private var root: Int { family.root(chord: tonic) }
    private var selectedScale: CustomScale { family.standardScale(chord: scale) }
    private var name: String {
        if family.family == .world { return family.world?.name ?? "Choose a tuning" }
        return family.family == .chordBank ? scaleName : selectedScale.name
    }
    private var worldLock: Bool { family.family == .world && playingMode == .locked }

    private var preparedFilter: PhysicalKeyboardScaleLock? {
        if family.family == .world {
            guard let preset = family.world else { return nil }
            return PhysicalKeyboardScaleLock(world: preset, root: root, channel: channel - 1, mode: playingMode)
        }
        return PhysicalKeyboardScaleLock(scale: selectedScale, root: root, channel: channel - 1, mode: playingMode,
                                        overrideToken: family.family == .chordBank && useWorkspaceUnlocks ? workspaceUnlocks : "")
    }

    private func sessionDescription(for filter: PhysicalKeyboardScaleLock) -> String {
        switch playingMode {
        case .free:
            return "Free · all notes at their original MIDI pitch"
        case .highlight:
            return "Highlight scale · \(name) · tonic MIDI \(root) · all notes at their original MIDI pitch"
        case .locked:
            if worldLock { return "World · \(name) · tonic MIDI \(root) · tuned MPE" }
            return "Scale lock · \(name) · tonic MIDI \(root) · \(permissionSummary(for: filter))"
        }
    }

    private func permissionSummary(for filter: PhysicalKeyboardScaleLock) -> String {
        guard family.family == .chordBank && useWorkspaceUnlocks else { return "outside notes muted" }
        let unlocked = (0...127).filter { note in
            if case .originalMIDI = filter.output(note) { return true }
            return false
        }
        guard !unlocked.isEmpty else { return "no matching unlocks · outside notes muted" }
        let first = unlocked.prefix(3).map { note in
            let name = (try? MusicTheory.noteName(midi: note)) ?? String(note)
            return "\(name) (MIDI \(note))"
        }.joined(separator: ", ")
        let remaining = unlocked.count - min(unlocked.count, 3)
        return "also allowed · " + first + (remaining > 0 ? " and \(remaining) more" : "")
    }

    var body: some View {
        GroupBox("Live USB MIDI keyboard") {
            VStack(alignment: .leading) {
                if let session = host.sessionID {
                    Button(host.outputCleanupPending ? "Retry Stop" : "Stop keyboard") { host.stop(session: session) }
                } else if !host.inputUnavailable {
                    KeyboardFamilyPicker(settings: family)
                    Button("Find MIDI inputs") {
                        sources = host.sources()
                        scanned = true
                        selected = nil
                        released = false
                    }
                    Picker("Keyboard input", selection: $selected) {
                        Text("Choose one input").tag(nil as NativeKeyboardScaleHost.Source?)
                        ForEach(sources) { source in
                            Text("\(source.name) · ID \(source.id)").tag(Optional(source))
                        }
                    }
                    Stepper("Keyboard input channel \(channel)", value: $channel, in: 1...16)
                    Picker("Keyboard playing mode", selection: $playingMode) {
                        ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                    let filter = preparedFilter
                    if worldLock {
                        if let filter {
                            Text(filter.map.layout == .allKeys
                                 ? "Adjacent keys play successive tuning degrees from the tonic."
                                 : "Play the highlighted keys. Each note uses the selected tuning’s cent offset.")
                        }
                        Button("Show World MIDI port in DAW") { host.prepareWorldOutput() }
                            .help("Make the port available before starting the keyboard.")
                        Toggle("My instrument receives Tihulu World Keyboard MPE Out in lower-zone MPE with ±2-semitone member bends.", isOn: $mpeReady)
                        Text("Use all member channels, with up to 15 sounding notes including sustain.").font(.caption)
                    } else {
                        Text("On the receiving track, select only Tihulu Keyboard Scale Out, channel \(channel).")
                    }
                    if playingMode != .free, let filter {
                        let map = family.family == .world ? family.world?.keyboardMap(root: root) : filter.map
                        if let map {
                            let start = root - root % 12
                            BasicPianoOctaveView(start: start, state: { note in
                                map.key(note)?.isMapped == true ? .member : (playingMode == .locked && !filter.permits(note) ? .muted : .free)
                            })
                            .accessibilityLabel("Scale keys in this octave")
                            .accessibilityValue((start..<(start + 12)).filter { map.key($0)?.isMapped == true }
                                .compactMap { try? MusicTheory.noteName(midi: $0) }.joined(separator: ", "))
                        }
                    }
                    if playingMode == .locked && family.family == .chordBank {
                        Toggle("Use matching Scale workspace unlocks", isOn: $useWorkspaceUnlocks)
                            .disabled(filter == nil)
                    }
                    let summary = filter.map(sessionDescription(for:)) ?? ""
                    if filter != nil { Text(summary) }
                    Toggle("All keys and the sustain pedal are released", isOn: $released)
                        .disabled(selected == nil || filter == nil)
                    if !scanned {
                        Text("Connect your keyboard, then choose Find MIDI inputs.")
                    } else if sources.isEmpty {
                        Text("No MIDI inputs found. Check the connection, then choose Find MIDI inputs again.")
                    } else if selected == nil {
                        Text("Choose your keyboard in Keyboard input.")
                    } else if filter == nil {
                        Text(worldLock ? "This reference has no repeating octave mapping. Choose a periodic tuning for Scale Lock, or use Free for the original MIDI pitches." : "This scale needs a tuned receiver. Free plays the original MIDI pitches.")
                    } else if worldLock && !mpeReady {
                        Text("Confirm the MPE receiver settings above to enable Start.")
                    } else if !released {
                        Text("Release all keys and the sustain pedal, then confirm above to enable Start.")
                    }
                    Button("Start keyboard") {
                        guard let selected, let filter else { return }
                        host.start(source: selected, filter: filter, confirmedReleased: released,
                                   scaleDescription: "\(summary) · frozen until Stop")
                        released = false
                    }.disabled(selected == nil || !released || filter == nil || (worldLock && !mpeReady))
                }
                Text(host.status)
                if host.sessionID != nil && !host.inputUnavailable && !host.outputCleanupPending {
                    Text("Keep playing while switching pages. Stop the keyboard here or in Performance.").font(.caption)
                }
            }
        }
        .onChange(of: selected) { _ in released = false }
        .onChange(of: channel) { _ in released = false }
        .onChange(of: family.family) { _ in released = false; mpeReady = false }
        .onChange(of: worldLock) { _ in mpeReady = false }
    }
}
#endif
