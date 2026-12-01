#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

struct KeyboardScaleInputPanel: View {
    let scale: CustomScale
    let tonic: Int
    let scaleName: String
    @ObservedObject private var host: NativeKeyboardScaleHost
    @State private var sources: [NativeKeyboardScaleHost.Source] = []
    @State private var selected: NativeKeyboardScaleHost.Source?
    @State private var scanned = false
    @State private var released = false
    @State private var channel = 1
    @State private var useWorkspaceUnlocks = false
    @AppStorage("screenPracticeMode.v1") private var playingMode: PracticeKeyMode = .free
    @AppStorage("screenPracticeOverrides.v1") private var workspaceUnlocks = ""

    @MainActor init(scale: CustomScale, tonic: Int, scaleName: String, host: NativeKeyboardScaleHost = .shared) {
        self.host = host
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
        VStack(alignment: .leading, spacing: 12) {
            if let session = host.sessionID {
                GroupBox("Keyboard session") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(host.status)
                        Button(host.outputCleanupPending ? "Retry Stop" : "Stop keyboard") {
                            host.stop(session: session)
                        }
                        if !host.outputCleanupPending && !host.inputUnavailable {
                            Text("You can switch pages while playing. Stop the keyboard to change its scale.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        if let filter = host.activeFilter { scaleKeys(filter) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            } else if host.inputUnavailable {
                Text(host.status)
            }
            KeyboardFamilyPicker(settings: family)
                .disabled(host.sessionID != nil || host.inputUnavailable)
            if host.sessionID == nil && !host.inputUnavailable {
                if family.family == .chordBank {
                    Text("Current chord bank: \(name) · tonic MIDI \(root)")
                        .font(.subheadline)
                }
                keyboardSetup
                if family.family == .jazz {
                    JazzScalePracticePanel(keyboard: family)
                }
            }
        }
        .onChange(of: selected) { _ in released = false }
        .onChange(of: channel) { _ in released = false }
        .onChange(of: family.family) { _ in released = false; mpeReady = false }
        .onChange(of: worldLock) { _ in mpeReady = false }
    }

    private var keyboardSetup: some View {
        let filter = preparedFilter
        return GroupBox("Play a MIDI keyboard") {
            VStack(alignment: .leading, spacing: 8) {
                Picker("Playing mode", selection: $playingMode) {
                    ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.pickerStyle(.segmented)
                if let filter {
                    if family.family == .world && playingMode != .locked {
                        Text(playingMode == .free
                             ? "Free plays the original pitches. Choose Scale lock to play this World tuning on your keyboard."
                             : "Highlight shows the scale while playing the original pitches. Choose Scale lock for tuned output.")
                            .font(.caption).foregroundStyle(.secondary)
                    } else {
                        Text(sessionDescription(for: filter)).font(.caption).foregroundStyle(.secondary)
                    }
                }
                HStack {
                    Button(scanned ? "Refresh inputs" : "Find MIDI inputs") {
                        sources = host.sources()
                        scanned = true
                        if !sources.contains(where: { $0 == selected }) { selected = nil }
                        released = false
                    }
                    if !sources.isEmpty {
                        Picker("Keyboard input", selection: $selected) {
                            Text("Choose your keyboard").tag(nil as NativeKeyboardScaleHost.Source?)
                            ForEach(sources) { source in
                                let duplicate = sources.contains { $0.id != source.id && $0.name == source.name }
                                Text(duplicate ? "\(source.name) · ID \(source.id)" : source.name).tag(Optional(source))
                            }
                        }
                    }
                }
                if !scanned {
                    Text("Connect your keyboard, then choose Find MIDI inputs.").font(.caption)
                } else if sources.isEmpty {
                    Text("No MIDI inputs found. Connect a keyboard and refresh inputs.").font(.caption)
                } else if selected == nil {
                    Text("Choose the input that carries your keyboard notes.").font(.caption)
                }
                if filter == nil {
                    Text(worldLock ? "This reference has no repeating keyboard mapping. Choose a repeating World tuning for Scale lock, or choose Free." : "This scale needs a tuned receiver. Choose Free to play the original pitches.")
                } else if worldLock {
                    worldReceiver
                } else if selected != nil {
                    Text("DAW input: Tihulu Keyboard Scale Out · channel \(channel)").font(.caption)
                }

                if selected != nil {
                    Toggle("All keys and the sustain pedal are released", isOn: $released)
                        .disabled(filter == nil)
                }
                Button("Start keyboard") {
                    guard let selected, let filter else { return }
                    host.start(source: selected, filter: filter, confirmedReleased: released,
                               scaleDescription: "\(sessionDescription(for: filter)) · frozen until Stop")
                    released = false
                }
                .buttonStyle(.borderedProminent)
                .disabled(selected == nil || !released || filter == nil || (worldLock && !mpeReady))

                if host.status != "Stopped" { Text(host.status).font(.caption) }

                if let filter { scaleKeys(filter) }
                DisclosureGroup("MIDI channel & key mapping") {
                    VStack(alignment: .leading, spacing: 8) {
                        Stepper("Keyboard input channel \(channel)", value: $channel, in: 1...16)
                        if playingMode == .locked && family.family == .chordBank {
                            Toggle("Use matching Scale workspace unlocks", isOn: $useWorkspaceUnlocks)
                                .disabled(filter == nil)
                        }
                        if !worldLock {
                            Text("On the receiving track, select only Tihulu Keyboard Scale Out, channel \(channel).")
                                .font(.caption)
                        }
                    }.padding(.top, 4)
                }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(4)
        }
    }

    private var worldReceiver: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button("Show World MIDI port in DAW") { host.prepareWorldOutput() }
            Toggle("My instrument receives Tihulu World Keyboard MPE Out in lower-zone MPE with ±2-semitone member bends.", isOn: $mpeReady)
                .fixedSize(horizontal: false, vertical: true)
            Text("Use all member channels, with up to 15 sounding notes including sustain.").font(.caption)
        }
    }

    @ViewBuilder private func scaleKeys(_ filter: PhysicalKeyboardScaleLock) -> some View {
        let root = filter.map.inputRoot
        let start = root - root % 12
        if filter.usesWorldMPE {
            Text(filter.map.layout == .allKeys
                 ? "Adjacent keys play successive tuning degrees from the tonic."
                 : "Highlighted keys play the selected tuning’s cent offsets.").font(.caption)
        } else if filter.mode == .highlight && filter.guideMap == nil {
            Text("This reference has no repeating keyboard map. All keys play their original pitches.").font(.caption)
        }
        BasicPianoOctaveView(start: start, state: { note in
            .init(filter.guideDisposition(note))
        })
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Scale keys in this octave")
        .accessibilityValue(pianoSummary(filter, start: start))
    }

    private func pianoSummary(_ filter: PhysicalKeyboardScaleLock, start: Int) -> String {
        if filter.mode == .free || filter.guideMap == nil { return "All keys play their original pitches." }
        let notes = start..<min(start + 12, 128)
        func names(_ disposition: PracticeKeyDisposition) -> String {
            notes.filter { filter.guideDisposition($0) == disposition }
                .compactMap { try? MusicTheory.noteName(midi: $0) }.joined(separator: ", ")
        }
        let members = names(.member)
        let unlocks = names(.manualUnlock)
        return unlocks.isEmpty ? members : "\(members). Manually unlocked: \(unlocks)."
    }
}
#endif
