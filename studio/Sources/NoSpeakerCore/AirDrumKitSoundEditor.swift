import Foundation

/// Scoped offline editing of a single logical mobile drum pad.
/// No geometry, other device routes, authorization or live input changes.
public enum AirDrumKitSoundEditor {
    public static func routes(in patch: InstrumentPatch, source: SensorSource, slot: Int) -> [SensorMapping] {
        guard source == .phone || source == .tablet,
              RemoteDrumPads.signals.indices.contains(slot) else { return [] }
        return patch.routes.filter { $0.source == source && $0.signal == RemoteDrumPads.signals[slot] }
    }

    /// The simple kit editor intentionally refuses layered mappings. They remain
    /// editable in Advanced Routes. Existing single routes retain identity,
    /// position, calibration, priority and response settings.
    public static func assigning(in patch: InstrumentPatch, source: SensorSource, slot: Int,
                                 note: Int, channel: Int, velocity: Int) -> InstrumentPatch? {
        guard patch.isValid, source == .phone || source == .tablet,
              RemoteDrumPads.signals.indices.contains(slot), (0...127).contains(note),
              (0...15).contains(channel), (1...127).contains(velocity) else { return nil }
        let signal = RemoteDrumPads.signals[slot]
        let indices = patch.routes.indices.filter {
            patch.routes[$0].source == source && patch.routes[$0].signal == signal
        }
        guard indices.count <= 1 else { return nil }
        var next = patch
        if let index = indices.first {
            guard next.routes[index].destination.kind == .note else { return nil }
            next.routes[index].destination.number = note
            next.routes[index].destination.channel = channel
            next.routes[index].velocity = velocity
        } else {
            guard next.routes.count < SensorRouter.maxMappings else { return nil }
            var route = RemoteDrumPads.routes(source: source)[slot]
            route.destination.number = note
            route.destination.channel = channel
            route.velocity = velocity
            next.routes.append(route)
        }
        return next.isValid ? next : nil
    }

    /// Name the actual mapped note, not the factory geometry slot. GM names
    /// describe channel 10 only and do not claim receiver audio was heard.
    public static func soundName(note: Int, channel: Int) -> String {
        if channel == GMDrumPads.midiChannel {
            return RemoteDrumPads.defaults.first(where: { $0.note == note })?.label ??
                GMDrumPads.name(for: note) ?? "MIDI \(note)"
        }
        return (try? MusicTheory.noteName(midi: note)) ?? "MIDI \(note)"
    }

    public static func title(in patch: InstrumentPatch, source: SensorSource, slot: Int) -> String {
        guard RemoteDrumPads.defaults.indices.contains(slot) else { return "Unmapped" }
        let mapped = routes(in: patch, source: source, slot: slot)
        if mapped.isEmpty { return RemoteDrumPads.defaults[slot].label }
        if mapped.count > 1 { return "\(mapped.count) targets" }
        let target = mapped[0].destination
        return soundName(note: target.number, channel: target.channel)
    }

    public static func detail(_ route: SensorMapping) -> String {
        let target = route.destination
        return soundName(note: target.number, channel: target.channel) +
            " · MIDI \(target.number) · Ch \(target.channel+1) · Vel \(route.velocity)"
    }
}
