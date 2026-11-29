/// Screen-piano practice policy; no remapping, tuning or output ownership.
public enum PracticeKeyMode: String, CaseIterable, Sendable {
    case free = "Free"
    case highlight = "Highlight scale"
    case locked = "Scale lock"
}

/// Presentation and permission are derived from the same effective policy.
public enum PracticeKeyDisposition: String, Equatable, Sendable {
    case member, manualUnlock, freeOutside, locked, unavailable
    public var playable: Bool { self == .member || self == .manualUnlock || self == .freeOutside }
    public var canChangePermission: Bool { self == .manualUnlock || self == .locked }
}

public struct PracticeKeyPolicy: Equatable, Sendable {
    private let intervals: [Int]
    private let root: Int
    public let mode: PracticeKeyMode
    private let overrideMask: Int
    private let exact: [Int: Bool]
    public var scope: String { "\(root % 12):" + intervals.map(String.init).joined(separator: ",") }

    public init?(intervals: [Int], root: Int, mode: PracticeKeyMode, overrideToken: String = "") {
        guard (0...127).contains(root), (2...12).contains(intervals.count),
              intervals.first == 0, intervals == Array(Set(intervals)).sorted(),
              intervals.allSatisfy({ (0...11).contains($0) }) else { return nil }
        self.intervals = intervals; self.root = root; self.mode = mode
        let parts = overrideToken.utf8.count <= 1024 ? overrideToken.split(separator: "|", omittingEmptySubsequences: false) : []
        let key = "\(root % 12):" + intervals.map(String.init).joined(separator: ",")
        if (2...3).contains(parts.count), String(parts[0]) == key, let mask = Int(parts[1]), (0...4095).contains(mask) {
            if parts.count == 3 {
                let codes = parts[2].split(separator: ",", omittingEmptySubsequences: false)
                var values: [Int: Bool] = [:]
                var valid = codes.count <= 128
                for code in codes {
                    guard let value = Int(code), (0...255).contains(value), values[value % 128] == nil,
                          !intervals.contains((value % 128 - root + 144) % 12) else {
                        valid = false; break
                    }
                    values[value % 128] = value < 128
                }
                self.overrideMask = valid ? mask : 0
                self.exact = valid ? values : [:]
            } else { self.overrideMask = mask; self.exact = [:] }
        } else { self.overrideMask = 0; self.exact = [:] }
    }
    public func contains(_ note: Int) -> Bool {
        (0...127).contains(note) && intervals.contains((note - root + 144) % 12)
    }
    public func permits(_ note: Int) -> Bool {
        disposition(note).playable
    }
    public func disposition(_ note: Int) -> PracticeKeyDisposition {
        guard (0...127).contains(note) else { return .unavailable }
        if contains(note) { return .member }
        if mode != .locked { return .freeOutside }
        return isException(note) ? .manualUnlock : .locked
    }
    /// Explicit edit intent, not a toggle inferred from the selected key's color.
    /// All-octave changes remove exact overrides for that pitch class.
    public func settingException(_ note: Int, allowed: Bool, allOctaves: Bool) -> String {
        guard mode == .locked, disposition(note).canChangePermission else {
            return token(mask: overrideMask, overrides: exact)
        }
        if allOctaves {
            let bit = 1 << (note % 12)
            return token(mask: allowed ? overrideMask | bit : overrideMask & ~bit,
                         overrides: exact.filter { $0.key % 12 != note % 12 })
        }
        var next = exact
        if allowed == isClassException(note) { next.removeValue(forKey: note) }
        else { next[note] = allowed }
        return token(mask: overrideMask, overrides: next)
    }
    /// Exact MIDI-key exceptions take precedence over pitch-class exceptions without changing membership.
    public func isException(_ note: Int) -> Bool {
        guard (0...127).contains(note), !contains(note) else { return false }
        return exact[note] ?? isClassException(note)
    }
    public func isClassException(_ note: Int) -> Bool {
        (0...127).contains(note) && !contains(note) && (overrideMask & (1 << (note % 12))) != 0
    }
    public func hasExactOverride(_ note: Int) -> Bool { exact[note] != nil }
    private func token(mask: Int, overrides: [Int: Bool]) -> String {
        let base = "\(scope)|\(mask)"
        guard !overrides.isEmpty else { return base }
        let codes = overrides.keys.sorted().map { String($0 + (overrides[$0] == true ? 0 : 128)) }
        return base + "|" + codes.joined(separator: ",")
    }
    public func togglingException(_ note: Int) -> String {
        guard (0...127).contains(note), !contains(note) else { return token(mask: overrideMask, overrides: exact) }
        // A class action explicitly replaces individual exceptions for this class.
        return token(mask: overrideMask ^ (1 << (note % 12)),
                     overrides: exact.filter { $0.key % 12 != note % 12 })
    }
    public func togglingExactException(_ note: Int) -> String {
        guard (0...127).contains(note), !contains(note) else { return token(mask: overrideMask, overrides: exact) }
        var next = exact
        let desired = !isException(note)
        if desired == isClassException(note) { next.removeValue(forKey: note) }
        else { next[note] = desired }
        return token(mask: overrideMask, overrides: next)
    }
}
