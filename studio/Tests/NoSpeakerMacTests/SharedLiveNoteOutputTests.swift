#if os(macOS)
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

private final class SharedNoteMockSink: @unchecked Sendable {
    private let lock = NSLock()
    private var frames: [HapticFrame] = []
    private var failures = 0
    private var fail = false
    enum Disconnected: Error { case device }
    func write(_ frame: HapticFrame) throws {
        lock.lock(); defer { lock.unlock() }
        if fail { throw Disconnected.device }
        frames.append(frame)
    }
    func disconnect() { lock.lock(); fail = true; lock.unlock() }
    func recordFailure() { lock.lock(); failures += 1; lock.unlock() }
    func read() -> ([HapticFrame], Int) {
        lock.lock(); defer { lock.unlock() }
        return (frames, failures)
    }
}

@Test func sharedLiveNoteHostRefreshesHeldNotesAndReleasesIndependently() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock: { 1 }, sink: { try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator: coordinator, automaticScheduling: false)
    let a = try host.begin(.chords) { _ in sink.recordFailure() }
    let b = try host.begin(.touchBar) { _ in sink.recordFailure() }
    let chord = NoteHapticRenderer.frame(notes: [60,64,67], velocity: 100)
    let lead = NoteHapticRenderer.frame(notes: [69], velocity: 100)
    host.update(a, frame: chord, level: 0.7)
    host.update(b, frame: lead, level: 0.7)
    host.renderOnce()
    #expect(sink.read().0.last?.tones.count == 4)
    host.release(a)
    host.renderOnce()
    #expect(sink.read().0.last?.tones == lead?.tones)
    host.update(b, frame: nil, level: 0)
    host.renderOnce()
    #expect(sink.read().0.count == 2)
    host.retire()
    host.update(b, frame: lead, level: 1)
    host.renderOnce()
    #expect(sink.read().0.count == 2)
    #expect(sink.read().1 == 0)
}

@Test func sharedLiveNoteHostDisarmsBothOnSinkFailure() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock: { 1 }, sink: { try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator: coordinator, automaticScheduling: false)
    let a = try host.begin(.chords) { _ in sink.recordFailure() }
    let b = try host.begin(.touchBar) { _ in sink.recordFailure() }
    let frame = NoteHapticRenderer.frame(notes: [60], velocity: 100)
    host.update(a, frame: frame, level: 1)
    host.update(b, frame: frame, level: 1)
    sink.disconnect()
    host.renderOnce()
    #expect(coordinator.isRetired)
    #expect(sink.read().1 == 2)
    host.renderOnce()
    #expect(sink.read().1 == 2)
    #expect(throws: HapticOutputCoordinatorError.retired) {
        try host.begin(.chords) { _ in sink.recordFailure() }
    }
}

