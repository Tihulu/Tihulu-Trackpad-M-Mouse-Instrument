import Foundation

/// Each HTTP asset request uses a separate connection. Multiple browsers can fetch
/// the player in parallel while each keeps the same connection and request limits.
struct RemotePageConnectionBudget {
    private let browserCount: Int
    private let browsersPerHost: Int
    private var active: [UUID: String] = [:]
    private var attempts: [String: Int] = [:]
    private var windowStart: TimeInterval = 0
    private var totalAttempts = 0

    init(browserCount: Int, browsersPerHost: Int = 1) {
        self.browsersPerHost = min(browserCount, max(1, browsersPerHost))
        self.browserCount = browserCount
    }

    mutating func admit(_ id: UUID, host: String, now: TimeInterval) -> Bool {
        if now - windowStart >= 60 {
            attempts.removeAll()
            totalAttempts = 0
            windowStart = now
        }
        guard active.count < 8 * browserCount, totalAttempts < 120 * browserCount,
              attempts[host, default: 0] < 120 * browsersPerHost,
              active.values.filter({ $0 == host }).count < 8 * browsersPerHost else { return false }
        active[id] = host
        attempts[host, default: 0] += 1
        totalAttempts += 1
        return true
    }

    mutating func close(_ id: UUID) { active.removeValue(forKey: id) }
}
