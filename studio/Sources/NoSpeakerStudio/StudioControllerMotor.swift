#if os(macOS)
// SPDX-License-Identifier: AGPL-3.0-only
import Foundation
@preconcurrency import GameController
@preconcurrency import CoreHaptics

/// Each instance belongs to the exact GCController object assigned to the input slot.
@MainActor
final class StudioControllerMotor {
    let identity = UUID().uuidString
    let haptics: GCDeviceHaptics
    private var engines: [GCHapticsLocality: CHHapticEngine] = [:]
    private var players: [GCHapticsLocality: CHHapticPatternPlayer] = [:]

    init?(controller: GCController?) {
        guard let haptics = controller?.haptics, !haptics.supportedLocalities.isEmpty else { return nil }
        self.haptics = haptics
    }

    func play(strong: Double, weak: Double, milliseconds: Double) -> Bool {
        guard strong.isFinite, weak.isFinite, milliseconds.isFinite,
              (0...1).contains(strong), (0...1).contains(weak), (1...250).contains(milliseconds) else { return false }
        let duration = milliseconds / 1000
        let available = haptics.supportedLocalities
        do {
            if available.contains(.leftHandle), available.contains(.rightHandle) {
                try pulse(.leftHandle, intensity: strong, sharpness: 0.1, duration: duration)
                try pulse(.rightHandle, intensity: weak, sharpness: 0.8, duration: duration)
            } else {
                try pulse(.default, intensity: max(strong, weak), sharpness: weak > strong ? 0.8 : 0.1, duration: duration)
            }
            return true
        } catch {
            reset()
            return false
        }
    }

    private func pulse(_ locality: GCHapticsLocality, intensity: Double, sharpness: Float, duration: Double) throws {
        if let prior = players.removeValue(forKey: locality) { try? prior.stop(atTime: CHHapticTimeImmediate) }
        guard intensity > 0 else { return }
        let engine: CHHapticEngine
        if let existing = engines[locality] {
            engine = existing
        } else {
            guard let created = haptics.createEngine(withLocality: locality) else {
                throw CocoaError(.featureUnsupported)
            }
            try created.start()
            engines[locality] = created
            engine = created
        }
        let event = CHHapticEvent(eventType: .hapticContinuous, parameters: [
            .init(parameterID: .hapticIntensity, value: Float(intensity)),
            .init(parameterID: .hapticSharpness, value: sharpness)
        ], relativeTime: 0, duration: duration)
        let pattern = try CHHapticPattern(events: [event], parameters: [])
        let player = try engine.makePlayer(with: pattern)
        try player.start(atTime: CHHapticTimeImmediate)
        players[locality] = player
    }

    func reset() {
        for player in players.values { try? player.stop(atTime: CHHapticTimeImmediate) }
        players.removeAll()
        for engine in engines.values { engine.stop(completionHandler: nil) }
        engines.removeAll()
    }
}
#endif
