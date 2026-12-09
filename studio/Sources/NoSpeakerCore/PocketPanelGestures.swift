import Foundation

/// A Mac panel and the paired instrument share a channel. Sustain stays down
/// until its last owner lifts. A released bend restores the paired player's
/// latest wheel value, including any movement made while the panel had focus.
public struct PocketPanelGestures: Sendable {
    private struct Gesture: Sendable {
        var remote: Int
        var panels: [(owner: UUID, value: Int)] = []
    }
    private var gestures: [SensorDestination: Gesture] = [:]
    public init() {}

    public mutating func receive(_ command: SensorCommand, owner: UUID? = nil) -> SensorCommand? {
        let target = command.destination
        guard target.kind == .pitchBend || target.kind == .sustain else { return command }
        let neutral = target.kind == .pitchBend ? 8192 : 0
        var gesture = gestures[target] ?? Gesture(remote: neutral)
        let before = gesture.panels.last?.value ?? gesture.remote
        if let owner {
            gesture.panels.removeAll { $0.owner == owner }
            if command.value != neutral { gesture.panels.append((owner, command.value)) }
        } else {
            gesture.remote = command.value
        }
        let after = gesture.panels.last?.value ?? gesture.remote
        if gesture.panels.isEmpty && gesture.remote == neutral { gestures.removeValue(forKey: target) }
        else { gestures[target] = gesture }
        // Keep the paired instrument's original sends when no panel intervenes.
        if owner == nil && gesture.panels.isEmpty { return command }
        return before != after ? SensorCommand(target, value: after) : nil
    }
}
