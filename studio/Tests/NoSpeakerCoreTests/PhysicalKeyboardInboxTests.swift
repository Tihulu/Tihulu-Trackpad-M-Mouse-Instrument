import Foundation
import Testing
@testable import NoSpeakerCore

private func binding() throws -> PhysicalKeyboardIngress.Binding {
    try #require(.init(generation:UUID(),sourceID:17,group:0,channel:0))
}
@Test func keyboardInboxPreservesOrderAndRejectsWrongGeneration() throws {
    let source = try binding()
    let stale = try binding()
    let inbox = PhysicalKeyboardInbox(binding:source)
    #expect(inbox.offer([0x20903c64],from:stale,at:1) == .ignored)
    #expect(inbox.offer([0x20903c64,0x20b0407f],from:source,at:2) == .accepted)
    #expect(inbox.offer([0x20803c00],from:source,at:3) == .accepted)
    #expect(inbox.drain(now:4) == .words([0x20903c64,0x20b0407f,0x20803c00]))
    #expect(inbox.drain(now:5) == .words([]))
    inbox.retire()
    #expect(inbox.offer([0x20903c64],from:source,at:6) == .retired)
    #expect(inbox.drain(now:7) == .retired)
}
@Test func keyboardInboxOverflowAndStaleTrafficFailClosed() throws {
    let source = try binding()
    let inbox = PhysicalKeyboardInbox(binding:source)
    #expect(inbox.offer(Array(repeating:0x20903c64,count:256),from:source,at:10) == .accepted)
    #expect(inbox.offer([0x20803c00],from:source,at:11) == .retired)
    #expect(inbox.drain(now:12) == .retired)
    let expired = PhysicalKeyboardInbox(binding:source)
    #expect(expired.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(expired.drain(now:10+PhysicalKeyboardInbox.maximumAgeNS) == .retired)
    let reversed = PhysicalKeyboardInbox(binding:source)
    #expect(reversed.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(reversed.offer([0x20803c00],from:source,at:9) == .retired)
    let future = PhysicalKeyboardInbox(binding:source)
    #expect(future.offer([0x20903c64],from:source,at:10) == .accepted)
    #expect(future.drain(now:9) == .retired)
    let malformed = PhysicalKeyboardInbox(binding:source)
    #expect(malformed.offer([0x40903c64],from:source,at:10) == .retired)
}
