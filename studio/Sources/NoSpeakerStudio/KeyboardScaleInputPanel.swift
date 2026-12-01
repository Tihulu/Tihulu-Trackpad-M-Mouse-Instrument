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
    @State private var ownedSession: UUID?
    @State private var armedMap = ""

    var body: some View {
        GroupBox("Live USB MIDI scale lock · opt in") {
            VStack(alignment: .leading) {
                Button("Find MIDI inputs") {
                    sources = host.sources()
                    scanned = true
                    selected = nil
                    released = false
                }.disabled(host.occupied)
                if scanned && sources.isEmpty {
                    Text("No MIDI inputs found. Connect your keyboard, then choose Find MIDI inputs again.")
                }
                Picker("Keyboard input", selection: $selected) {
                    Text("Choose one input").tag(nil as NativeKeyboardScaleHost.Source?)
                    ForEach(sources) { source in
                        Text("\(source.name) · ID \(source.id)").tag(Optional(source))
                    }
                }.disabled(host.occupied)
                Stepper("Input and output channel \(channel)", value: $channel, in: 1...16)
                    .disabled(host.occupied)
                Text("Receive only Tihulu Keyboard Scale Out on your instrument track. Routing the original keyboard there too will bypass the filter.")
                if scale.isMicrotonal {
                    Text("Choose a standard 12-TET scale to enable live filtering.")
                }
                Text(host.occupied ? armedMap : "\(scaleName) · tonic MIDI \(tonic) · outside notes muted")
                Toggle("All keys and the sustain pedal are released", isOn: $released)
                    .disabled(host.occupied)
                HStack {
                    Button("Start keyboard scale lock") {
                        guard let selected, let filter = PhysicalKeyboardScaleLock(intervals: scale.intervals, root: tonic, channel: channel - 1) else { return }
                        armedMap = "\(scaleName) · tonic MIDI \(tonic) · channel \(channel) · frozen until Stop"
                        host.start(source: selected, filter: filter, confirmedReleased: released)
                        ownedSession = host.sessionID
                        released = false
                    }.disabled(host.occupied || selected == nil || !released || !scale.isValid || scale.isMicrotonal)
                    Button("Stop keyboard") { host.stop() }.disabled(!host.occupied)
                }
                Text(host.status)
                Text("Leaving this panel stops the keyboard. You can switch to your DAW while this panel stays open.").font(.caption)
            }
        }
        .onChange(of: selected) { _ in released = false }
        .onDisappear {
            if let ownedSession { host.stop(session: ownedSession) }
            ownedSession = nil
        }
    }
}
#endif
