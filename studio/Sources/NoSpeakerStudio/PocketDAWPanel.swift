#if os(macOS)
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

@MainActor
final class PocketRoomDAW: ObservableObject {
    let output = PocketSystemMIDI()
    private let logicSource: ChordMIDIOutput
    @Published private(set) var destination = ""
    @Published private(set) var channel = 1
    @Published private(set) var status = ""
    private var test: Task<Void,Never>?
    private var testActive = false

    init(logicSource: ChordMIDIOutput) { self.logicSource = logicSource }

    func prepareLogicSource() {
        do { try logicSource.open() }
        catch { status = "Selected output unavailable" }
    }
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
    private func sendTest(velocity: Int) -> Bool {
        guard (1...16).contains(channel) else { return false }
        if destination.isEmpty {
            do { try logicSource.open() } catch { return false }
            return logicSource.send(.init(.init(.note,channel:channel-1,number:60),value:velocity))
        }
        let kind: UInt8 = velocity == 0 ? 0x80 : 0x90
        return output.send([kind | UInt8(channel-1),60,UInt8(velocity)],to:destination)
    }
    func testNote() {
        endTest()
        guard sendTest(velocity:96) else {
            status = "Selected output unavailable"; return
        }
        testActive = true
        status = "Sending test note"
        test = Task { @MainActor [weak self] in
            do { try await Task.sleep(for:.milliseconds(260)) } catch { return }
            self?.endTest()
        }
    }
    func endTest() {
        test?.cancel(); test = nil
        guard testActive else { return }
        testActive = false
        status = sendTest(velocity:0) ? "Test note released" : "Selected output unavailable"
    }
    func stop() { endTest(); output.close() }
}

func pocketDAWText(_ english: String, language: String) -> String {
    guard language == "de" else { return macStudioText(english,language:language) }
    switch english {
    case "Bluetooth MIDI pairing with Logic / DAW": return "Bluetooth-MIDI mit Logic / einer DAW koppeln"
    case "Panel language": return "Sprache dieses Bedienfelds"
    case "App language": return "App-Sprache"
    case "To connect to this Mac, advertise MIDI on the phone or controller and click Connect in Bluetooth MIDI Setup. To let the other device connect to this Mac, click Advertise on the Mac. Once paired, MIDI works in both directions.": return "Schalte das Telefon oder den Controller f\u{00FC}r Bluetooth-MIDI sichtbar und klicke auf dem Mac im Bluetooth-MIDI-Fenster auf „Verbinden“. Soll das andere Gerät den Mac finden, aktiviere auf dem Mac „Anbieten“. Nach der Verbindung funktioniert MIDI in beide Richtungen."
    case "Open Bluetooth MIDI Setup": return "Bluetooth-MIDI-Konfiguration \u{00F6}ffnen"
    case "Refresh outputs": return "Ausgänge aktualisieren"
    case "Pocket MIDI destination": return "MIDI-Ziel f\u{00FC}r Pocket"
    case "Use existing Logic / DAW input only": return "Vorhandenen Logic-/DAW-Eingang verwenden"
    case "Selected output unavailable": return "Der gewählte Ausgang ist nicht verf\u{00FC}gbar"
    case "MIDI channel": return "MIDI-Kanal"
    case "Send test note": return "Testnote senden"
    case "Sending test note": return "Testnote wird gesendet"
    case "Test note released": return "Testnote beendet"
    case "The local test note uses TIHULU Instrument Builder. Select that input on a record-enabled software instrument track in Logic. A performance can also use its separate phone or tablet port. To send your performance to another device, select its connected MIDI destination and channel above.": return "Die lokale Testnote kommt von TIHULU Instrument Builder. Wähle diesen Eingang in Logic auf einer aufnahmebereiten Software-Instrument-Spur. Beim Spielen kannst du auch den separaten Telefon- oder Tablet-Anschluss nutzen. F\u{00FC}r ein anderes Gerät wählst du oben dessen MIDI-Ziel und Kanal."
    default: return english
    }
}

@MainActor
struct PocketDAWPanel: View {
    @ObservedObject var route: PocketRoomDAW
    @ObservedObject private var output: PocketSystemMIDI
    let language: String
    @Binding var languageOverride: String
    init(route: PocketRoomDAW, language: String, languageOverride: Binding<String>) {
        self.route = route; self.output = route.output; self.language = language
        self._languageOverride = languageOverride
    }
    func t(_ text: String) -> String { pocketDAWText(text,language:languageOverride.isEmpty ? language : languageOverride) }
    var body: some View {
        VStack(alignment:.leading,spacing:9) {
            Picker(t("Panel language"),selection:$languageOverride) {
                Text(t("App language")).tag("")
                Text("English").tag("en"); Text("T\u{00FC}rk\u{00E7}e").tag("tr"); Text("Deutsch").tag("de")
            }.pickerStyle(.menu)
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
                .disabled(!route.destination.isEmpty && !output.destinations.contains(where:{$0.id == route.destination}))
            if !route.status.isEmpty { Text(t(route.status)).font(.caption) }
            Text(t("The local test note uses TIHULU Instrument Builder. Select that input on a record-enabled software instrument track in Logic. A performance can also use its separate phone or tablet port. To send your performance to another device, select its connected MIDI destination and channel above."))
                .font(.caption).foregroundStyle(.secondary)
        }.onDisappear { route.endTest() }.task {
            route.prepareLogicSource()
            while !Task.isCancelled {
                output.refresh()
                do { try await Task.sleep(for:.seconds(1)) } catch { return }
            }
        }
    }
}
#endif