@Test func sharedLiveNoteHostRejectsDuplicateAndUnsupportedSource() throws {
    let host = SharedLiveNoteOutput(coordinator: HapticOutputCoordinator { _ in }, automaticScheduling: false)
    let a = try host.begin(.chords) { _ in }
    #expect(throws: SharedLiveNoteError.self) { try host.begin(.chords) { _ in } }
    #expect(throws: SharedLiveNoteError.self) { try host.begin(.speech) { _ in } }
    host.release(a)
    _ = try host.begin(.chords) { _ in }
    host.retire()
}
@Test func sharedLiveNoteShortAttackRendersOnceAndReleaseAllCancels() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock:{ 1 },sink:{ try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator:coordinator,automaticScheduling:false,clock:{ 1 })
    let lease = try host.begin(.chords) { _ in sink.recordFailure() }
    let chord = try #require(NoteHapticRenderer.frame(notes:[60,64,67],velocity:100))
    host.update(lease,frame:chord,level:0.7,attack:true)
    host.update(lease,frame:nil,level:0.7)
    host.renderOnce()
    #expect(sink.read().0.count == 1)
    #expect(sink.read().0.last?.tones.count == 3)
    host.renderOnce()
    #expect(sink.read().0.count == 1)
    host.update(lease,frame:chord,level:0.7,attack:true)
    host.update(lease,frame:nil,level:0,discardPendingAttacks:true)
    host.renderOnce()
    #expect(sink.read().0.count == 1)
    host.update(lease,frame:chord,level:0.7,attack:true)
    host.release(lease)
    host.renderOnce()
    #expect(sink.read().0.count == 1)
    host.retire()
}
@Test func sharedLiveNoteAttackKeepsCurrentHeldFrameAndOtherSource() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock:{ 1 },sink:{ try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator:coordinator,automaticScheduling:false,clock:{ 1 })
    let a = try host.begin(.chords) { _ in sink.recordFailure() }
    let b = try host.begin(.touchBar) { _ in sink.recordFailure() }
    let old = HapticFrame(tones:[.init(frequencyHz:220)],durationMS:18,level:0.5)
    let held = HapticFrame(tones:[.init(frequencyHz:440)],durationMS:18,level:0.5)
    let other = HapticFrame(tones:[.init(frequencyHz:660)],durationMS:18,level:0.5)
    host.update(a,frame:old,level:1,attack:true)
    host.update(a,frame:held,level:1)
    host.update(b,frame:other,level:1)
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? []) == Set([220.0,440.0,660.0]))
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? []) == Set([440.0,660.0]))
    host.release(a)
    host.renderOnce()
    #expect(sink.read().0.last?.tones == other.tones)
    host.retire()
}
@Test func sharedThreeLiveNoteSourcesReleaseIndependently() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock:{ 1 },sink:{ try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator:coordinator,automaticScheduling:false,clock:{ 1 })
    let a = try host.begin(.chords) { _ in sink.recordFailure() }
    let b = try host.begin(.touchBar) { _ in sink.recordFailure() }
    let g = try host.begin(.gamepad) { _ in sink.recordFailure() }
    let chord = HapticFrame(tones:[.init(frequencyHz:220),.init(frequencyHz:330)],durationMS:18,level:0.5)
    let bar = HapticFrame(tones:[.init(frequencyHz:440),.init(frequencyHz:550)],durationMS:18,level:0.5)
    let pad = HapticFrame(tones:[.init(frequencyHz:660),.init(frequencyHz:770)],durationMS:18,level:0.5)
    host.update(a,frame:chord,level:1)
    host.update(b,frame:bar,level:1)
    host.update(g,frame:pad,level:1)
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? []) == Set([220.0,330.0,440.0,550.0,660.0,770.0]))
    host.release(g)
    host.update(g,frame:pad,level:1,attack:true)
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? []) == Set([220.0,330.0,440.0,550.0]))
    let replacement = try host.begin(.gamepad) { _ in sink.recordFailure() }
    host.update(replacement,frame:pad,level:1)
    host.release(g)
    host.renderOnce()
    #expect(sink.read().0.last?.tones.count == 6)
    host.release(a)
    host.release(b)
    host.renderOnce()
    #expect(sink.read().0.last?.tones == pad.tones)
    host.retire()
    host.renderOnce()
    #expect(sink.read().0.count == 4)
    #expect(sink.read().1 == 0)
}

@Test func sharedThreeLiveNoteSourcesRetireTogetherOnSinkFailure() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock:{ 1 },sink:{ try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator:coordinator,automaticScheduling:false,clock:{ 1 })
    let frame = HapticFrame(tones:[.init(frequencyHz:220)],durationMS:18,level:0.5)
    for source in [HapticMixSource.chords,.touchBar,.gamepad] {
        let lease = try host.begin(source) { _ in sink.recordFailure() }
        host.update(lease,frame:frame,level:1)
    }
    sink.disconnect()
    host.renderOnce()
    #expect(coordinator.isRetired)
    #expect(sink.read().1 == 3)
    host.renderOnce()
    #expect(sink.read().1 == 3)
}
@Test func sharedRejectedGamepadArmLeavesExistingSourcesIntact() throws {
    let sink = SharedNoteMockSink()
    let coordinator = HapticOutputCoordinator(clock:{ 1 },sink:{ try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator:coordinator,automaticScheduling:false,clock:{ 1 })
    let chord = try host.begin(.chords) { _ in sink.recordFailure() }
    let bar = try host.begin(.touchBar) { _ in sink.recordFailure() }
    let pad = try host.begin(.gamepad) { _ in sink.recordFailure() }
    let frame = HapticFrame(tones:[.init(frequencyHz:220)],durationMS:18,level:0.5)
    for lease in [chord,bar,pad] { host.update(lease,frame:frame,level:1) }
    #expect(throws: SharedLiveNoteError.self) {
        try host.begin(.gamepad) { _ in sink.recordFailure() }
    }
    #expect(coordinator.sourceCount == 3)
    host.renderOnce()
    #expect(sink.read().0.count == 1)
    host.release(pad)
    #expect(coordinator.sourceCount == 2)
    host.renderOnce()
    #expect(sink.read().0.count == 2)
    sink.disconnect()
    host.renderOnce()
    #expect(sink.read().1 == 2)
    #expect(throws: HapticOutputCoordinatorError.retired) {
        try host.begin(.gamepad) { _ in sink.recordFailure() }
    }
    #expect(coordinator.sourceCount == 0)
    host.update(pad,frame:frame,level:1,attack:true)
    host.renderOnce()
    #expect(sink.read().0.count == 2)
    #expect(sink.read().1 == 2)
}


