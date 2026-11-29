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

    public init?(intervals: [Int], root: Int, mode: PracticeKeyMode) {
        guard (0...127).contains(root), (2...12).contains(intervals.count),
              intervals.first == 0, intervals == Array(Set(intervals)).sorted(),
              intervals.allSatisfy({ (0...11).contains($0) }) else { return nil }
        self.intervals = intervals; self.root = root; self.mode = mode
    }
    public func contains(_ note: Int) -> Bool {
        (0...127).contains(note) && intervals.contains((note - root + 144) % 12)
    }
    public func permits(_ note: Int) -> Bool {
        (0...127).contains(note) && (mode != .locked || contains(note))
    }
}
