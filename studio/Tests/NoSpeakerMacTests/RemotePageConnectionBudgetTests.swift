import Foundation
import Testing
@testable import NoSpeakerMac

@Test func fourBrowsersCanLoadThePlayerConcurrentlyAndReconnect() {
    var budget = RemotePageConnectionBudget(browserCount: 4)
    var requests = [UUID]()
    for host in ["phone-1", "tablet-1", "phone-2", "tablet-2"] {
        for _ in 0..<8 {
            let id = UUID()
            let allowed = budget.admit(id, host: host, now: 1)
            #expect(allowed)
            requests.append(id)
        }
        let extra = budget.admit(UUID(), host: host, now: 1)
        #expect(!extra)
    }
    let overCapacity = budget.admit(UUID(), host: "other", now: 1)
    #expect(!overCapacity)
    for id in requests { budget.close(id) }
    let next = budget.admit(UUID(), host: "phone-1", now: 2)
    #expect(next)
}

@Test func pageReloadBudgetIsIndependentForDifferentDevices() {
    var budget = RemotePageConnectionBudget(browserCount: 4)
    for _ in 0..<120 {
        let id = UUID()
        let allowed = budget.admit(id, host: "phone", now: 1)
        #expect(allowed)
        budget.close(id)
    }
    let same = budget.admit(UUID(), host: "phone", now: 2)
    let peer = budget.admit(UUID(), host: "tablet", now: 2)
    let later = budget.admit(UUID(), host: "phone", now: 61)
    #expect(!same && peer && later)
}
