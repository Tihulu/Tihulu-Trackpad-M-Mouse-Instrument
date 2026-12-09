/// A native quick-kit layout derived from the Gamepad Studio MIDI catalog.
/// The receiving instrument selects its drum sounds on MIDI channel ten.
public struct GamepadDrumGenre: Identifiable, Equatable, Sendable {
    public let id: String
    public let title: String
    let notes: [Int]

    public static func find(_ id: String) -> Self? { all.first { $0.id == id } }

    func patch() -> InstrumentPatch {
        let routes = zip(Self.signals, notes).map { signal, number in
            SensorMapping(id: "gamepad1-" + signal.rawValue, source: .gamepad1, signal: signal,
                          destination: .init(.note, channel: 9, number: number))
        }
        return InstrumentPatch(name: "Gamepad drums - " + title, routes: routes)
    }
}

/// A temporary performance configuration. Choosing or playing a preset never writes the user's patch.
public enum StudioInstrumentPreset: String, CaseIterable, Sendable {
    case pinch = "Pinch note"
    case theremin = "Air Theremin"
    case wah = "Wah pedal"
    case melody = "Melody"
    case drums = "Drum kit"
    case controllerHelper = "Expression & pedals"

    case phoneNotes = "Phone note strips", phoneDrums = "Phone drums", phonePedals = "Phone pedals"
    case tabletNotes = "Tablet note strips", tabletDrums = "Tablet drums", tabletPedals = "Tablet pedals"

    public var isController: Bool { Self.controller.contains(self) }
    public var mobile: (role: PlaySetupMobileRole, source: SensorSource)? {
        switch self {
        case .phoneNotes: (.notes,.phone)
        case .phoneDrums: (.drums,.phone)
        case .phonePedals: (.helper,.phone)
        case .tabletNotes: (.notes,.tablet)
        case .tabletDrums: (.drums,.tablet)
        case .tabletPedals: (.helper,.tablet)
        default: nil
        }
    }
    public var isCamera: Bool { Self.camera.contains(self) }
    public static let camera: [Self] = [.pinch, .theremin, .wah]
    public static let controller: [Self] = [.melody, .drums, .controllerHelper]

    public func patch(root: Int, channel: Int, drumGenre: GamepadDrumGenre? = nil) -> InstrumentPatch? {
        guard (0...127).contains(root), (0..<16).contains(channel) else { return nil }
        switch self {
        case .phoneNotes, .phoneDrums, .phonePedals, .tabletNotes, .tabletDrums, .tabletPedals:
            guard let mobile else { return nil }; return mobile.role.patch(source:mobile.source)
        case .melody: return MusicianQuickStart.controllerLead.patch()
        case .drums: return drumGenre?.patch() ?? MusicianQuickStart.controllerDrums.patch()
        case .controllerHelper: return MusicianQuickStart.controllerHelper.patch(helperChannel: channel)
        case .pinch, .theremin, .wah:
            let preset: AirInstrumentPreset = self == .pinch ? .pinchNote : self == .theremin ? .theremin : .wah
            return try? preset.appending(to: InstrumentPatch(name: rawValue), channel: channel, note: root)
        }
    }
}
