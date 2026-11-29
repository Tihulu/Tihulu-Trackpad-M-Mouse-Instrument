/// Immutable nominal-pitch phrase for Ready Songs touch-to-step playback.
/// This is only a command mapping. It neither reserves an endpoint nor
/// sends MIDI, and it must not be shared with unrelated instrument owners.
public struct TrackpadSongMIDIPhrase: Equatable, Sendable {
    public struct Note: Equatable, Sendable {
        public let pitch: Int
        public let velocity: Int
        public init(pitch: Int, velocity: Int) {
            self.pitch = pitch
            self.velocity = velocity
        }
    }
    public let notes: [Note]
    public let channel: Int

    public init?(notes: [Note], channel: Int) {
        guard (1...4096).contains(notes.count), (0...15).contains(channel),
              notes.allSatisfy({ (0...127).contains($0.pitch) && (1...127).contains($0.velocity) }) else { return nil }
        self.notes = notes
        self.channel = channel
    }

    public func command(for action: TrackpadSongStepSession.Action) -> SensorCommand? {
        let step: Int
        let start: Bool
        switch action {
        case .start(let index): step = index; start = true
        case .release(let index): step = index; start = false
        }
        guard notes.indices.contains(step) else { return nil }
        let note = notes[step]
        return SensorCommand(SensorDestination(.note, channel: channel, number: note.pitch),
                             value: start ? note.velocity : 0)
    }

    /// The native host must prove exclusive ownership of this destination
    /// or use its existing shared-note ownership ledger before sending it.
    public func cleanupCommand(possibleSoundingStep: Int?) -> SensorCommand? {
        guard let step = possibleSoundingStep else { return nil }
        return command(for: .release(step: step))
    }
}
