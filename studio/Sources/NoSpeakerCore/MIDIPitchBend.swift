/// MIDI 1.0 pitch bend is centered on 8192, with 8192 steps below center and 8191 above.
public enum MIDIPitchBend {
    public static func value(for displacement: Double) -> Int {
        guard displacement.isFinite else { return 8192 }
        let fraction = min(1, max(-1, displacement))
        return Int((8192 + fraction * (fraction < 0 ? 8192 : 8191)).rounded())
    }

    public static func displacement(for value: Int) -> Double {
        let offset = min(16383, max(0, value)) - 8192
        return Double(offset) / (offset < 0 ? 8192 : 8191)
    }
}
