import Testing
@testable import NoSpeakerCore

@Test(arguments: Array(0..<6))
func sustainRefreshMovesContactToNewestPosition(id: Int) {
    var voices = HapticSustainVoices<Int>()
    for i in 0..<6 { voices.remember(id: String(i), value: i) }
    voices.remember(id: String(id), value: 100 + id)
    let refreshed = [100 + id] + (0..<6).reversed().filter { $0 != id }
    #expect(voices.sounding(live: [], includeSustained: true) == refreshed)
    #expect(voices.count == 6)
    voices.remember(id: "new", value: 200)
    #expect(voices.sounding(live: [], includeSustained: true) == [200] + Array(refreshed.prefix(5)))
    #expect(voices.count == 6)
}

@Test func sustainRecencyMatchesIndependentLastUpdateModel() {
    var voices = HapticSustainVoices<Int>()
    var latest: [Int: Int] = [:]
    var state: UInt64 = 42
    for step in 0..<2000 {
        state = state &* 6364136223846793005 &+ 1
        let id = Int((state >> 32) % 13)
        latest[id] = step
        voices.remember(id: String(id), value: step)
        let expected = Array(latest.values.sorted(by: >).prefix(6))
        #expect(voices.sounding(live: [], includeSustained: true) == expected)
        #expect(voices.count == expected.count)
    }
    voices.removeAll()
    #expect(voices.sounding(live: [], includeSustained: true).isEmpty)
}
