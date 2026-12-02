import Foundation

/// Single-generation, bounded native-callback inbox. Callbacks copy only
/// complete decoded MIDI1 words. No CoreMIDI or DAW work on callback threads.
/// The serial consumer must stop its owned ingress on any terminal state.
/// Do not replay drained words, or reuse the inbox for another generation.
public final class PhysicalKeyboardInbox: @unchecked Sendable {
    public enum Offer: Equatable, Sendable { case accepted, ignored, retired }
    public enum Drain: Equatable, Sendable { case words([UInt32]), retired }
    public static let capacity = 256
    public static let maximumAgeNS: UInt64 = 100_000_000
    public let binding: PhysicalKeyboardIngress.Binding
    private let performanceControls: Bool
    private let lock = NSLock()
    private var queue: [(word: UInt32, at: UInt64)] = []
    private var lastReceipt: UInt64?
    private var terminal = false
    private init(binding: PhysicalKeyboardIngress.Binding, performanceControls: Bool) {
        self.binding = binding
        self.performanceControls = performanceControls
        queue.reserveCapacity(Self.capacity)
    }
    public convenience init(binding: PhysicalKeyboardIngress.Binding) {
        self.init(binding: binding, performanceControls: true)
    }
    public convenience init(ingress: PhysicalKeyboardIngress) {
        self.init(binding: ingress.binding, performanceControls: ingress.filter.performanceTarget != nil)
    }
    private func retireLocked() {
        terminal = true; queue.removeAll(keepingCapacity: false)
    }
    public func retire() {
        lock.lock(); defer { lock.unlock() }
        retireLocked()
    }
    public func offer(_ words: [UInt32], from source: PhysicalKeyboardIngress.Binding, at receipt: UInt64) -> Offer {
        lock.lock(); defer { lock.unlock() }
        guard !terminal else { return .retired }
        guard source == binding else { return .ignored }
        guard words.count <= Self.capacity else {
            retireLocked(); return .retired
        }
        let validReceipt = lastReceipt.map { receipt >= $0 } ?? true
        var accepted = false
        for word in words {
            guard word >> 28 == 2 else { retireLocked(); return .retired }
            guard binding.decode(word, performanceControls: performanceControls).needsDelivery else { continue }
            guard validReceipt, queue.count < Self.capacity else { retireLocked(); return .retired }
            queue.append((word, receipt))
            accepted = true
        }
        // Other zones have independent controls and cannot age this session's queue.
        // The lock keeps the entire offered batch private until it succeeds or retires.
        guard accepted else { return .ignored }
        lastReceipt = receipt
        return .accepted
    }
    /// Consumer must be single-owner and serialize delivery and cleanup.
    /// A terminal or expired batch is never returned for playback.
    public func drain(now: UInt64) -> Drain {
        lock.lock(); defer { lock.unlock() }
        guard !terminal else { return .retired }
        if let oldest = queue.first?.at, let newest = queue.last?.at {
            guard now >= newest, now >= oldest, now - oldest < Self.maximumAgeNS else {
                retireLocked(); return .retired
            }
        }
        let words = queue.map(\.word)
        queue.removeAll(keepingCapacity: true)
        return .words(words)
    }
    public var retired: Bool {
        lock.lock(); defer { lock.unlock() }
        return terminal
    }
}
