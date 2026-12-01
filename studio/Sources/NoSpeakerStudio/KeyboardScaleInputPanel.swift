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
    @AppStorage("screenPracticeOverrides.v1") private var workspaceUnlocks = ""

    private var preparedFilter: PhysicalKeyboardScaleLock? {
        guard scale.isValid, !scale.isMicrotonal else { return nil }
        return PhysicalKeyboardScaleLock(intervals: scale.intervals, root: tonic, channel: channel - 1,
                                         overrideToken: useWorkspaceUnlocks ? workspaceUnlocks : "")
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
        GroupBox("Live USB MIDI scale lock · opt in") {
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
                    if scanned && sources.isEmpty {
                        Text("No MIDI inputs found. Connect your keyboard, then choose Find MIDI inputs again.")
                    }
                    Picker("Keyboard input", selection: $selected) {
                        Text("Choose one input").tag(nil as NativeKeyboardScaleHost.Source?)
                        ForEach(sources) { source in
                            Text("\(source.name) · ID \(source.id)").tag(Optional(source))
                        }
                    }
                    Stepper("Input and output channel \(channel)", value: $channel, in: 1...16)
                    Text("Receive only Tihulu Keyboard Scale Out on your instrument track. Routing the original keyboard there too will bypass the filter.")
                    if scale.isMicrotonal {
                        Text("Choose a standard 12-TET scale to enable live filtering.")
                    }
                    let filter = preparedFilter
                    Toggle("Use matching Scale workspace unlocks", isOn: $useWorkspaceUnlocks)
                        .disabled(filter == nil)
                    let permissions = filter.map(permissionSummary(for:)) ?? ""
                    if filter != nil {
                        Text("\(scaleName) · tonic MIDI \(tonic) · \(permissions)")
                    }
                    Toggle("All keys and the sustain pedal are released", isOn: $released)
                    Button("Start keyboard scale lock") {
                        guard let selected, let filter else { return }
                        host.start(source: selected, filter: filter, confirmedReleased: released,
                                   scaleDescription: "\(scaleName) · tonic MIDI \(tonic) · \(permissions) · frozen until Stop")
                        released = false
                    }.disabled(selected == nil || !released || filter == nil)
                }
                Text(host.status)
                if !host.inputUnavailable && !host.outputCleanupPending {
                    Text("Keep playing while switching pages. Stop the keyboard here or in Performance.").font(.caption)
                }
            }
        }
        .onChange(of: selected) { _ in released = false }
    }
}
#endif
