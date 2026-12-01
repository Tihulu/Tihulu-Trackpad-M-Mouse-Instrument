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
                    Text("\(scaleName) · tonic MIDI \(tonic) · outside notes muted")
                    Toggle("All keys and the sustain pedal are released", isOn: $released)
                    Button("Start keyboard scale lock") {
                        guard let selected, let filter = PhysicalKeyboardScaleLock(intervals: scale.intervals, root: tonic, channel: channel - 1) else { return }
                        host.start(source: selected, filter: filter, confirmedReleased: released,
                                   scaleDescription: "\(scaleName) · tonic MIDI \(tonic) · frozen until Stop")
                        released = false
                    }.disabled(selected == nil || !released || !scale.isValid || scale.isMicrotonal)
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
