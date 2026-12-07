import Foundation

/// A finite snapshot of the keyboard's applied pitches, including individual-key
/// permissions and cent edits. The browser chooses a playable window from it.
public struct HandStudioKeyboardTuning: Encodable, Sendable {
    public struct Key: Encodable, Sendable {
        public let input: Int
        public let pitch: Double
    }

    public let format = "com.tihulu.instrument.hand-studio-keyboard"
    public let version = 1
    public let name: String
    public let tonic: Int
    public let firstInput: Int
    public let keys: [Key]
    public let source: String
    public let note: String
    public let commaDivisions: Int?

    public init?(name: String, filter: PhysicalKeyboardScaleLock, firstInput: Int,
                 source: String, note: String, commaDivisions: Int? = nil) {
        guard filter.usesWorldMPE, !name.isEmpty, name.utf8.count <= 256,
              (0...127).contains(firstInput), commaDivisions == nil || commaDivisions == 53 else { return nil }
        let pitches = (0...127).compactMap { input -> Key? in
            guard let tuning = filter.worldKeyTuning(input) else { return nil }
            let pitch = Double(tuning.anchor) + tuning.cents / 100
            guard pitch.isFinite, (0...127).contains(pitch) else { return nil }
            return Key(input: input, pitch: pitch)
        }.sorted { lhs, rhs in
            lhs.pitch == rhs.pitch ? lhs.input < rhs.input : lhs.pitch < rhs.pitch
        }
        guard !pitches.isEmpty else { return nil }
        self.name = name
        self.tonic = filter.map.tuning.rootMIDI
        self.firstInput = firstInput
        self.keys = pitches
        self.source = source
        self.note = note
        self.commaDivisions = commaDivisions
    }

    public func data() throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return try encoder.encode(self)
    }

    public func playerURL(base: URL) throws -> URL {
        guard var components = URLComponents(url: base, resolvingAgainstBaseURL: false) else {
            throw URLError(.badURL)
        }
        let encoded = try data().base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
        components.fragment = "tihuluTuning=" + encoded
        guard let url = components.url else { throw URLError(.badURL) }
        return url
    }
}
