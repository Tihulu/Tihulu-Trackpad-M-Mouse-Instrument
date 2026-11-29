import Foundation
import Testing
@testable import NoSpeakerCore

@Test func readySongTransportFailedStartRetainsOnlyAttemptedNoteAndFencesReplacement() throws {
    let token = UUID()
    let phrase = try #require(TrackpadSongMIDIPhrase(notes: [.init(pitch: 60, velocity: 90)], channel: 4))
    var host = try #require(TrackpadSongMIDITransport(phrase: phrase, endpointToken: token, receiptTimeoutNS: 10))
    var sent: [SensorCommand] = []
    host.observe(endpoint: token, sequence: 0, contacts: [], now: { 0 }, send: { sent.append($0); return true })
    host.observe(endpoint: token, sequence: 1, contacts: [1], now: { 1 }, send: { sent.append($0); return false })
    #expect(host.state == .cleanupRequired)
    #expect(host.outstanding.count == 1)
    let wrong = host.retryCleanup(endpoint: UUID(), send: { sent.append($0); return true })
    #expect(!wrong)
    #expect(sent.count == 1)
    let failed = host.retryCleanup(endpoint: token, send: { sent.append($0); return false })
    #expect(!failed)
    let cleaned = host.retryCleanup(endpoint: token, send: { sent.append($0); return true })
    #expect(cleaned)
    #expect(host.outstanding.isEmpty)
    #expect(sent.map(\.value) == [90, 0, 0])
    #expect(sent.allSatisfy { $0.destination == sent[0].destination })
    host.observe(endpoint: token, sequence: 2, contacts: [], now: { 2 }, send: { sent.append($0); return true })
    #expect(sent.count == 3)
}

@Test func readySongTransportRepeatedNotesAndRetirementAreScoped() throws {
    let token = UUID()
    let phrase = try #require(TrackpadSongMIDIPhrase(notes: [.init(pitch: 60, velocity: 70), .init(pitch: 60, velocity: 80)], channel: 0))
    var host = try #require(TrackpadSongMIDITransport(phrase: phrase, endpointToken: token, receiptTimeoutNS: 10))
    var sent: [SensorCommand] = []
    for (index, contacts) in [[], [1], [], [2]].enumerated() {
        host.observe(endpoint: token, sequence: UInt64(index), contacts: contacts, now: { UInt64(index) }, send: { sent.append($0); return true })
    }
    host.retire(endpoint: token, now: { 4 }, send: { sent.append($0); return true })
    #expect(host.state == .retired)
    #expect(host.outstanding.isEmpty)
    #expect(sent.map(\.value) == [70, 0, 80, 0])
}

@Test func readySongTransportLateSendRetainsCleanupAndRejectsNewContacts() throws {
    let token = UUID()
    let phrase = try #require(TrackpadSongMIDIPhrase(notes: [.init(pitch: 67, velocity: 100)], channel: 3))
    var host = try #require(TrackpadSongMIDITransport(phrase: phrase, endpointToken: token, receiptTimeoutNS: 10))
    var time: UInt64 = 0
    host.observe(endpoint: token, sequence: 0, contacts: [], now: { time }, send: { _ in true })
    time = 1
    host.observe(endpoint: token, sequence: 1, contacts: [1], now: { time }, send: { _ in time = 11; return true })
    #expect(host.state == .cleanupRequired)
    #expect(host.outstanding.count == 1)
    let clean = host.retryCleanup(endpoint: token, send: { $0.value == 0 })
    #expect(clean)
    #expect(host.outstanding.isEmpty)
}
