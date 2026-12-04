import Foundation

/// Ready-to-edit host patches, not connection or output permissions.
public enum MusicianQuickStart: String, CaseIterable, Identifiable, Sendable {
    case phoneDrums, phoneAirDrums, phoneExpression, tabletExpression, controllerLead, controllerDrums, controllerHelper, controllerDrumsHelper, controllerDuo, mobileDuo, webcamDuo, fullParty
    public var id: String { rawValue }
    public var title: String {
        switch self {
        case .phoneDrums: "Phone drum pads"
        case .phoneAirDrums: "One-phone Air Drums"
        case .phoneExpression: "Phone note surface"
        case .tabletExpression: "Tablet note surface"
        case .controllerLead: "Gamepad melody"
        case .controllerDrums: "Gamepad drums"
        case .controllerHelper: "Gamepad MIDI helper"
        case .controllerDrumsHelper: "Gamepad drums + Helper"
        case .controllerDuo: "Two-controller jam"
        case .mobileDuo: "Phone and tablet duo"
        case .webcamDuo: "Webcam Music Duo"
        case .fullParty: "Full Party Jam"
        }
    }
    public var instructions: String {
        switch self {
        case .phoneDrums: "One phone: drum pads on MIDI channel 10."
        case .phoneAirDrums: "One phone: motion-triggered snare on MIDI channel 10. Pair the phone and enable motion input."
        case .phoneExpression: "One phone: C major note zones, sustain, MIDI channel 1. Choose Note strips on the paired page."
        case .tabletExpression: "One tablet: C major note zones, sustain, MIDI channel 2. Choose Note strips on the paired page."
        case .controllerLead: "One paired controller: A/B/X/Y melody, left X pitch bend, right Y filter and RT sustain, channel 4."
        case .controllerDrums: "One paired controller: A/B/X/Y and shoulders or D-pad play drum notes, channel 10."
        case .controllerHelper: "RT sustain, LT filter (CC74), left X bend and right Y modulation. Set the target MIDI channel and play notes from a separate DAW instrument."
        case .controllerDrumsHelper: "One controller: buttons play a drum kit on channel 10; sticks and triggers control a separate melodic instrument on the selected Helper channel."
        case .controllerDuo: "Two paired controllers: melody on channel 4, drums on channel 10."
        case .mobileDuo: "Phone drums on channel 10, tablet piano on channel 2."
        case .webcamDuo: "Choose Prepare instrument, then create one Phone invitation (lead, channel 1) and one Tablet invitation (bass, channel 2). Each player opens their own invitation and selects Webcam Music. For two DAW tracks, use the shared Builder input by channel, or enable Separate DAW MIDI inputs for these players in Phone & Tablet Connection."
        case .fullParty: "Phone drums, tablet piano, two controllers, Trackpad bass and local helpers. Both controller slots must be bound."
        }
    }
    public var usesGamepadHelperChannel: Bool {
        self == .controllerHelper || self == .controllerDrumsHelper
    }
    public func patch() -> InstrumentPatch? { patch(helperChannel: 0) }

    /// Channels are zero-based. The hybrid kit must never receive the melodic Helper controls.
    public func patch(helperChannel: Int) -> InstrumentPatch? {
        guard !usesGamepadHelperChannel || ((0...15).contains(helperChannel) && (self != .controllerDrumsHelper || helperChannel != 9)) else { return nil }
        var routes: [SensorMapping]
        switch self {
        case .phoneDrums:
            routes = RemoteDrumPads.routes(source: .phone)
        case .phoneAirDrums:
            routes = [AirDrumPreset.snare.route(id: "quick-start-phone-air-snare")]
        case .phoneExpression, .tabletExpression:
            let source: SensorSource = self == .phoneExpression ? .phone : .tablet
            let channel = self == .phoneExpression ? 0 : 1
            guard let patch = try? MobileExpressionPreset.major.appending(
                to: InstrumentPatch(name: title), source: source, channel: channel, root: 48
            ), PhysicalPatchRuntime.supports(patch, allowRemote: true) else { return nil }
            return patch
        case .controllerLead:
            routes = GamepadFrame.Role.lead.routes(source: .gamepad1, channel: 3)
        case .controllerDrums:
            routes = GamepadFrame.Role.drums.routes(source: .gamepad1, channel: 9)
        case .controllerHelper:
            routes = GamepadFrame.Role.helper.routes(source: .gamepad1, channel: helperChannel)
        case .controllerDrumsHelper:
            routes = GamepadFrame.Role.drums.routes(source: .gamepad1, channel: 9)
            routes += GamepadFrame.Role.helper.routes(source: .gamepad1, channel: helperChannel)
        case .controllerDuo:
            routes = GamepadFrame.Role.lead.routes(source: .gamepad1, channel: 3)
            routes += GamepadFrame.Role.drums.routes(source: .gamepad2, channel: 9)
        case .mobileDuo:
            routes = RemoteDrumPads.routes(source: .phone)
            routes += RemotePiano.routes(source: .tablet).map {
                var route = $0
                route.destination.channel = 1
                return route
            }
        case .webcamDuo:
            guard let lead = try? MobileExpressionPreset.major.appending(
                to: InstrumentPatch(name: title), source: .phone, channel: 0, root: 60
            ), var duo = try? MobileExpressionPreset.major.appending(
                to: lead, source: .tablet, channel: 1, root: 36
            ) else { return nil }
            for (source, channel) in [(SensorSource.phone, 0), (.tablet, 1)] {
                let targets: [SensorDestination] = [.init(.controlChange, channel: channel, number: 1),
                                                    .init(.pitchBend, channel: channel),
                                                    .init(.controlChange, channel: channel, number: 74)]
                duo.routes += zip(RemotePedalboard.signals.prefix(3), targets).map { signal, target in
                    SensorMapping(id: UUID().uuidString, source: source, signal: signal, destination: target)
                }
            }
            routes = duo.routes
        case .fullParty:
            return PartyJamPreset.patch()
        }
        let patch = InstrumentPatch(name: title, routes: routes)
        return PhysicalPatchRuntime.supports(patch, allowRemote: true) ? patch : nil
    }
}
