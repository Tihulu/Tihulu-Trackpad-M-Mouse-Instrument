#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

@MainActor
final class PocketRoomDAW: ObservableObject {
    let output = PocketSystemMIDI()
    @Published private(set) var destination = ""
    @Published private(set) var channel = 1
    @Published private(set) var status = ""
    private var test: Task<Void,Never>?
    private var testActive = false

    func select(_ id: String, channel next: Int) {
        guard id != destination || next != channel else { return }
        stop()
        destination = id
        channel = next
        status = ""
    }
    func mirror(_ command: SensorCommand) {
        guard !destination.isEmpty, var bytes = CustomSurfaceMIDIMessage.bytes(for:command) else { return }
        bytes[0] = (bytes[0] & 0xf0) | UInt8(channel-1)
        if !output.send(bytes,to:destination) { status = "Selected output unavailable" }
    }
    func testNote() {
        guard !destination.isEmpty else { return }
        endTest()
        guard output.send([0x90 | UInt8(channel-1),60,88],to:destination) else {
            status = "Selected output unavailable"; return
        }
        testActive = true
        status = "Sending test note"
        test = Task { @MainActor [weak self] in
            do { try await Task.sleep(for:.milliseconds(220)) } catch { return }
            self?.endTest()
        }
    }
    private func endTest() {
        test?.cancel(); test = nil
        guard testActive else { return }
        testActive = false
        status = output.send([0x80 | UInt8(channel-1),60,0],to:destination) ? "Test note released" : "Selected output unavailable"
    }
    func stop() { endTest(); output.close() }
}

@MainActor
struct PocketDAWPanel: View {
    @ObservedObject var route: PocketRoomDAW
    @ObservedObject private var output: PocketSystemMIDI
    let language: String
    init(route: PocketRoomDAW, language: String) {
        self.route = route; self.output = route.output; self.language = language
    }
    func t(_ text: String) -> String { macStudioText(text,language:language) }
    var body: some View {
        VStack(alignment:.leading,spacing:9) {
            Text(t("To connect to this Mac, advertise MIDI on the phone or controller and click Connect in Bluetooth MIDI Setup. To let the other device connect to this Mac, click Advertise on the Mac. Once paired, MIDI works in both directions."))
                .font(.callout)
            HStack {
                Button(t("Open Bluetooth MIDI Setup")) { PocketBluetoothSetup.open() }
                Button(t("Refresh outputs")) { output.refresh() }
            }
            Picker(t("Pocket MIDI destination"),selection:Binding(get:{route.destination},set:{route.select($0,channel:route.channel)})) {
                Text(t("Use existing Logic / DAW input only")).tag("")
                ForEach(output.destinations) { item in Text(item.name).tag(item.id) }
                if !route.destination.isEmpty && !output.destinations.contains(where:{$0.id == route.destination}) {
                    Text(t("Selected output unavailable")).tag(route.destination)
                }
            }
            Stepper("\(t("MIDI channel")) \(route.channel)",value:Binding(get:{route.channel},set:{route.select(route.destination,channel:$0)}),in:1...16)
            Button(t("Send test note")) { route.testNote() }
                .disabled(!output.destinations.contains(where:{$0.id == route.destination}))
            if !route.status.isEmpty { Text(t(route.status)).font(.caption) }
            Text(t("For Logic on this Mac, select TIHULU Instrument Builder (or the separate phone or tablet port) on a record-enabled software instrument track. For another device, select its connected MIDI destination above. Your Pocket performance also plays that output on the selected channel."))
                .font(.caption).foregroundStyle(.secondary)
        }.task {
            while !Task.isCancelled {
                output.refresh()
                do { try await Task.sleep(for:.seconds(1)) } catch { return }
            }
        }
    }
}
#endif