@Test func sharedLiveNoteEarlyInvalidationSilencesOnlyStoppedSource() throws {
    let sink=SharedNoteMockSink()
    let host=SharedLiveNoteOutput(coordinator:HapticOutputCoordinator(clock:{1},sink:{try sink.write($0)}),
                                  automaticScheduling:false,clock:{1})
    let gate=LiveHapticPublicationGate()
    gate.set(true)
    let pad=try host.begin(.gamepad,admitted:{gate.permits},onFailure:{_ in sink.recordFailure()})
    let chord=try host.begin(.chords){_ in sink.recordFailure()}
    let a=HapticFrame(tones:[.init(frequencyHz:220)],durationMS:18,level:0.5)
    let b=HapticFrame(tones:[.init(frequencyHz:440)],durationMS:18,level:0.5)
    host.update(pad,frame:a,level:1,attack:true)
    host.update(chord,frame:b,level:1)
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? [])==Set([220.0,440.0]))
    gate.set(false)
    host.update(pad,frame:a,level:1,attack:true)
    host.renderOnce()
    #expect(sink.read().0.last?.tones==b.tones)
    host.release(pad)
    host.renderOnce()
    #expect(sink.read().0.last?.tones==b.tones)
    #expect(sink.read().1==0)
    host.retire()
}

@Test func pocketAndXboxTrackpadRoutesReleaseIndependentlyAcrossReconnect() throws {
    let sink = SharedNoteMockSink()
    let output = HapticOutputCoordinator(clock: { 1 }, sink: { try sink.write($0) })
    let host = SharedLiveNoteOutput(coordinator: output, automaticScheduling: false, clock: { 1 })
    defer { host.retire() }
    let pocket = try host.begin(.pocketStudio) { _ in sink.recordFailure() }
    let xbox = try host.begin(.gamepad) { _ in sink.recordFailure() }
    let chord = try host.begin(.chords) { _ in sink.recordFailure() }
    #expect(throws: SharedLiveNoteError.capacity) {
        try host.begin(.touchBar) { _ in sink.recordFailure() }
    }
    #expect(output.sourceCount == 3)
    host.release(chord)
    let phoneNote = HapticFrame(tones: [.init(frequencyHz: 220)], durationMS: 18, level: 0.5)
    let padNote = HapticFrame(tones: [.init(frequencyHz: 330)], durationMS: 18, level: 0.5)
    host.update(pocket, frame: phoneNote, level: 1)
    host.update(xbox, frame: padNote, level: 1)
    host.renderOnce()
    #expect(Set(sink.read().0.last?.tones.map(\.frequencyHz) ?? []) == Set([220.0, 330.0]))

    host.release(pocket)
    host.renderOnce()
    #expect(sink.read().0.last?.tones == padNote.tones)
    let reconnected = try host.begin(.pocketStudio) { _ in sink.recordFailure() }
    host.update(reconnected, frame: phoneNote, level: 1)
    host.update(pocket, frame: nil, level: 0, discardPendingAttacks: true)
    host.release(pocket)
    host.release(xbox)
    host.renderOnce()
    #expect(sink.read().0.last?.tones == phoneNote.tones)
    host.release(reconnected)
    host.renderOnce()
    #expect(sink.read().0.count == 3)
    #expect(sink.read().1 == 0)
}
#endif
