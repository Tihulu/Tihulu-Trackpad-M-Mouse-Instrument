#if os(macOS)
import Foundation
import Testing
@testable import NoSpeakerMac

@Test @MainActor func studioRouteKeepsOwnershipAndRetriesItsNotesOnFailedCleanup() throws {
    var writes: [[UInt8]] = [], fail = false
    let route = StudioMIDIRoute(open:{},send:{ bytes in writes.append(bytes); return !fail })
    let camera = UUID(), other = UUID()
    try route.open(camera)
    #expect(route.send([0x92,60,100],owner:camera))
    #expect(!route.send([0x82,60,0],owner:other))
    #expect(throws: (any Error).self) { try route.open(other) }
    route.close(other)
    #expect(writes == [[0x92,60,100]])
    fail = true
    route.close(camera)
    #expect(route.owner == nil)
    #expect(throws: (any Error).self) { try route.open(other) }
    fail = false
    try route.open(other)
    #expect(writes.contains([0x82,60,0]))
    #expect(writes.contains([0xb2,64,0]))
    #expect(writes.contains([0xe2,0,64]))
    #expect(writes.allSatisfy { $0[0] & 15 == 2 })
    route.close(other)
}

@Test func studioInputRejectsSystemEventsAndMalformedWebNumbers() {
    #expect(NativeStudioMIDIBridge.decode([0x91,60,99]) == [0x91,60,99])
    #expect(NativeStudioMIDIBridge.decode([0xc0,27]) == [0xc0,27])
    for malformed: [NSNumber] in [[0xf0,1,2],[0xc0,127,0],[0xb0,1],[0xe0,-1,63],[0x90,3.5,127],[0x91,true,127]] {
        #expect(NativeStudioMIDIBridge.decode(malformed) == nil)
    }
}

@Test(.enabled(if:ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                  ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeStudioCameraOutputFeedsOnlyGamepadInput() async throws {
    let cameraName = "Tihulu Hand Studio Out", gamepadName = "Tihulu Gamepad Studio Out"
    let camera = NativeStudioMIDIBridge(outputName:cameraName)
    let gamepad = NativeStudioMIDIBridge(outputName:gamepadName)
    defer { gamepad.close(); camera.close() }
    func ports(_ host: NativeStudioMIDIBridge) throws -> [[String:String]] {
        let descriptor = try #require(try host.handle(["op":"open"]) as? [String:Any])
        return try #require(descriptor["inputs"] as? [[String:String]])
    }
    _ = try ports(camera)
    let inputs = try ports(gamepad)
    let cameraInput = try #require(inputs.first { $0["name"]?.contains(cameraName) == true }?["id"])
    #expect(!inputs.contains { $0["name"]?.contains(gamepadName) == true })
    let cameraInputs = try ports(camera)
    #expect(!cameraInputs.contains { $0["name"]?.contains(cameraName) == true || $0["name"]?.contains(gamepadName) == true })
    let selected = try gamepad.handle(["op":"input","id":cameraInput,"enabled":true])
    try #require(selected as? Bool == true)
    let pattern: [[UInt8]] = [[0x93,60,100],[0x93,64,100],[0x93,67,100],[0xe3,20,78],[0x83,60,0],[0x83,64,0],[0x83,67,0]]
    var received: [[UInt8]] = []
    gamepad.onReceive = { id,bytes in if id == cameraInput { received.append(bytes) } }
    for bytes in pattern {
        let ok = try camera.handle(["op":"send","id":"studio-out","bytes":bytes])
        try #require(ok as? Bool == true)
    }
    let until = ContinuousClock.now.advanced(by:.seconds(2))
    while received.count < pattern.count && ContinuousClock.now < until { try await Task.sleep(for:.milliseconds(5)) }
    #expect(received == pattern)
}
#endif
