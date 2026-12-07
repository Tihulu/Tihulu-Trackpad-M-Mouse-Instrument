import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

private final class RouteTestDevice: @unchecked Sendable {
    private let lock = NSLock()
    private var time = 1.0
    private var frames = [HapticFrame]()
    private var failing = false

    func now() -> Double { lock.withLock { time } }
    func advance(_ delta: Double) { lock.withLock { time += delta } }
    func count() -> Int { lock.withLock { frames.count } }
    func fail() { lock.withLock { failing = true } }

    enum Fault: Error { case disconnected }

    func write(_ frame: HapticFrame) throws {
        try lock.withLock {
            if failing { throw Fault.disconnected }
            frames.append(frame)
        }
    }

    func host() -> SharedLiveNoteOutput {
        let coordinator = HapticOutputCoordinator(clock: now, sink: write)
        return SharedLiveNoteOutput(coordinator: coordinator, automaticScheduling: false, clock: now)
    }
}

@Test func routeTestHonorsMasterGainAndExpiresWithoutPretendingToReceiveInput() throws {
    let device = RouteTestDevice()
    let host = device.host()
    let pad = try host.begin(.gamepad) { _ in }
    let pocket = try host.begin(.pocketStudio) { _ in }
    #expect(host.testTrackpad(pad, level: 0) == .muted)
    host.renderOnce()
    #expect(device.count() == 0)
    let note = try #require(NoteHapticRenderer.frame(notes: [64], velocity: 100))
    host.update(pocket, frame: note, level: 0.75)
    #expect(host.testTrackpad(pad, level: 0.75) == .pending)
    #expect(host.receipt(for: pad)?.testState == .pending)
    host.renderOnce()
    #expect(host.receipt(for: pad)?.testState == .accepted)
    #expect(host.receipt(for: pad)?.performanceAccepted == false)
    #expect(host.receipt(for: pocket)?.performanceAccepted == true)
    #expect(host.receipt(for: pocket)?.testState == .idle)
    host.release(pocket)
    device.advance(0.19)
    host.renderOnce()
    #expect(device.count() == 1)
    host.update(pad, frame: note, level: 0.75)
    #expect(host.testTrackpad(pad, level: 0.75) == .playing)
    host.renderOnce()
    #expect(host.receipt(for: pad)?.performanceAccepted == true)
    host.release(pad)
    let fresh = try host.begin(.gamepad) { _ in }
    #expect(host.receipt(for: pad) == nil)
    #expect(host.testTrackpad(pad, level: 1) == .unavailable)
    #expect(host.receipt(for: fresh)?.performanceAccepted == false)
    #expect(host.receipt(for: fresh)?.testState == .idle)
}

@Test func routeTestYieldsImmediatelyToInputAndCannotSurviveMuteStopOrDriverFailure() throws {
    let device = RouteTestDevice()
    let host = device.host()
    let pad = try host.begin(.gamepad) { _ in }
    let note = try #require(NoteHapticRenderer.frame(notes: [67], velocity: 100))
    #expect(host.testTrackpad(pad, level: 1) == .pending)
    host.update(pad, frame: note, level: 0.5, attack: true)
    host.renderOnce()
    #expect(host.receipt(for: pad)?.performanceAccepted == true)
    #expect(host.receipt(for: pad)?.testState == .playing)
    host.update(pad, frame: nil, level: 0.5)
    #expect(host.testTrackpad(pad, level: 0.5) == .pending)
    host.update(pad, frame: nil, level: 0)
    host.renderOnce()
    #expect(host.receipt(for: pad)?.testState == .muted)
    #expect(device.count() == 1)
    #expect(host.testTrackpad(pad, level: 1) == .pending)
    host.release(pad)
    host.renderOnce()
    #expect(device.count() == 1)
    let fresh = try host.begin(.gamepad) { _ in }
    #expect(host.testTrackpad(fresh, level: 1) == .pending)
    device.fail()
    host.renderOnce()
    #expect(host.receipt(for: fresh) == nil)
    #expect(device.count() == 1)
}
