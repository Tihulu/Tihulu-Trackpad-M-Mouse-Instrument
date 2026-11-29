/// Screen-piano practice policy; no remapping, tuning or output ownership.
public enum PracticeKeyMode: String, CaseIterable, Sendable {
    case free = "Free"
    case highlight = "Highlight scale"
    case locked = "Scale lock"
}

public struct PracticeKeyPolicy: Equatable, Sendable {
    private let intervals: [Int]
    private let root: Int
    public let mode: PracticeKeyMode
    private let overrideMask: Int
    public var scope: String { "\(root % 12):" + intervals.map(String.init).joined(separator: ",") }

    public init?(intervals: [Int], root: Int, mode: PracticeKeyMode, overrideToken: String = "") {
        guard (0...127).contains(root), (2...12).contains(intervals.count),
              intervals.first == 0, intervals == Array(Set(intervals)).sorted(),
              intervals.allSatisfy({ (0...11).contains($0) }) else { return nil }
        self.intervals = intervals; self.root = root; self.mode = mode
        let parts = overrideToken.split(separator: "|", omittingEmptySubsequences: false)
        let key = "\(root % 12):" + intervals.map(String.init).joined(separator: ",")
        if parts.count == 2, String(parts[0]) == key, let mask = Int(parts[1]), (0...4095).contains(mask) {
            self.overrideMask = mask
        } else { self.overrideMask = 0 }
    }
    public func contains(_ note: Int) -> Bool {
        (0...127).contains(note) && intervals.contains((note - root + 144) % 12)
    }
    public func permits(_ note: Int) -> Bool {
        (0...127).contains(note) && (mode != .locked || contains(note) || isException(note))
    }
    /// Outside-note exceptions apply to every octave of a pitch class, without changing membership.
    public func isException(_ note: Int) -> Bool {
        (0...127).contains(note) && !contains(note) && (overrideMask & (1 << (note % 12))) != 0
    }
    public func togglingException(_ note: Int) -> String {
        guard (0...127).contains(note), !contains(note) else { return "\(scope)|\(overrideMask)" }
        return "\(scope)|\(overrideMask ^ (1 << (note % 12)))"
    }
}
