import Dispatch
import Foundation
import Testing
@testable import NoSpeakerCore

struct OrderedTouchInboxLiveHandoffTests {
    private final class Counter: @unchecked Sendable {
        private let lock = NSLock()
        private var count = 0
        func increment() { lock.lock(); defer { lock.unlock() }; count += 1 }
        var value: Int { lock.lock(); defer { lock.unlock() }; return count }
    }

    private struct HandoffReport: Sendable {
        var received: [Int] = []
        var callbacks = 0
        var requested = 0
        var producerTimeouts = 0
        var problems: [String] = []
        var joined = false
    }

    // Run the entire blocking consumer on a dedicated thread. Resuming a
    // cooperative executor between each callback can starve the producer's
    // acknowledgement while unrelated suites occupy the executor.
    @Test(arguments: [1, 4, 16, 32], [1, 8, 32])
    func liveProducerConsumerHandoff(waveSize: Int, waves: Int) async {
        let report: HandoffReport = await withCheckedContinuation { continuation in
            Thread.detachNewThread {
                continuation.resume(returning: Self.runHandoff(waveSize: waveSize, waves: waves))
            }
        }
        #expect(report.problems.isEmpty, "Handoff issues: \(report.problems)")
        #expect(report.joined)
        #expect(report.producerTimeouts == 0)
        #expect(report.received == Array(0..<(waveSize * waves)))
        #expect(report.callbacks == report.requested)
    }

    private static func runHandoff(waveSize: Int, waves: Int) -> HandoffReport {
        let inbox = OrderedTouchInbox<Int>()
        let callback = DispatchSemaphore(value: 0)
        let acknowledgement = DispatchSemaphore(value: 0)
        let finished = DispatchGroup()
        let requested = Counter()
        let producerTimeouts = Counter()
        let abort = Counter()
        finished.enter()
        Thread.detachNewThread {
            defer { finished.leave() }
            for wave in 0..<waves {
                if abort.value != 0 { return }
                for index in 0..<waveSize {
                    if inbox.submit(wave * waveSize + index) {
                        requested.increment()
                        callback.signal()
                    }
                }
                if acknowledgement.wait(timeout: .now() + 5) != .success {
                    producerTimeouts.increment()
                    return
                }
            }
        }
        var report = HandoffReport()
        var previous: OrderedTouchInbox<Int>.Batch?
        func drain() {
            while report.received.count < waveSize * waves {
                guard callback.wait(timeout: .now() + 5) == .success else {
                    report.problems.append("Producer scheduling handoff lost")
                    return
                }
                report.callbacks += 1
                while true {
                    let batch = inbox.take()
                    guard !batch.overflow, !batch.samples.isEmpty else {
                        report.problems.append("Unexpected empty or overflow callback")
                        return
                    }
                    if !inbox.permits(batch) { report.problems.append("Current batch not admitted") }
                    if let previous, inbox.permits(previous) { report.problems.append("Previous batch still admitted") }
                    previous = batch
                    report.received.append(contentsOf: batch.samples)
                    if report.received.count.isMultiple(of: waveSize) { acknowledgement.signal() }
                    if !batch.more { break }
                }
            }
            if finished.wait(timeout: .now() + 5) != .success { report.problems.append("Producer did not finish") }
            if callback.wait(timeout: .now()) != .timedOut { report.problems.append("Extra callback") }
            if !inbox.take().samples.isEmpty { report.problems.append("Unexpected pending samples") }
            if let previous, !inbox.permits(previous) { report.problems.append("Empty probe revoked last batch") }
        }
        drain()
        inbox.close()
        if let previous, inbox.permits(previous) { report.problems.append("Close failed to revoke batch") }
        if inbox.submit(-1) { report.problems.append("Closed inbox admitted input") }
        abort.increment()
        acknowledgement.signal()
        report.joined = finished.wait(timeout: .now() + 6) == .success
        report.requested = requested.value
        report.producerTimeouts = producerTimeouts.value
        return report
    }

    // Closing while producers are released together must revoke the old
    // consumer admission and prevent any subsequent delivery. Submissions
    // that linearize before close may legitimately schedule a callback.
    @Test(arguments: [2, 4, 8])
    func closeRacingWithProducers(producers: Int) {
        for _ in 0..<16 {
            let inbox = OrderedTouchInbox<Int>()
            #expect(inbox.submit(-1))
            let active = inbox.take()
            #expect(inbox.permits(active))
            DispatchQueue.concurrentPerform(iterations: producers + 1) { index in
                if index == producers { inbox.close() }
                else { for value in 0..<16 { _ = inbox.submit(index * 16 + value) } }
            }
            #expect(!inbox.permits(active))
            #expect(!inbox.acknowledgeOverflow(after: active))
            #expect(!inbox.submit(999))
            let closed = inbox.take()
            #expect(closed.samples.isEmpty && !closed.overflow && !closed.more)
            #expect(!inbox.permits(closed))
        }
    }
}

@Test func firstLiveStartClearsOnlyIdlePreviewBacklogAndRetainsWake() {
    for oldCount in [3, 64, 65, 75] {
        let inbox = OrderedTouchInbox<Int>()
        for note in 0..<oldCount { #expect(inbox.submit(note) == (note == 0)) }
        inbox.discardIdlePreview(beforeFirstLiveStart: true)
        #expect(!inbox.submit(101)) // old scheduled consumer still owns the wake
        #expect(!inbox.submit(102))
        let first = inbox.take()
        #expect(!first.overflow && first.samples == [101, 102] && inbox.permits(first))
        #expect(inbox.submit(103))
        #expect(inbox.take().samples == [103])
    }
    let live = OrderedTouchInbox<Int>()
    for n in 0..<65 { _ = live.submit(n) }
    live.discardIdlePreview(beforeFirstLiveStart: false)
    #expect(live.take().overflow)
    _ = live.submit(60)
    _ = live.submit(0)
    live.discardIdlePreview(beforeFirstLiveStart: false)
    #expect(live.take().samples == [60, 0])
}
