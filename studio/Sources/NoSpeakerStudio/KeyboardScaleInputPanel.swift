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

    private var preparedFilter: PhysicalKeyboardScaleLock? {
        PhysicalKeyboardScaleLock(scale: scale, root: tonic, channel: channel - 1, mode: playingMode,
                                  overrideToken: useWorkspaceUnlocks ? workspaceUnlocks : "")
    }

    private func sessionDescription(for filter: PhysicalKeyboardScaleLock) -> String {
        switch playingMode {
        case .free:
            return "Free · all notes at their original MIDI pitch"
        case .highlight:
            return "Highlight scale · \(scaleName) · tonic MIDI \(tonic) · all notes at their original MIDI pitch"
        case .locked:
            return "Scale lock · \(scaleName) · tonic MIDI \(tonic) · \(permissionSummary(for: filter))"
        }
    }

    private func permissionSummary(for filter: PhysicalKeyboardScaleLock) -> String {
        guard useWorkspaceUnlocks else { return "outside notes muted" }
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
                    Stepper("Input and output channel \(channel)", value: $channel, in: 1...16)
                    Text("Select Tihulu Keyboard Scale Out as the only MIDI input on your receiving track.")
                    Picker("Keyboard playing mode", selection: $playingMode) {
                        ForEach(PracticeKeyMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                    let filter = preparedFilter
                    if playingMode == .locked {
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
                        Text("Scale Lock requires a valid 12-TET scale. Free plays the original MIDI pitches.")
                    } else if !released {
                        Text("Release all keys and the sustain pedal, then confirm above to enable Start.")
                    }
                    Button("Start keyboard") {
                        guard let selected, let filter else { return }
                        host.start(source: selected, filter: filter, confirmedReleased: released,
                                   scaleDescription: "\(summary) · frozen until Stop")
                        released = false
                    }.disabled(selected == nil || !released || filter == nil)
                }
                Text(host.status)
                if host.sessionID != nil && !host.inputUnavailable && !host.outputCleanupPending {
                    Text("Keep playing while switching pages. Stop the keyboard here or in Performance.").font(.caption)
                }
            }
        }
        .onChange(of: selected) { _ in released = false }
        .onChange(of: channel) { _ in released = false }
    }
}
#endif
